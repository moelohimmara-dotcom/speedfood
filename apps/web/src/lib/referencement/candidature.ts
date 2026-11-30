// Pur, sans dépendance serveur : testable seul (npm run test:unit).
import { validerDemandeReferencement, type DemandeReferencement } from "../site/referencement";

/**
 * Candidature déposée depuis l'application par une personne connectée (« J'ai un restaurant », formulaire en 5 étapes). C'est une demande de
 * référencement (`referencement_demandes`) enrichie : l'équipe la traite comme celles du site. Les règles de base (nom, quartier, téléphone, e-mail) sont celles
 * du site ; ici s'ajoutent les horaires, les moyens de paiement, les services et le brouillon de menu.
 */

/** Délai de réponse annoncé au candidat. Il engage Speedfood : l'écran d'envoi et le suivi l'affichent. */
export const DELAI_REPONSE_HEURES = 48;

/**
 * Moyens de paiement PROPOSÉS aux candidats : jamais les espèces (règle produit du 3 novembre 2026). La contrainte SQL de `referencement_demandes` accepte encore « especes » :
 * le code ne l'envoie plus jamais, et une candidature plus ancienne qui la contient reste lisible (voir `MOYENS_PAIEMENT_LISIBLES`).
 */
export const MOYENS_PAIEMENT = ["orange_money", "mtn_momo"] as const;
/** Moyens LISIBLES : les proposés, plus l'ancienne valeur « especes » (jamais reportée sur une fiche ni conservée à l'écriture). */
export const MOYENS_PAIEMENT_LISIBLES = ["especes", ...MOYENS_PAIEMENT] as const;
export const SERVICES = ["livraison", "retrait", "sur_place"] as const;
export const MAX_PLATS = 80;
/** Garde-fou contre une faute de frappe de zéros (le plafond réel par plat se règle dans les paramètres au moment de créer l'établissement). */
export const PRIX_PLAT_MAX_GNF = 1_000_000;
export const PRIX_PLAT_MIN_GNF = 100;

export interface PlatBrouillon {
  nom: string;
  /** Montant GNF entier (jamais de flottant). */
  prix: number;
}

export interface CandidatureValide {
  demande: DemandeReferencement;
  horaires: string | null;
  moyensPaiement: string[];
  services: string[];
  plats: PlatBrouillon[];
}

