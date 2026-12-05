// Pur, sans dépendance : testable seul (npm run test:unit).

/**
 * Zone choisie à l'arrivée (lot C3, maquette D écrans 27 à 29) : gardée dans un cookie du navigateur. Sur l'accueil, elle est lue
 * côté navigateur seulement : l'accueil reste identique pour tous les visiteurs sans session (micro-cache du Worker, voir
 * lib/worker/microcache.ts), la mise en avant « autour de moi » se fait après chargement. La recherche (jamais en cache) la lit côté serveur. Le cookie ne contient qu'une zone
 * PUBLIQUE (niveau, identifiant, adresse, nom) ; jamais une position. « aucune » = la personne a passé l'écran sans choisir.
 */

export type NiveauZoneChoisie = "region" | "prefecture" | "commune" | "quartier";

export interface ZoneMemorisee {
  niveau: NiveauZoneChoisie;
  id: string;
  slug: string;
  nom: string;
}

export const COOKIE_ZONE = "sf_zone";
/** Un an : le quartier change rarement, et « Changer » reste à un geste sur l'accueil. */
export const DUREE_COOKIE_ZONE_S = 365 * 24 * 3600;

const NIVEAUX: readonly NiveauZoneChoisie[] = ["region", "prefecture", "commune", "quartier"];
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9-]{1,80}$/;
const NOM_MAX = 80;

/** Valeur du cookie : `niveau|id|slug|nom`, encodée. `null` si la zone est mal formée (rien n'est écrit). */
export function serialiserZone(zone: ZoneMemorisee | "aucune"): string | null {
  if (zone === "aucune") return "aucune";
  const nom = zone.nom.trim().slice(0, NOM_MAX);
  if (!NIVEAUX.includes(zone.niveau) || !ID.test(zone.id) || !SLUG.test(zone.slug) || nom.length === 0) return null;
  return encodeURIComponent([zone.niveau, zone.id, zone.slug, nom].join("|"));
}

/** Lit la zone dans l'en-tête Cookie (ou `document.cookie`). `null` : rien de choisi, ou valeur invalide (traitée comme absente). */
export function lireZoneCookie(cookies: string | null | undefined): ZoneMemorisee | "aucune" | null {
  if (!cookies) return null;
  const brut = cookies
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE_ZONE}=`))
    ?.slice(COOKIE_ZONE.length + 1);
  if (!brut) return null;
  if (brut === "aucune") return "aucune";
  let texte: string;
  try {
    texte = decodeURIComponent(brut);
  } catch {
    return null;
  }
  const morceaux = texte.split("|");
  if (morceaux.length < 4) return null;
  const [niveau, id, slug, ...reste] = morceaux;
  const nom = reste.join("|").trim().slice(0, NOM_MAX);
  if (!NIVEAUX.includes(niveau as NiveauZoneChoisie) || !ID.test(id) || !SLUG.test(slug) || nom.length === 0) return null;
  return { niveau: niveau as NiveauZoneChoisie, id, slug, nom };
}

/** Ligne `Set-Cookie` côté navigateur (`document.cookie = …`). */
export function ligneCookieZone(valeur: string, securise: boolean): string {
  return `${COOKIE_ZONE}=${valeur}; Path=/; Max-Age=${DUREE_COOKIE_ZONE_S}; SameSite=Lax${securise ? "; Secure" : ""}`;
}

export interface RattachementZone {
  quartierId: string;
  communeId: string;
  prefectureId: string;
  regionId: string;
}

/** Vrai si l'établissement est dans la zone choisie, à son niveau. */
export function dansLaZone(r: RattachementZone, zone: ZoneMemorisee): boolean {
  switch (zone.niveau) {
    case "quartier":
      return r.quartierId === zone.id;
    case "commune":
      return r.communeId === zone.id;
    case "prefecture":
      return r.prefectureId === zone.id;
    case "region":
      return r.regionId === zone.id;
  }
}

/** Établissements de la zone d'abord, l'ordre d'origine gardé à l'intérieur de chaque groupe (tri stable). Aucun n'est retiré. */
export function zoneDAbord<T extends RattachementZone>(restaurants: readonly T[], zone: ZoneMemorisee | null): T[] {
  if (!zone) return [...restaurants];
  const dedans = restaurants.filter((r) => dansLaZone(r, zone));
  const dehors = restaurants.filter((r) => !dansLaZone(r, zone));
  return [...dedans, ...dehors];
}
