// Pur, sans dépendance serveur : testable seul (npm run test:unit).
import { normaliserTelephone } from "../commande/telephone";
import { validerContactAlerte } from "./zone-alerte";

/**
 * Demande de référencement (« Demander à être référencé »), qui remplace l'inscription libre des restaurateurs (ADR-020) : l'équipe rappelle,
 * visite, signe l'accord, puis crée l'établissement et tient son catalogue. Validation partagée entre le formulaire et l'action serveur.
 */

/**
 * Établissements acceptés (décision de Malika, 30/11/2026) : tout commerce lié à l'alimentation. Chaque type a son libellé (« Une crèmerie »)
 * et sa forme possessive (« ma crèmerie ») : le formulaire dit « Référencer ma crèmerie » dès que le type est choisi. « Autre » exige une
 * précision ; l'équipe vérifie au rappel que l'activité est bien alimentaire. L'ordre est celui de l'affichage.
 */
export const TYPES_ETABLISSEMENT = ["restaurant", "maquis", "epicerie", "cremerie", "dibiterie", "brasserie", "boulangerie", "cafe", "traiteur", "autre"] as const;
export type TypeEtablissement = (typeof TYPES_ETABLISSEMENT)[number];

export const LIBELLES_TYPES: Record<TypeEtablissement, string> = {
  restaurant: "Un restaurant",
  maquis: "Un maquis ou une gargote",
  epicerie: "Une épicerie",
  cremerie: "Une crèmerie",
  dibiterie: "Une dibiterie",
  brasserie: "Une brasserie",
  boulangerie: "Une boulangerie-pâtisserie",
  cafe: "Un café",
  traiteur: "Un traiteur",
  autre: "Un autre commerce alimentaire",
};

/** Ce que l'établissement vend, en une ligne (aide au choix). */
export const AIDES_TYPES: Record<TypeEtablissement, string> = {
  restaurant: "Plats servis sur place, à emporter ou livrés.",
  maquis: "Cuisine populaire, plats du jour.",
  epicerie: "Produits alimentaires, boissons, provisions.",
  cremerie: "Lait, yaourts, fromages, glaces.",
  dibiterie: "Viande grillée, brochettes, dibi.",
  brasserie: "Boissons et restauration simple.",
  boulangerie: "Pain, viennoiseries, gâteaux.",
  cafe: "Café, thé, boissons, petite restauration.",
  traiteur: "Repas préparés pour les commandes et les événements.",
  autre: "Précisez votre activité : l'équipe vérifie qu'elle est alimentaire.",
};

/** « Référencer » + cette forme : « mon restaurant », « ma crèmerie », « mon épicerie ». */
export const POSSESSIFS_TYPES: Record<TypeEtablissement, string> = {
  restaurant: "mon restaurant",
  maquis: "mon maquis",
  epicerie: "mon épicerie",
  cremerie: "ma crèmerie",
  dibiterie: "ma dibiterie",
  brasserie: "ma brasserie",
  boulangerie: "ma boulangerie-pâtisserie",
  cafe: "mon café",
  traiteur: "mon service traiteur",
  autre: "mon établissement",
};

/** Libellé d'action du formulaire selon le type choisi ; sans choix, la forme neutre. */
export function libelleReferencer(type: TypeEtablissement | null): string {
  return "Référencer " + (type ? POSSESSIFS_TYPES[type] : "mon établissement");
}

/** Libellé lu par l'équipe (console) : le type, et la précision pour « Autre ». */
export function libelleTypeDemande(type: TypeEtablissement | null, precision: string | null): string {
  if (!type) return "Type inconnu";
  return type === "autre" && precision ? "Autre : " + precision : LIBELLES_TYPES[type].replace(/^(Un|Une) /, "").replace(/^./, (c) => c.toUpperCase());
}

export const STATUTS_REFERENCEMENT = ["nouvelle", "rappelee", "visite_prevue", "accord", "refusee", "creee"] as const;
export type StatutReferencement = (typeof STATUTS_REFERENCEMENT)[number];

export const LIBELLES_STATUTS_REFERENCEMENT: Record<StatutReferencement, string> = {
  nouvelle: "Nouvelle",
  rappelee: "Rappelée",
  visite_prevue: "Visite prévue",
  accord: "Accord signé",
  refusee: "Refusée",
  creee: "Établissement créé",
};

export interface DemandeReferencement {
  type: TypeEtablissement;
  /** Activité précisée quand le type est « Autre » (sinon null). */
  typePrecision: string | null;
  organisation: string;
  commune: string;
  quartier: string;
  indications: string | null;
  latitude: number | null;
  longitude: number | null;
  categories: string | null;
  specialites: string | null;
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
}