export type ResultatCandidature = { ok: true; candidature: CandidatureValide } | { ok: false; erreur: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function objet(brut: unknown): Record<string, unknown> {
  return typeof brut === "object" && brut !== null && !Array.isArray(brut) ? (brut as Record<string, unknown>) : {};
}

function texte(brut: unknown, max: number): string {
  return String(brut ?? "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/[ \t]+/g, " ")
    .trim()
    .slice(0, max);
}

/** Identifiant du quartier choisi : lu séparément car le serveur doit le retrouver en base (le nom et la commune ne viennent jamais du navigateur). */
export function lireQuartierId(corps: unknown): string | null {
  const brut = objet(corps).quartierId;
  return typeof brut === "string" && UUID.test(brut) ? brut : null;
}

function listeAutorisee(brut: unknown, autorisees: readonly string[], max: number): string[] | null {
  if (brut === undefined || brut === null) return [];
  if (!Array.isArray(brut) || brut.length > max) return null;
  const vues = new Set<string>();
  for (const v of brut) {
    if (typeof v !== "string" || !autorisees.includes(v)) return null;
    vues.add(v);
  }
  return [...vues];
}

/** Le menu du brouillon : jamais écrit tel quel dans le catalogue, l'équipe le relit à la création de l'établissement. */
export function validerPlats(brut: unknown): PlatBrouillon[] | null {
  if (brut === undefined || brut === null) return [];
  if (!Array.isArray(brut) || brut.length > MAX_PLATS) return null;
  const plats: PlatBrouillon[] = [];
  for (const ligne of brut) {
    const l = objet(ligne);
    const nom = texte(l.nom, 80);
    const prix = l.prix;
    if (nom.length < 2) return null;
    if (typeof prix !== "number" || !Number.isInteger(prix) || prix < PRIX_PLAT_MIN_GNF || prix > PRIX_PLAT_MAX_GNF) return null;
    plats.push({ nom, prix });
  }
  return plats;
}

/**
 * Valide le corps envoyé par l'application. `contexte` vient du serveur (jamais du client) : commune et quartier retrouvés par l'identifiant du quartier, adresse
 * e-mail du compte connecté.
 */
export function validerCandidature(corps: unknown, contexte: { commune: string; quartier: string; email: string }): ResultatCandidature {
  const c = objet(corps);
  const responsable = objet(c.responsable);
  const base = validerDemandeReferencement({
    // L'appli peut indiquer le type (30/11/2026) ; une ancienne version qui ne l'envoie pas reste un restaurant.
    type: c.type === undefined ? "restaurant" : c.type,
    typePrecision: c.typePrecision,
    organisation: c.nom,
    commune: contexte.commune,
    quartier: contexte.quartier,
    indications: c.indications,
    latitude: "",
    longitude: "",
    categories: c.categories,
    specialites: c.specialites,
    prenom: responsable.prenom,
    nom: responsable.nom,
    email: contexte.email,
    telephone: c.telephone,
  });
  if (!base.ok) return base;

  // Une ancienne application peut encore envoyer « especes » : ce n'est pas une erreur, mais la valeur n'est jamais conservée.
  const moyensLus = listeAutorisee(c.moyensPaiement, MOYENS_PAIEMENT_LISIBLES, MOYENS_PAIEMENT_LISIBLES.length);
  if (!moyensLus) return { ok: false, erreur: "Moyens de paiement invalides." };
  const moyens = moyensLus.filter((m) => m !== "especes");
  const services = listeAutorisee(c.services, SERVICES, SERVICES.length);
  if (!services) return { ok: false, erreur: "Services invalides." };
  if (services.length === 0) return { ok: false, erreur: "Indiquez au moins un service : livraison, à emporter ou sur place." };
  const plats = validerPlats(c.plats);
  if (!plats) return { ok: false, erreur: `Menu invalide : chaque plat a un nom (2 caractères au moins) et un prix entier en GNF entre ${PRIX_PLAT_MIN_GNF} et ${PRIX_PLAT_MAX_GNF}, ${MAX_PLATS} plats au plus.` };

  const horaires = texte(c.horaires, 200);
  if (horaires.length < 3) return { ok: false, erreur: "Indiquez vos horaires (par exemple : tous les jours, 9h à 22h)." };

  return { ok: true, candidature: { demande: base.demande, horaires, moyensPaiement: moyens, services, plats } };
}

/** Ce que renvoie la lecture d'une photo de menu (même forme que `AnalyseMenu` du Chef IA, réduite à ce dont le candidat a besoin). */
export interface LectureMenu {
  plats: { nom: string; prix: number }[];
  refuses: { brut: string; raison: string }[];
  etat: "plats" | "indetermine" | "vide";
}

/**
 * Réduit l'analyse du Chef IA aux plats d'un brouillon de candidature : nom et prix entier dans les bornes de la candidature, au plus `MAX_PLATS`. Un plat hors bornes (par
 * exemple un prix de 25 000 000 lu à la place de 25 000) n'est jamais gardé en silence : il passe dans `refuses` avec sa raison, que l'écran montre.
 */
export function platsDepuisLecture(lecture: LectureMenu): LectureMenu {
  const plats: { nom: string; prix: number }[] = [];
  const refuses = [...lecture.refuses];
  for (const p of lecture.plats) {
    if (!Number.isInteger(p.prix) || p.prix < PRIX_PLAT_MIN_GNF || p.prix > PRIX_PLAT_MAX_GNF) {
      refuses.push({ brut: `${p.nom} (${p.prix} GNF)`, raison: `prix hors limites (${PRIX_PLAT_MIN_GNF} à ${PRIX_PLAT_MAX_GNF} GNF)` });
      continue;
    }
    if (plats.length >= MAX_PLATS) {
      refuses.push({ brut: p.nom, raison: `au-delà de ${MAX_PLATS} plats : l'équipe complétera le reste avec vous` });
      continue;
    }
    plats.push({ nom: p.nom, prix: p.prix });
  }
  return { plats, refuses, etat: plats.length > 0 ? "plats" : lecture.etat === "plats" ? "indetermine" : lecture.etat };
}

export interface FicheDepuisCandidature {
  horaires: string;
  moyens_paiement: string[];
  accepte_sur_place: boolean;
  livraison_mode: "aucune" | "propre";
}

/**
 * Ce que la candidature apporte à la fiche d'un établissement créé par l'équipe : horaires, moyens de paiement, sur place, et la livraison PROPRE seulement si le candidat
 * l'a demandée (le mode « speedfood » de livraison reste une décision de l'équipe). Valeurs revérifiées : la base les contraint aussi.
 */
export function ficheDepuisCandidature(l: { horaires: unknown; moyens_paiement: unknown; services: unknown }): FicheDepuisCandidature {
  const liste = (v: unknown, autorisees: readonly string[]): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && autorisees.includes(x)) : []);
  const services = liste(l.services, SERVICES);
  return {
    horaires: texte(l.horaires, 200),
    moyens_paiement: [...new Set(liste(l.moyens_paiement, MOYENS_PAIEMENT))],
    accepte_sur_place: services.includes("sur_place"),
    livraison_mode: services.includes("livraison") ? "propre" : "aucune",
  };
}

