/**
 * « Les prix près de vous » et « Ouvrent bientôt » (accueil, lot H3). Fonctions pures, testées (scripts/tests/prix-accueil.test.mts).
 * Un prix « dès » ne rapproche que des plats au NOM IDENTIQUE (aucun format de plat n'est encore déclaré en base : « Demi-poulet »
 * et « Poulet entier » restent séparés), jamais les boissons ni les à-côtés. Un prix non reconfirmé est dit « à confirmer ».
 */
import { etatDepuisTexte } from "../horaires/horaires";
import { estRepas } from "../menu/offres-recherche";
import { prixAConfirmer } from "../menu/prix-confirmation";
import { normaliserNom, typeDePlat } from "../menu/types-plats";
import { vraiePhoto } from "./photos-accueil";
import { dansLaZone, type RattachementZone, type ZoneMemorisee } from "./zone-choisie";

type Plat = { nom: string; prix: number; prixPromo: number | null; disponible: boolean; photoUrl?: string | null; prixConfirmeLe?: string | null };

export interface GroupePrix {
  nom: string;
  photo: string;
  /** Une offre par adresse : prix en GNF, à confirmer, rang de l'adresse dans `zones`. */
  offres: [number, boolean, number][];
}

export interface PrixAccueil {
  zones: RattachementZone[];
  groupes: GroupePrix[];
}

export interface CartePrix {
  nom: string;
  photo: string;
  mini: number;
  adresses: number;
  aConfirmer: boolean;
}

const MIN_ADRESSES = 3;
const MIN_ADRESSES_ZONE = 2;
const MIN_CARTES_ZONE = 3;
const MAX_CARTES = 6;
const MAX_GROUPES = 40;

export function prixDeLAccueil(
  restaurants: readonly (RattachementZone & { id: string })[], plats: ReadonlyMap<string, readonly Plat[]>, maintenant: Date, jours: number,
): PrixAccueil {
  const groupes = new Map<string, { nom: string; photo: string | null; offres: Map<number, [number, boolean]> }>();
  restaurants.forEach((r, rang) => {
    for (const p of plats.get(r.id) ?? []) {
      if (!p.disponible || !estRepas(p.nom)) continue;
      const prix = p.prixPromo ?? p.prix;
      if (!Number.isSafeInteger(prix) || prix <= 0) continue;
      const cle = normaliserNom(p.nom);
      const g = groupes.get(cle) ?? { nom: p.nom.trim(), photo: null, offres: new Map<number, [number, boolean]>() };
      g.photo ??= vraiePhoto(p.photoUrl);
      const deja = g.offres.get(rang);
      if (!deja || prix < deja[0]) g.offres.set(rang, [prix, prixAConfirmer(p.prixConfirmeLe ?? null, maintenant, jours)]);
      groupes.set(cle, g);
    }
  });
  const retenus = [...groupes.values()]
    .filter((g): g is typeof g & { photo: string } => g.photo !== null && g.offres.size >= MIN_ADRESSES)
    .sort((a, b) => b.offres.size - a.offres.size || a.nom.localeCompare(b.nom, "fr"))
    .slice(0, MAX_GROUPES);
  return {
    zones: restaurants.map(({ quartierId, communeId, prefectureId, regionId }) => ({ quartierId, communeId, prefectureId, regionId })),
    groupes: retenus.map((g) => ({ nom: g.nom, photo: g.photo, offres: [...g.offres].map(([rang, [prix, vieux]]) => [prix, vieux, rang]) })),
  };
}

/** Une seule carte par type de plat et par photo, pour ne pas montrer six fois le même poulet. */
function cartes(prix: PrixAccueil, garder: (zone: RattachementZone) => boolean, minimum: number): CartePrix[] {
  const types = new Set<string>();
  const photos = new Set<string>();
  const candidates = prix.groupes
    .map((g) => ({ g, offres: g.offres.filter(([, , rang]) => garder(prix.zones[rang])) }))
    .filter((c) => c.offres.length >= minimum)
    .sort((a, b) => b.offres.length - a.offres.length);
  const sortie: CartePrix[] = [];
  for (const { g, offres } of candidates) {
    const type = typeDePlat(g.nom) ?? g.nom;
    if (types.has(type) || photos.has(g.photo)) continue;
    types.add(type);
    photos.add(g.photo);
    const mini = Math.min(...offres.map(([p]) => p));
    sortie.push({ nom: g.nom, photo: g.photo, mini, adresses: offres.length, aConfirmer: offres.filter(([p]) => p === mini).every(([, vieux]) => vieux) });
    if (sortie.length === MAX_CARTES) break;
  }
  return sortie;
}

/** Les prix de la zone choisie s'il y a de quoi comparer, sinon ceux de tout le pays (`local` le dit). */
export function cartesPourZone(prix: PrixAccueil, zone: ZoneMemorisee | null): { cartes: CartePrix[]; local: boolean } {
  if (zone) {
    const locales = cartes(prix, (z) => dansLaZone(z, zone), MIN_ADRESSES_ZONE);
    if (locales.length >= MIN_CARTES_ZONE) return { cartes: locales, local: true };
  }
  return { cartes: cartes(prix, () => true, MIN_ADRESSES), local: false };
}

/** Adresses fermées dont les horaires annoncent une ouverture, la plus proche d'abord. */
export function ouvrentBientot<R extends { ouvert: boolean; horaires: string }>(
  restaurants: readonly R[], maintenant: Date,
): { restaurant: R; libelle: string }[] {
  return restaurants
    .flatMap((r) => {
      // Une adresse fermée a aussi ses commandes coupées : seuls l'interrupteur « Ouvert » et les horaires comptent ici.
      const etat = !r.ouvert ? etatDepuisTexte(r.horaires, maintenant) : null;
      return etat?.prochaineOuverture && etat.minutesAvantChangement !== null ? [{ restaurant: r, libelle: etat.libelle, dans: etat.minutesAvantChangement }] : [];
    })
    .sort((a, b) => a.dans - b.dans)
    .map(({ restaurant, libelle }) => ({ restaurant, libelle }));
}
