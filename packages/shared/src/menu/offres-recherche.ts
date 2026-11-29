/**
 * Recherche par ARTICLE dans tout le catalogue, présentée en OFFRES comparables (web et appli, 29/11/2026).
 *
 * Principe produit : la pertinence de l'article guide ; quartier, budget, livraison et retrait aident ensuite à choisir entre les offres.
 *  - Toujours tout le catalogue (autres quartiers, communes, villes) : un quartier choisi sert de REPÈRE de livraison, jamais de filtre implicite.
 *  - Ordre par défaut : niveau de correspondance (exact, proche, similaire), puis, à pertinence comparable, plat confirmé, commande possible, proximité.
 *    « Poulet braisé entier » éloigné passe donc devant « Sandwich au poulet » voisin.
 *  - Quatre informations distinctes : l'article est référencé (il est là), le plat a été confirmé récemment, le restaurant prend des commandes,
 *    il livre à l'endroit demandé. Rien n'est inventé : sans zone déclarée, « Livraison à confirmer ».
 *  - États vides distincts : article introuvable, ou offres écartées par un filtre (on propose alors de retirer CE filtre seulement).
 * Fonction pure, sans réseau : l'appli l'appelle sur l'index d'articles, le web sur le catalogue lu côté serveur.
 */
import { etatDepuisTexte, heureLisible, momentConakry } from "../horaires/horaires.ts";
import { indexerArticle, preparerRequete, rechercherArticles, resoudreRequete, type IndexArticles, type NiveauArticle } from "./recherche-articles.ts";

export type DisponibiliteOffre = "disponible" | "a_confirmer" | "epuise";

export interface ZoneDesservieOffre { communeId: string | null; quartierId: string | null; fraisGnf: number | null }

export interface RestaurantOffre {
  id: string;
  nom: string;
  /** Quartier ou ville affiché (« Kipé », « Kindia »). */
  lieu: string;
  quartierId?: string | null;
  communeId?: string | null;
  ouvert: boolean;
  accepteCommandes: boolean;
  horaires?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  /** Zones de livraison déclarées ; `undefined` ou vide : le restaurant n'a rien déclaré (on n'affirme rien). */
  zones?: readonly ZoneDesservieOffre[];
}

export interface ArticleOffre {
  id: string;
  restaurantId: string;
  nom: string;
  description?: string;
  prixGnf: number;
  disponibilite: DisponibiliteOffre;
  /** Dernière confirmation du plat par le restaurant (ISO) ; absente si jamais confirmé ou inconnue. */
  confirmeLe?: string | null;
  photo?: string | null;
  illustratif?: boolean;
}

/** Repère de livraison : un quartier (et sa commune). Sert aux libellés « Livre à … » et au filtre volontaire « Livre dans mon quartier ». */
export interface RepereLivraison { quartierId: string | null; communeId: string; nom: string }
export interface Point { latitude: number; longitude: number }

export type TriOffres = "pertinence" | "prix" | "distance";
export interface FiltresOffres {
  ouvertMaintenant?: boolean;
  /** Seulement les offres livrées au repère (exige un repère). */
  livreDansMonQuartier?: boolean;
  aEmporter?: boolean;
  /** Budget maximal en GNF, prix du plat seul. */
  budgetMax?: number | null;
}
export type FiltreOffres = keyof FiltresOffres;

export type LivraisonOffre = "livre" | "ne_livre_pas" | "a_confirmer";

export interface Offre {
  article: ArticleOffre;
  restaurant: RestaurantOffre;
  niveau: NiveauArticle;
  score: number;
  commandable: boolean;
  /** Par rapport au repère ; sans repère : `a_confirmer` si des zones existent mais qu'on ne sait pas où livrer. */
  livraison: LivraisonOffre;
  fraisLivraisonGnf: number | null;
  /** Distance au point d'origine (position fournie ou centre du quartier choisi) ; `null` si l'une des coordonnées manque. */
  distanceKm: number | null;
  /** Libellés prêts à afficher, dans l'ordre de l'écran. */
  libelles: { plat: string; commandes: string; reception: string };
}

export interface ResultatOffres {
  /** `introuvable` : aucun article ne répond ; `filtre_vide` : des offres existent mais les filtres les écartent toutes. */
  etat: "requete_vide" | "introuvable" | "filtre_vide" | "ok";
  offres: Offre[];
  /** Nombre d'offres trouvées AVANT les filtres (pour « Voir toutes les offres »). */
  totalSansFiltres: number;
  /** Filtres actifs qui ont écarté des offres (le premier sert au message « Aucune livraison confirmée à Kipé… »). */
  filtresBloquants: FiltreOffres[];
}