/** Plats du brouillon à insérer au catalogue : seulement ceux qui passent encore la validation (le brouillon est lu en base, donc revérifié). */
export function platsPourCatalogue(brouillon: unknown): PlatBrouillon[] {
  return validerPlats(brouillon) ?? [];
}

const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Menu d'un établissement existant : écarte les plats lus que le menu contient déjà (même nom, sans tenir compte des accents ni de la casse). Un plat déjà au menu n'est jamais
 * ajouté en double ; il est signalé, avec sa raison, pour que l'équipe le corrige à la main si le prix a changé.
 */
export function ecarterPlatsExistants(lecture: LectureMenu, nomsExistants: readonly string[]): LectureMenu {
  const connus = new Set(nomsExistants.map(sansAccents));
  const plats: LectureMenu["plats"] = [];
  const refuses = [...lecture.refuses];
  for (const p of lecture.plats) {
    if (connus.has(sansAccents(p.nom))) refuses.push({ brut: p.nom, raison: "déjà au menu : à corriger à la main si le prix a changé" });
    else plats.push(p);
  }
  return { plats, refuses, etat: plats.length > 0 ? "plats" : lecture.etat === "plats" ? "indetermine" : lecture.etat };
}

/** Ce que le candidat voit : cinq états simples plutôt que les six statuts internes de l'équipe. */
export type EtatCandidat = "recue" | "en_cours" | "acceptee" | "creee" | "refusee";

export function etatPourCandidat(statut: string): EtatCandidat {
  switch (statut) {
    case "rappelee":
    case "visite_prevue":
      return "en_cours";
    case "accord":
      return "acceptee";
    case "creee":
      return "creee";
    case "refusee":
      return "refusee";
    default:
      return "recue";
  }
}

export const LIBELLE_ETAT_CANDIDAT: Record<EtatCandidat, string> = {
  recue: "Demande reçue",
  en_cours: "En cours de traitement",
  acceptee: "Demande acceptée",
  creee: "Votre restaurant est en ligne",
  refusee: "Demande refusée",
};

/** Date limite de réponse annoncée (ISO), ou null si la date de dépôt est illisible. */
export function reponseAttendueLe(deposeeLe: string): string | null {
  const t = Date.parse(deposeeLe);
  return Number.isNaN(t) ? null : new Date(t + DELAI_REPONSE_HEURES * 3600_000).toISOString();
}

/** Durée de conservation des images et du menu d'une candidature REFUSÉE (décision du 26 octobre 2026). */
export const JOURS_CONSERVATION_REFUS = 30;

/** Vrai quand la demande a été refusée depuis au moins `JOURS_CONSERVATION_REFUS` jours : ses images et son brouillon de menu doivent être effacés. */
export function purgeDue(traiteeLe: string | null, maintenant: number): boolean {
  if (!traiteeLe) return false;
  const t = Date.parse(traiteeLe);
  return !Number.isNaN(t) && maintenant - t >= JOURS_CONSERVATION_REFUS * 86_400_000;
}

/** Chemin d'une image de candidature dans le dépôt privé : toujours sous l'identifiant du compte, avec un nom généré (jamais celui du client). */
export function cheminImageCandidature(utilisateurId: string, type: "logo" | "photo", extension: string, alea: string): string {
  return `${utilisateurId}/${type}-${alea}.${extension}`;
}
