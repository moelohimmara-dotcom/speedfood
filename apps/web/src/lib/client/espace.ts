// Pur, sans dépendance serveur : testable seul (npm run test:unit). Espace client : « Mes commandes ».
import { libelleModeClient } from "@speedfood/shared/commande/mode";

/** Ce que le client lit sur une de ses commandes passées : des mots simples, jamais le vocabulaire technique. */
export interface LibelleStatutClient {
  libelle: string;
  /** Teinte de la pastille. */
  ton: "succes" | "attention" | "danger" | "neutre";
  /** La commande avance encore : le suivi mérite d'être ouvert. */
  enCours: boolean;
}

export function libelleStatutCommandeClient(statut: string, modeCommande: string): LibelleStatutClient {
  switch (statut) {
    case "en_attente":
      return { libelle: "En attente du restaurant", ton: "attention", enCours: true };
    case "acceptee":
      return { libelle: "Acceptée, en préparation", ton: "succes", enCours: true };
    case "prete":
      return { libelle: modeCommande === "livraison" ? "Prête, en cours de livraison" : "Prête", ton: "succes", enCours: true };
    case "terminee":
      return { libelle: modeCommande === "livraison" ? "Livrée" : modeCommande === "sur_place" ? "Servie" : "Remise", ton: "neutre", enCours: false };
    case "refusee":
      return { libelle: "Refusée par le restaurant", ton: "danger", enCours: false };
    case "annulee":
      return { libelle: "Annulée", ton: "danger", enCours: false };
    default:
      return { libelle: "Statut inconnu", ton: "neutre", enCours: false };
  }
}

/** Mention de paiement à côté d'une commande : rien quand il n'y a rien à dire. */
export function libellePaiementClient(paiementStatut: string, paiementMode: string | null): string | null {
  if (paiementStatut === "recu") return paiementMode === "speedfood" ? "Payée en ligne" : "Payée";
  if (paiementStatut === "declare") return "Paiement déclaré, en attente de confirmation du restaurant";
  if (paiementStatut === "especes") return "À régler en espèces";
  if (paiementStatut === "non_recu") return "Paiement non retrouvé par le restaurant";
  return null;
}

export type ResultatAdresse = { ok: true; libelle: string; adresse: string } | { ok: false; erreur: string };

/** Une adresse enregistrée : un nom court (« Maison », « Travail ») et l'adresse comme on la dicterait à un livreur. */
export function validerAdresseClient(libelleBrut: string, adresseBrute: string): ResultatAdresse {
  const libelle = libelleBrut.replace(/\s+/g, " ").trim();
  const adresse = adresseBrute.replace(/\s+/g, " ").trim();
  if (libelle.length < 2 || libelle.length > 30) return { ok: false, erreur: "Donnez un nom court à cette adresse (2 à 30 caractères), par exemple « Maison »." };
  if (adresse.length < 5 || adresse.length > 300) return { ok: false, erreur: "Décrivez l'adresse pour le livreur (5 à 300 caractères) : quartier, rue, point de repère." };
  return { ok: true, libelle, adresse };
}

export const MODES_PREFERES = ["retrait", "livraison", "sur_place"] as const;
export type ModePrefere = (typeof MODES_PREFERES)[number];

/** Mode préféré lu d'un formulaire : vide = aucune préférence ; une valeur inconnue est refusée (`undefined`). */
export function lireModePrefere(brut: unknown): ModePrefere | null | undefined {
  if (brut === null || brut === undefined || brut === "") return null;
  return typeof brut === "string" && (MODES_PREFERES as readonly string[]).includes(brut) ? (brut as ModePrefere) : undefined;
}

/** Les trois mots du client, les mêmes partout (voir `libelleModeClient`) : « À emporter », « Livraison », « Sur place ». */
export const LIBELLES_MODE_PREFERE: Record<ModePrefere, string> = {
  retrait: libelleModeClient("retrait"),
  livraison: libelleModeClient("livraison"),
  sur_place: libelleModeClient("sur_place"),
};

const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** « 21 oct. 2026 à 14:05 », en heure de Conakry (GMT, sans changement d'heure). */
export function formaterDateCommande(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const deux = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()} à ${deux(d.getUTCHours())}:${deux(d.getUTCMinutes())}`;
}

/** Montant en GNF avec espaces insécables fins pour les milliers. */
export function formaterMontantClient(montantGnf: number): string {
  return `${String(Math.max(0, Math.round(montantGnf))).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} GNF`;
}

// ---------------------------------------------------------------- Mes commandes au nouveau design (lot C5a, compléments écran 6)

const MOIS_LONGS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const JOURS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];

/** « 13 h 16 » : heure de Conakry (UTC+0) écrite à la française ; chaîne vide si l'horodatage est illisible. */
export function heureEnMots(iso: string | null | undefined): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(t)) return "";
  const d = new Date(t);
  return `${d.getUTCHours()} h ${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

/** « Jeudi 3 décembre » (l'année seulement si elle n'est pas celle de `maintenant`). */
export function jourEnMots(iso: string, maintenant: Date = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const annee = d.getUTCFullYear() !== maintenant.getUTCFullYear() ? ` ${d.getUTCFullYear()}` : "";
  return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS_LONGS[d.getUTCMonth()]}${annee}`;
}

/**
 * Résumé des plats d'une commande : « Riz sauce arachide, 2 bissap » ; au-delà de `max` noms, « et 2 autres ». Les lignes d'un même nom
 * sont additionnées. Vide si la commande n'a pas de ligne lisible.
 */
export function resumeArticles(lignes: readonly { nom: string; quantite: number }[], max = 3): string {
  const parNom = new Map<string, number>();
  for (const l of lignes) {
    const nom = l.nom.replace(/\s+/g, " ").trim();
    if (!nom) continue;
    parNom.set(nom, (parNom.get(nom) ?? 0) + (Number.isSafeInteger(l.quantite) && l.quantite > 0 ? l.quantite : 1));
  }
  const noms = [...parNom.entries()].map(([nom, q]) => (q > 1 ? `${q} ${nom}` : nom));
  if (noms.length <= max) return noms.join(", ");
  const reste = noms.length - max;
  return `${noms.slice(0, max).join(", ")} et ${reste} autre${reste > 1 ? "s" : ""}`;
}

/** Numéro montré au client : le numéro court du jour s'il existe (« N° 2431 »), sinon la référence de la commande. */
export function numeroAffiche(numeroCourt: number | null | undefined, reference: string): string {
  return Number.isSafeInteger(numeroCourt) && (numeroCourt as number) > 0 ? `N° ${numeroCourt}` : `Commande ${reference}`;
}

/** Identifiant nu pour les textes lus par les lecteurs d'écran : « n° 2431 », sinon la référence. */
export function identifiantCommande(numeroCourt: number | null | undefined, reference: string): string {
  return Number.isSafeInteger(numeroCourt) && (numeroCourt as number) > 0 ? `n° ${numeroCourt}` : reference;
}

/** État d'une commande en cours, en mots, avec l'heure prévue quand le restaurant l'a donnée : « En préparation, prête vers 13 h 16 ». */
export function etatEnCoursEnMots(statut: string, mode: string, pretEstimeeLe: string | null | undefined): string {
  if (statut === "acceptee") {
    const heure = heureEnMots(pretEstimeeLe);
    return heure ? `En préparation, prête vers ${heure}` : "En préparation";
  }
  return libelleStatutCommandeClient(statut, mode).libelle;
}
