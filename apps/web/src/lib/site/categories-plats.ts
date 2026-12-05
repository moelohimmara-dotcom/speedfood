/**
 * Les 9 catégories de plats du nouveau design (architecture du 04/12/2026), en attendant le lot de modèle de données.
 * Correspondance PROVISOIRE validée par Malika le 05/12/2026 : chaque catégorie de cuisine actuelle (`menu_categories.nom`) est rangée dans
 * une catégorie de plats ; une catégorie sans établissement n'est pas affichée. Pur et testé (scripts/tests/categories-plats.test.mts).
 */
export type CleCategoriePlats =
  | "cuisine-guineenne" | "grillades" | "fast-food" | "petit-dejeuner" | "cuisines-afrique" | "cuisines-monde" | "patisseries" | "boissons" | "traiteur";

export interface CategoriePlats {
  cle: CleCategoriePlats;
  libelle: string;
  /** Libellé court des tuiles de l'accueil. */
  court: string;
  /** Catégories de cuisine actuelles regroupées ici (noms exacts de `menu_categories`). */
  sources: readonly string[];
}

export const CATEGORIES_PLATS: readonly CategoriePlats[] = [
  { cle: "cuisine-guineenne", libelle: "Cuisine guinéenne", court: "Guinéenne", sources: ["Riz & sauces"] },
  { cle: "grillades", libelle: "Grillades et braisés", court: "Grillades", sources: ["Grillades"] },
  { cle: "fast-food", libelle: "Fast-food et sandwichs", court: "Fast-food", sources: ["Fast-food", "Italien et pizzas"] },
  { cle: "petit-dejeuner", libelle: "Petit-déjeuner et cuisine de rue", court: "Petit-déjeuner", sources: ["Petit-déjeuner"] },
  { cle: "cuisines-afrique", libelle: "Cuisines d'Afrique", court: "Cuisines d'Afrique", sources: ["Africain", "Maghrébin"] },
  {
    cle: "cuisines-monde", libelle: "Cuisines du monde", court: "Cuisines du monde",
    sources: ["Cuisine du monde", "Indien", "Libanais et oriental", "Asiatique", "Mexicain", "Européen", "Français", "Antillais et créole", "Méditerranéen"],
  },
  { cle: "patisseries", libelle: "Pains, pâtisseries et desserts", court: "Pâtisseries", sources: [] },
  { cle: "boissons", libelle: "Boissons", court: "Boissons", sources: [] },
  { cle: "traiteur", libelle: "Traiteur et événements", court: "Traiteur", sources: [] },
];

/** Catégorie de plats d'une catégorie de cuisine actuelle, ou `null` si elle n'est pas rangée. */
export function categorieDePlats(nomCuisine: string): CleCategoriePlats | null {
  return CATEGORIES_PLATS.find((c) => c.sources.includes(nomCuisine))?.cle ?? null;
}

/** Catégories qui ont au moins un établissement, dans l'ordre de référence, avec leur nombre d'établissements. */
export function categoriesNonVides(restaurants: readonly { categorie: string }[]): (CategoriePlats & { nombre: number })[] {
  const nombres = new Map<CleCategoriePlats, number>();
  for (const r of restaurants) {
    const cle = categorieDePlats(r.categorie);
    if (cle) nombres.set(cle, (nombres.get(cle) ?? 0) + 1);
  }
  return CATEGORIES_PLATS.filter((c) => nombres.has(c.cle)).map((c) => ({ ...c, nombre: nombres.get(c.cle) ?? 0 }));
}

export function estCleCategoriePlats(valeur: string | undefined): valeur is CleCategoriePlats {
  return CATEGORIES_PLATS.some((c) => c.cle === valeur);
}

/** Établissements d'une catégorie de plats : ouverts d'abord (ordre du catalogue gardé), avec le compte des ouverts et du total. */
export function listeDeCategorie<R extends { categorie: string; ouvert: boolean; accepteCommandes: boolean }>(
  restaurants: readonly R[], cle: CleCategoriePlats, seulementOuverts: boolean,
): { liste: R[]; ouverts: number; total: number } {
  const dansCategorie = restaurants.filter((r) => categorieDePlats(r.categorie) === cle);
  const estOuvert = (r: R) => r.ouvert && r.accepteCommandes;
  const ouverts = dansCategorie.filter(estOuvert);
  const liste = seulementOuverts ? ouverts : [...ouverts, ...dansCategorie.filter((r) => !estOuvert(r))];
  return { liste, ouverts: ouverts.length, total: dansCategorie.length };
}
