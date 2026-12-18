import type { RestaurantPublic } from '../../../../packages/shared/src/contracts/catalogue.ts';
/**
 * Accueil des restaurants (parité Kotlin, tranche 10.3, `Zone.kt`, `Accueil.kt`, `RechercheEtListe`) : zones de livraison choisies sans position, filtre, recherche sans accents,
 * sections « Ouverts maintenant » et « Les mieux notés ». Fonctions pures sur la liste déjà chargée ; aucune position n'est demandée.
 */
export interface ZoneLivraison { id: string; nom: string; parDefaut: boolean }
/** Clé de stockage du choix de zone ; la valeur `TOUTES_ZONES` signifie « pas de filtre ». */
export const CLE_ZONE_ACCUEIL = 'zone_accueil';
export const TOUTES_ZONES = '*';
const lieu = (r: Pick<RestaurantPublic, 'lieu'>): string => r.lieu.trim();

/** Les zones où il y a réellement des restaurants (leurs quartiers), de A à Z ; la zone par défaut est la plus fournie (à égalité, la première par ordre alphabétique). */
export function zonesDisponibles(restaurants: readonly RestaurantPublic[]): ZoneLivraison[] {
  const comptes = new Map<string, number>();
  for (const r of restaurants) { const q = lieu(r); if (q !== '') comptes.set(q, (comptes.get(q) ?? 0) + 1); }
  if (comptes.size === 0) return [];
  const noms = [...comptes.keys()].sort((a, b) => a.localeCompare(b, 'fr'));
  const plusFournie = [...noms].sort((a, b) => (comptes.get(b) ?? 0) - (comptes.get(a) ?? 0) || a.localeCompare(b, 'fr'))[0];
  return noms.map(nom => ({ id: nom, nom, parDefaut: nom === plusFournie }));
}
const memeNom = (a: string, b: string) => a.localeCompare(b, 'fr', { sensitivity: 'accent' }) === 0;
export function restaurantsDansZone(restaurants: readonly RestaurantPublic[], zone: ZoneLivraison | null): RestaurantPublic[] {
  return zone ? restaurants.filter(r => memeNom(lieu(r), zone.nom)) : [...restaurants];
}
/** « Toutes les zones » si choisi ; sinon la zone mémorisée si elle existe encore ; sinon la zone par défaut, mais seulement avec au moins deux zones. */
export function zoneEffective(zones: readonly ZoneLivraison[], choixMemorise: string | null): ZoneLivraison | null {
  if (choixMemorise === TOUTES_ZONES) return null;
  const choisie = choixMemorise === null ? undefined : zones.find(z => z.id === choixMemorise);
  if (choisie) return choisie;
  return zones.length >= 2 ? zones.find(z => z.parDefaut) ?? zones[0] : null;
}
export function nombreParZone(restaurants: readonly RestaurantPublic[], zones: readonly ZoneLivraison[]): Record<string, number> {
  return Object.fromEntries(zones.map(z => [z.id, restaurantsDansZone(restaurants, z).length]));
}
export const libelleZone = (zone: ZoneLivraison | null): string => `Zone : ${zone?.nom ?? 'toutes'} · Changer`;
/** En-tête de l'accueil (« Commander à … ») : le quartier choisi, sinon toute la ville. */
/** Sans zone choisie, la liste couvre tout le catalogue (Conakry ET les autres villes) : « Toutes les zones », comme dans le choix du quartier. */
/**
 * Quartier de livraison déduit de la zone choisie à l'accueil (essai du 29/11/2026) : « Kipé » → « Kipé, Ratoma ». Seulement si UN SEUL quartier porte ce nom
 * (accents et majuscules ignorés) ; sinon rien, la personne choisit elle-même.
 */
export function quartierDepuisZone<Q extends { id: string; libelle: string }>(liste: readonly Q[], nomZone: string | null | undefined): Q | null {
  if (!nomZone) return null;
  const norme = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
  const cible = norme(nomZone);
  const trouves = liste.filter(q => norme(q.libelle.split(',')[0] ?? '') === cible);
  return trouves.length === 1 ? trouves[0] : null;
}
export const lieuLivraison = (zone: ZoneLivraison | null): string => zone?.nom ?? 'Toutes les zones';
/**
 * Accueil refondu (29/11/2026) : les restaurants ouverts d'abord, en grandes cartes ; les fermés ensuite, en lignes compactes.
 * L'ordre reçu (déjà trié par `ordonnerRestaurants`) est gardé dans chaque groupe ; un restaurant ouvert mais en pause reste avec les ouverts.
 */
export function repartirAccueil<T extends Pick<RestaurantPublic, 'ouvert'>>(visibles: readonly T[]): { ouverts: T[]; fermes: T[] } {
  return { ouverts: visibles.filter(r => r.ouvert), fermes: visibles.filter(r => !r.ouvert) };
}