/** Index préparé une fois (articles indexés + restaurants par identifiant). */
export interface CatalogueOffres { index: IndexArticles; articles: Map<string, ArticleOffre>; restaurants: Map<string, RestaurantOffre> }

export function preparerCatalogueOffres(articles: readonly ArticleOffre[], restaurants: readonly RestaurantOffre[]): CatalogueOffres {
  const parRestaurant = new Map(restaurants.map((r) => [r.id, r] as const));
  const retenus = articles.filter((a) => parRestaurant.has(a.restaurantId));
  const indexes = retenus.map((a) => indexerArticle({ id: a.id, restaurantId: a.restaurantId, nom: a.nom, description: a.description ?? "" }));
  const mots = new Set<string>();
  for (const a of indexes) { for (const m of a.motsNom) mots.add(m); for (const m of a.motsDesc) mots.add(m); }
  return { index: { articles: indexes, vocabulaire: [...mots] }, articles: new Map(retenus.map((a) => [a.id, a] as const)), restaurants: parRestaurant };
}

/** Distance à vol d'oiseau en km (haversine). */
export function distanceKm(a: Point, b: Point): number {
  const r = 6371; const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad; const dLon = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function livraisonVers(restaurant: RestaurantOffre, repere: RepereLivraison | null): { statut: LivraisonOffre; fraisGnf: number | null } {
  const zones = restaurant.zones ?? [];
  if (!repere || zones.length === 0) return { statut: "a_confirmer", fraisGnf: null };
  const ligne = (repere.quartierId ? zones.find((z) => z.quartierId === repere.quartierId) : undefined) ?? zones.find((z) => z.communeId === repere.communeId);
  return ligne ? { statut: "livre", fraisGnf: ligne.fraisGnf } : { statut: "ne_livre_pas", fraisGnf: null };
}

/** « 10:42 » à l'heure de Conakry (UTC+0), ou « hier à 18:05 », ou la date courte au-delà. */
export function heureConfirmation(iso: string, maintenant: Date): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const hm = `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  const jours = Math.floor(maintenant.getTime() / 86_400_000) - Math.floor(d.getTime() / 86_400_000);
  if (jours <= 0) return hm;
  if (jours === 1) return `hier à ${hm}`;
  return `le ${d.getUTCDate()}/${d.getUTCMonth() + 1} à ${hm}`;
}

/** État du restaurant pour la ligne d'offre : « Commandes ouvertes », « Fermé · ouvre à 11h », « Commandes en pause ». */
export function libelleCommandes(r: RestaurantOffre, maintenant: Date): string {
  if (r.ouvert && r.accepteCommandes) return "Commandes ouvertes";
  if (r.ouvert) return "Commandes en pause";
  const horaire = etatDepuisTexte(r.horaires, maintenant);
  if (horaire?.prochaineOuverture) {
    const { jour } = momentConakry(maintenant);
    const ecart = (horaire.prochaineOuverture.jour - jour + 7) % 7;
    const heure = heureLisible(horaire.prochaineOuverture.debutMin);
    return ecart === 0 ? `Fermé · ouvre à ${heure}` : ecart === 1 ? `Fermé · ouvre demain à ${heure}` : `Fermé · ${horaire.libelle.replace(/^Ouvre /, "ouvre ")}`;
  }
  return "Fermé";
}

export function libellePlat(a: ArticleOffre, maintenant: Date): string {
  if (a.disponibilite === "epuise") return "Épuisé";
  if (a.disponibilite === "disponible" && a.confirmeLe) { const h = heureConfirmation(a.confirmeLe, maintenant); if (h) return `Plat confirmé à ${h}`.replace("à hier", "hier").replace("à le ", "le "); }
  return "Plat à confirmer";
}

export function libelleReception(livraison: LivraisonOffre, repere: RepereLivraison | null, fraisGnf: number | null): string {
  if (livraison === "livre" && repere) return fraisGnf !== null ? `Livre à ${repere.nom} · ${fraisGnf === 0 ? "livraison gratuite" : `${fraisGnf.toLocaleString("fr-FR")} GNF`}` : `Livre à ${repere.nom}`;
  if (livraison === "ne_livre_pas") return "À retirer sur place";
  return "Livraison à confirmer · retrait possible";
}

const RANG_NIVEAU: Record<NiveauArticle, number> = { exact: 0, proche: 1, similaire: 2 };
const RANG_DISPO: Record<DisponibiliteOffre, number> = { disponible: 0, a_confirmer: 1, epuise: 2 };
/** « Pertinence comparable » : deux scores dans la même tranche de 0,05 sont départagés par la disponibilité, la commande et la proximité. */
const tranche = (score: number) => Math.round(score * 20);

export interface OptionsOffres {
  filtres?: FiltresOffres;
  tri?: TriOffres;
  repere?: RepereLivraison | null;
  /** Origine des distances : position fournie par la personne, ou centre du quartier choisi. Jamais demandée ici. */
  origine?: Point | null;
  maintenant?: Date;
  limite?: number;
}

export function chercherOffres(saisie: string, catalogue: CatalogueOffres, options: OptionsOffres = {}): ResultatOffres {
  const requete = preparerRequete(saisie);
  if (!requete || requete.compacte.length < 2) return { etat: "requete_vide", offres: [], totalSansFiltres: 0, filtresBloquants: [] };
  const maintenant = options.maintenant ?? new Date();
  const repere = options.repere ?? null;
  const origine = options.origine ?? null;
  const trouves = rechercherArticles(resoudreRequete(requete, catalogue.index), catalogue.index, options.limite ?? 400);
  const toutes: Offre[] = [];
  for (const t of trouves) {
    const article = catalogue.articles.get(t.article.id);
    const restaurant = article ? catalogue.restaurants.get(article.restaurantId) : undefined;
    if (!article || !restaurant) continue;
    const livraison = livraisonVers(restaurant, repere);
    const distance = origine && typeof restaurant.latitude === "number" && typeof restaurant.longitude === "number" ? distanceKm(origine, { latitude: restaurant.latitude, longitude: restaurant.longitude }) : null;
    toutes.push({
      article, restaurant, niveau: t.niveau, score: t.score,
      commandable: restaurant.ouvert && restaurant.accepteCommandes && article.disponibilite !== "epuise",
      livraison: livraison.statut, fraisLivraisonGnf: livraison.fraisGnf, distanceKm: distance,
      libelles: { plat: libellePlat(article, maintenant), commandes: libelleCommandes(restaurant, maintenant), reception: libelleReception(livraison.statut, repere, livraison.fraisGnf) },
    });
  }
  if (toutes.length === 0) return { etat: "introuvable", offres: [], totalSansFiltres: 0, filtresBloquants: [] };

  const f = options.filtres ?? {};
  const tests: [FiltreOffres, (o: Offre) => boolean][] = [];
  if (f.ouvertMaintenant) tests.push(["ouvertMaintenant", (o) => o.restaurant.ouvert && o.restaurant.accepteCommandes]);
  if (f.livreDansMonQuartier && repere) tests.push(["livreDansMonQuartier", (o) => o.livraison === "livre"]);
  if (f.aEmporter) tests.push(["aEmporter", (o) => o.restaurant.accepteCommandes]);
  if (typeof f.budgetMax === "number" && f.budgetMax > 0) tests.push(["budgetMax", (o) => o.article.prixGnf <= (f.budgetMax as number)]);
  const gardees = toutes.filter((o) => tests.every(([, t]) => t(o)));
  const filtresBloquants = tests.filter(([, t]) => !toutes.some((o) => t(o))).map(([n]) => n);

  const tri = options.tri ?? "pertinence";
  const departage = (a: Offre, b: Offre) =>
    RANG_DISPO[a.article.disponibilite] - RANG_DISPO[b.article.disponibilite] ||
    Number(b.commandable) - Number(a.commandable) ||
    (a.distanceKm ?? Number.POSITIVE_INFINITY) - (b.distanceKm ?? Number.POSITIVE_INFINITY);
  gardees.sort((a, b) => {
    // Les correspondances exactes et proches restent devant les suggestions larges, quel que soit le tri.
    const groupe = Number(a.niveau === "similaire") - Number(b.niveau === "similaire");
    if (groupe !== 0) return groupe;
    if (tri === "prix") return a.article.prixGnf - b.article.prixGnf || RANG_NIVEAU[a.niveau] - RANG_NIVEAU[b.niveau] || departage(a, b);
    if (tri === "distance") return (a.distanceKm ?? Number.POSITIVE_INFINITY) - (b.distanceKm ?? Number.POSITIVE_INFINITY) || RANG_NIVEAU[a.niveau] - RANG_NIVEAU[b.niveau] || b.score - a.score;
    return RANG_NIVEAU[a.niveau] - RANG_NIVEAU[b.niveau] || tranche(b.score) - tranche(a.score) || departage(a, b) || b.score - a.score || a.article.prixGnf - b.article.prixGnf;
  });
  return { etat: gardees.length === 0 ? "filtre_vide" : "ok", offres: gardees, totalSansFiltres: toutes.length, filtresBloquants };
}

/**
 * « Dans mon budget » (signature Speedfood) : sans mot tapé, tous les plats à `budgetMax` GNF ou moins. D'abord ceux livrés au repère (ou dans son quartier),
 * puis ceux qu'on peut commander maintenant, plat confirmé, et le plat le plus copieux pour le budget (prix décroissant).
 * Le budget porte sur le PLAT SEUL ; `totalAvecLivraison` est donné quand les frais vers le repère sont connus.
 */
export function offresBudget(catalogue: CatalogueOffres, budgetMax: number, options: Omit<OptionsOffres, "tri"> = {}): (Offre & { totalAvecLivraison: number | null })[] {
  const maintenant = options.maintenant ?? new Date();
  const repere = options.repere ?? null; const origine = options.origine ?? null;
  const f = options.filtres ?? {};
  const rang = (o: Offre) => (o.livraison === "livre" || (repere && o.restaurant.quartierId && o.restaurant.quartierId === repere.quartierId) ? 0 : o.livraison === "a_confirmer" ? 1 : 2);
  const offres: (Offre & { totalAvecLivraison: number | null })[] = [];
  for (const article of catalogue.articles.values()) {
    if (article.prixGnf > budgetMax || article.disponibilite === "epuise") continue;
    const restaurant = catalogue.restaurants.get(article.restaurantId); if (!restaurant) continue;
    if (f.ouvertMaintenant && !(restaurant.ouvert && restaurant.accepteCommandes)) continue;
    const livraison = livraisonVers(restaurant, repere);
    if (f.livreDansMonQuartier && repere && livraison.statut !== "livre") continue;
    const distance = origine && typeof restaurant.latitude === "number" && typeof restaurant.longitude === "number" ? distanceKm(origine, { latitude: restaurant.latitude, longitude: restaurant.longitude }) : null;
    offres.push({ article, restaurant, niveau: "exact", score: 1, commandable: restaurant.ouvert && restaurant.accepteCommandes, livraison: livraison.statut, fraisLivraisonGnf: livraison.fraisGnf, distanceKm: distance,
      libelles: { plat: libellePlat(article, maintenant), commandes: libelleCommandes(restaurant, maintenant), reception: libelleReception(livraison.statut, repere, livraison.fraisGnf) },
      totalAvecLivraison: livraison.statut === "livre" && livraison.fraisGnf !== null ? article.prixGnf + livraison.fraisGnf : null });
  }
  return offres.sort((a, b) => rang(a) - rang(b) || Number(b.commandable) - Number(a.commandable) || RANG_DISPO[a.article.disponibilite] - RANG_DISPO[b.article.disponibilite] || b.article.prixGnf - a.article.prixGnf || (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
}

/** « Plat seul » ou « 35 000 GNF avec la livraison à Kipé », et si la livraison fait dépasser le budget. */
export function phraseBudget(o: Offre & { totalAvecLivraison: number | null }, budgetMax: number, repere: RepereLivraison | null): string {
  if (o.totalAvecLivraison === null || !repere) return "Budget : plat seul (frais de livraison à confirmer)";
  const total = `${o.totalAvecLivraison.toLocaleString("fr-FR")} GNF avec la livraison à ${repere.nom}`;
  return o.totalAvecLivraison <= budgetMax ? total : `${total} (au-delà du budget)`;
}

/** Message de l'état vide quand des filtres ont tout écarté (le bouton « Voir toutes les offres » retire seulement ce filtre). */
export function messageFiltreVide(filtre: FiltreOffres, repere: RepereLivraison | null, budgetMax?: number | null): string {
  switch (filtre) {
    case "livreDansMonQuartier": return `Aucune livraison confirmée à ${repere?.nom ?? "votre quartier"} pour cet article`;
    case "ouvertMaintenant": return "Aucun restaurant ouvert ne propose cet article pour le moment";
    case "aEmporter": return "Aucune offre à emporter disponible pour cet article";
    case "budgetMax": return `Aucune offre à ${(budgetMax ?? 0).toLocaleString("fr-FR")} GNF ou moins pour cet article`;
  }
}

/** Distance lisible, avec son origine RÉELLE : « à environ 2,4 km de vous » ou « à environ 2,4 km du centre de Kipé ». */
export function libelleDistance(km: number | null, origine: { type: "position" } | { type: "quartier"; nom: string } | null): string | null {
  if (km === null || !origine) return null;
  const v = km < 10 ? km.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) : Math.round(km).toLocaleString("fr-FR");
  return origine.type === "position" ? `À environ ${v} km de vous` : `À environ ${v} km du centre de ${origine.nom}`;
}
