import { commandeEnLigneOuverte } from "@/lib/commande/ouverture-serveur";
import { creerClientPublic } from "@/lib/db/public";
import { fonctionnaliteActive } from "@/lib/fonctionnalites/lire";
import { libelleLivraison, statutLivraison, type CibleLivraison, type LigneZoneDesservie } from "@/lib/site/livraison";
import { lireHierarchieZones, resoudreZone, type ZoneChoisie, type ZoneCommune } from "@/lib/site/zones";

/**
 * SF-09 (01/12/2026) : « Livre à … » sur les cartes du catalogue `/restaurants`, avec la même règle et la même phrase que l'accueil.
 * Zone désignée par le catalogue : `?quartier=` (identifiant du quartier) ou `?commune=` (nom d'adresse). Une préfecture, une région,
 * une zone inconnue ou l'interrupteur « zones_livraison » coupé : rien n'est affirmé (table vide).
 */
export async function libellesLivraisonCatalogue(choix: { quartierId?: string; communeSlug?: string }, restaurantIds: string[]): Promise<Map<string, string>> {
  const libelles = new Map<string, string>();
  if (restaurantIds.length === 0 || (!choix.quartierId && !choix.communeSlug)) return libelles;
  if (!(await commandeEnLigneOuverte())) return libelles;
  const [active, hierarchie] = await Promise.all([fonctionnaliteActive("zones_livraison"), lireHierarchieZones()]);
  if (!active) return libelles;
  const zones = hierarchie.flatMap((r) => r.prefectures.flatMap((p) => p.communes));
  let zone: ZoneChoisie | null = null;
  if (choix.quartierId) {
    const commune = zones.find((c) => c.quartiers.some((q) => q.id === choix.quartierId));
    const q = commune?.quartiers.find((x) => x.id === choix.quartierId);
    if (commune && q) zone = { niveau: "quartier", id: q.id, nom: q.nom, slug: q.slug, communeNom: commune.nom, villeNom: commune.villeNom, prefectureNom: commune.prefectureNom, regionNom: commune.regionNom };
  } else if (choix.communeSlug) {
    zone = resoudreZone({ commune: choix.communeSlug }, hierarchie);
  }
  const cible = zone ? cibleDeZone(zone, zones) : null;
  if (!zone || !cible) return libelles;
  const lignes = await lireLivraisonDesRestaurants(restaurantIds);
  const quartierVersCommune = communesDesQuartiers(zones);
  for (const id of restaurantIds) {
    const texte = libelleLivraison(statutLivraison(lignes.get(id) ?? [], cible, quartierVersCommune), zone.nom);
    if (texte) libelles.set(id, texte);
  }
  return libelles;
}

/**
 * Lecture publique des zones desservies (la RLS ne renvoie que celles des restaurants publiés). Une erreur de lecture donne une
 * table vide : on n'affirme alors rien sur la livraison plutôt que d'afficher une information fausse.
 */
export async function lireLivraisonDesRestaurants(restaurantIds: string[]): Promise<Map<string, LigneZoneDesservie[]>> {
  const resultat = new Map<string, LigneZoneDesservie[]>();
  if (restaurantIds.length === 0) return resultat;
  const { data, error } = await creerClientPublic()
    .from("restaurant_zones_desservies")
    .select("restaurant_id, commune_id, neighborhood_id, delai_minutes")
    .in("restaurant_id", restaurantIds);
  if (error || !data) return resultat;
  for (const l of data) {
    const lignes = resultat.get(l.restaurant_id) ?? [];
    lignes.push({ communeId: l.commune_id, quartierId: l.neighborhood_id, delaiMinutes: l.delai_minutes });
    resultat.set(l.restaurant_id, lignes);
  }
  return resultat;
}

/** Quartier → commune, pour savoir si une ligne de quartier se trouve dans la commune regardée. */
export function communesDesQuartiers(zones: ZoneCommune[]): Map<string, string> {
  return new Map(zones.flatMap((c) => c.quartiers.map((q) => [q.id, c.id] as const)));
}

/**
 * La zone choisie par le visiteur, exprimée en identifiants (commune ou quartier + sa commune). `null` pour une préfecture ou une
 * région : la livraison se déclare par commune ou quartier, on ne dit rien à l'échelle d'une préfecture entière.
 */
export function cibleDeZone(zone: ZoneChoisie, zones: ZoneCommune[]): CibleLivraison | null {
  if (zone.niveau === "commune") {
    return zones.some((c) => c.id === zone.id) ? { niveau: "commune", id: zone.id, communeId: zone.id } : null;
  }
  if (zone.niveau === "quartier") {
    const c = zones.find((x) => x.quartiers.some((q) => q.id === zone.id));
    return c ? { niveau: "quartier", id: zone.id, communeId: c.id } : null;
  }
  return null;
}