/** Minuscules, sans accents (ni ligatures courantes), espaces réduits : la recherche ne dépend ni de la casse ni des accents. */
export const normaliser = (texte: string): string => texte.toLowerCase().replace(/œ/g, 'o').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
export type IdFiltre = 'tous' | 'ouverts' | 'commandables' | 'promos' | 'apprecies';
export const FILTRES: ReadonlyArray<{ id: IdFiltre; libelle: string }> = [{ id: 'tous', libelle: 'Tous' }, { id: 'ouverts', libelle: 'Ouverts' }, { id: 'commandables', libelle: 'On peut commander' }];
/** Filtres de réservation (commande en ligne coupée) : plus de « On peut commander », mais l'aide au choix tirée de données RÉELLES (un plat en promotion, le badge « très apprécié »). */
const FILTRES_RESERVATION: ReadonlyArray<{ id: IdFiltre; libelle: string }> = [{ id: 'tous', libelle: 'Tous' }, { id: 'ouverts', libelle: 'Ouverts' }, { id: 'promos', libelle: 'Promos' }, { id: 'apprecies', libelle: 'Très appréciés' }];
export const filtresVisibles = (commandeEnLigne: boolean = true): ReadonlyArray<{ id: IdFiltre; libelle: string }> => (commandeEnLigne ? FILTRES : FILTRES_RESERVATION);
function correspondFiltre(r: RestaurantPublic, filtre: IdFiltre): boolean {
  switch (filtre) {
    case 'tous': return true;
    case 'ouverts': return r.ouvert;
    case 'commandables': return r.ouvert && r.accepteCommandes;
    case 'promos': return r.aDesPromos === true;
    case 'apprecies': return r.badges?.includes('tres_apprecie') === true;
  }
}
/** Les cuisines réellement présentes dans la liste chargée (catégories non vides, de A à Z) : les filtres proposés viennent des données, jamais d'une liste inventée. Graphies équivalentes fusionnées ; la forme affichée est la plus fréquente, à égalité la première par ordre alphabétique, jamais un hasard d'ordre de chargement. */
export function categoriesDisponibles(restaurants: readonly RestaurantPublic[]): string[] {
  const formes = new Map<string, Map<string, number>>();
  for (const r of restaurants) {
    const c = r.categorie.trim();
    if (c === '') continue;
    const cle = normaliser(c);
    const variantes = formes.get(cle) ?? new Map<string, number>();
    variantes.set(c, (variantes.get(c) ?? 0) + 1);
    formes.set(cle, variantes);
  }
  const commenceMajuscule = (s: string) => (/^[A-ZÀ-Ý]/.test(s) ? 1 : 0);
  const accents = (s: string) => (s.match(/[À-ÖØ-öø-ÿ]/g) ?? []).length;
  return [...formes.values()].map(variantes => [...variantes.entries()].sort((a, b) => b[1] - a[1] || commenceMajuscule(b[0]) - commenceMajuscule(a[0]) || accents(b[0]) - accents(a[0]) || a[0].localeCompare(b[0], 'fr'))[0][0]).sort((a, b) => a.localeCompare(b, 'fr'));
}
/** Recherche locale (nom, quartier, cuisine ; tous les mots) et filtre (ouverts, ou ouverts qui prennent des commandes maintenant). `cuisine` : catégorie exacte choisie, ou null. */
export function filtrerRestaurants(restaurants: readonly RestaurantPublic[], requete: string, filtre: IdFiltre, cuisine: string | null = null): RestaurantPublic[] {
  const mots = normaliser(requete).split(' ').filter(m => m !== '');
  return restaurants.filter(r => {
    const etat = correspondFiltre(r, filtre);
    const cible = normaliser([r.nom, r.lieu, r.categorie].filter(Boolean).join(' '));
    return etat && (cuisine === null || normaliser(r.categorie.trim()) === normaliser(cuisine)) && mots.every(m => cible.includes(m));
  });
}
/** En dessous de ce nombre, une liste simple vaut mieux que des sections qui répéteraient les mêmes cartes. */
export const SEUIL_SECTIONS = 4;
export interface SectionsAccueil { offres: RestaurantPublic[]; ouverts: RestaurantPublic[]; mieuxNotes: RestaurantPublic[] }
/** Sections seulement sans recherche ni filtre et avec assez de restaurants ; `null` sinon (liste simple). « Les mieux notés » : trois au plus, tous avec une vraie note. « Offres » : les restaurants dont un plat au moins est en promotion. */
export function sectionsAccueil(visibles: readonly RestaurantPublic[], requete: string, filtre: IdFiltre): SectionsAccueil | null {
  if (requete.trim() !== '' || filtre !== 'tous' || visibles.length < SEUIL_SECTIONS) return null;
  const notes = visibles.filter(r => typeof r.note === 'number').sort((a, b) => (b.note as number) - (a.note as number)).slice(0, 3);
  return { offres: visibles.filter(r => r.aDesPromos === true), ouverts: visibles.filter(r => r.ouvert && r.accepteCommandes), mieuxNotes: notes };
}