export type ResultatReferencement = { ok: true; demande: DemandeReferencement } | { ok: false; erreur: string };

export function lireTypeEtablissement(brut: unknown): TypeEtablissement | null {
  return TYPES_ETABLISSEMENT.find((t) => t === brut) ?? null;
}

export function lireStatutReferencement(brut: unknown): StatutReferencement | null {
  return STATUTS_REFERENCEMENT.find((s) => s === brut) ?? null;
}

function nettoyer(brut: unknown, max: number): string {
  return String(brut ?? "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/[ \t]+/g, " ")
    .trim()
    .slice(0, max);
}

/** Étendue approximative de la Guinée : sert à repérer une faute de frappe (signe oublié, chiffres inversés), pas à délimiter une frontière. */
const LATITUDE_GUINEE = [7, 13] as const;
const LONGITUDE_GUINEE = [-15.5, -7.5] as const;

function lireCoordonnee(brut: unknown): number | null | "invalide" {
  const texte = String(brut ?? "").trim().replace(",", ".");
  if (texte === "") return null;
  if (!/^-?\d{1,3}(\.\d{1,8})?$/.test(texte)) return "invalide";
  return Number(texte);
}

export function validerDemandeReferencement(brut: {
  type: unknown;
  typePrecision?: unknown;
  organisation: unknown;
  commune: unknown;
  quartier: unknown;
  indications: unknown;
  latitude: unknown;
  longitude: unknown;
  categories: unknown;
  specialites: unknown;
  prenom: unknown;
  nom: unknown;
  email: unknown;
  telephone: unknown;
}): ResultatReferencement {
  const type = lireTypeEtablissement(brut.type);
  if (!type) return { ok: false, erreur: "Indiquez le type de votre établissement." };
  const typePrecision = type === "autre" ? nettoyer(brut.typePrecision, 60) : "";
  if (type === "autre" && typePrecision.length < 2) return { ok: false, erreur: "Précisez votre activité (par exemple : vente de fruits, poissonnerie)." };
  const organisation = nettoyer(brut.organisation, 120);
  if (organisation.length < 2) return { ok: false, erreur: "Indiquez le nom de votre établissement." };
  const commune = nettoyer(brut.commune, 80);
  if (commune.length < 2) return { ok: false, erreur: "Indiquez la commune de votre établissement." };
  const quartier = nettoyer(brut.quartier, 80);
  if (quartier.length < 2) return { ok: false, erreur: "Indiquez le quartier de votre établissement." };

  const latitude = lireCoordonnee(brut.latitude);
  const longitude = lireCoordonnee(brut.longitude);
  if (latitude === "invalide" || longitude === "invalide") {
    return { ok: false, erreur: "Les coordonnées GPS doivent être des nombres (par exemple 9.5370 et -13.6785)." };
  }
  if ((latitude === null) !== (longitude === null)) return { ok: false, erreur: "Indiquez la latitude et la longitude ensemble, ou aucune des deux." };
  if (latitude !== null && longitude !== null) {
    if (latitude < LATITUDE_GUINEE[0] || latitude > LATITUDE_GUINEE[1] || longitude < LONGITUDE_GUINEE[0] || longitude > LONGITUDE_GUINEE[1]) {
      return { ok: false, erreur: "Ces coordonnées ne semblent pas situées en Guinée. Vérifiez le signe et l'ordre (latitude puis longitude)." };
    }
  }

  const prenom = nettoyer(brut.prenom, 60);
  if (prenom.length < 1) return { ok: false, erreur: "Indiquez le prénom du responsable." };
  const nom = nettoyer(brut.nom, 60);
  if (nom.length < 1) return { ok: false, erreur: "Indiquez le nom du responsable." };

  const courriel = validerContactAlerte(String(brut.email ?? ""));
  if (!courriel.ok || courriel.type !== "email") return { ok: false, erreur: "Cette adresse e-mail ne semble pas valide." };
  const telephone = normaliserTelephone(String(brut.telephone ?? ""));
  if (!telephone) return { ok: false, erreur: "Ce numéro ne semble pas valide (numéro guinéen à 9 chiffres, par exemple 622 00 00 00)." };

  const optionnel = (v: unknown, max: number) => nettoyer(v, max) || null;
  return {
    ok: true,
    demande: {
      type,
      typePrecision: typePrecision || null,
      organisation,
      commune,
      quartier,
      indications: optionnel(brut.indications, 300),
      latitude,
      longitude,
      categories: optionnel(brut.categories, 200),
      specialites: optionnel(brut.specialites, 200),
      prenom,
      nom,
      email: courriel.contact,
      telephone,
    },
  };
}
