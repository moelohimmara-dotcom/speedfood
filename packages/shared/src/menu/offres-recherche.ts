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
import { ecarterPourCouverture } from "./couverture-restaurant.ts";
import { typeDePlat } from "./types-plats.ts";
import { verifierBudget } from "../commande/regles-commande.ts";
import { foisCommande, scorePersonnel, type ProfilGouts } from "./profil-gouts.ts";
import { indexerArticle, preparerRequete, rechercherArticles, resoudreRequete, type IndexArticles, type NiveauArticle } from "./recherche-articles.ts";

export type DisponibiliteOffre = "disponible" | "a_confirmer" | "epuise";

export interface ZoneDesservieOffre { communeId: string | null; quartierId: string | null }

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
  /** Format déclaré par le restaurant (lot C4b : portion, demi, entier…) ; absent tant que la colonne n'existe pas ou qu'il n'est pas déclaré. */
  format?: string | null;
  /** Grammes ou centilitres pour les formats « poids » et « volume ». */
  formatQuantite?: number | null;
  /** Prix hors promotion quand une promotion s'applique (le prix habituel se calcule sur lui) ; absent sinon. */
  prixNormalGnf?: number | null;
  /** Prix non reconfirmé à temps (décision du 05/12/2026) ; absent : on n'affirme rien. */
  prixAConfirmer?: boolean;
}

/** Repère de livraison : un quartier (et sa commune). Sert aux libellés « Livre à … » et au filtre volontaire « Livre dans mon quartier ». */
export interface RepereLivraison {
  quartierId: string | null; communeId: string; nom: string;
  /** Frais du barème Speedfood vers ce quartier (le même calcul qu'à la commande) ; absent ou `null` : aucun montant annoncé. */
  fraisVers?: (restaurant: RestaurantOffre, sousTotalGnf: number) => number | "hors_rayon" | null;
}
export interface Point { latitude: number; longitude: number }

export type TriOffres = "pertinence" | "prix" | "distance";
export interface FiltresOffres {
  ouvertMaintenant?: boolean;
  /** Seulement les offres livrées au repère (exige un repère). */
  livreDansMonQuartier?: boolean;
  aEmporter?: boolean;
  /** Budget maximal en GNF : les plats (portions de `personnes` comprises) doivent y tenir ; la livraison est signalée à part. */
  budgetMax?: number | null;
}
export type FiltreOffres = keyof FiltresOffres;

export type LivraisonOffre = "livre" | "ne_livre_pas" | "a_confirmer";

export interface Offre {
  article: ArticleOffre;
  restaurant: RestaurantOffre;
  niveau: NiveauArticle;
  score: number;
  /** Plat VOISIN du plat demandé (équivalences culinaires : foufou pour « foutou ») ; toujours présenté comme un autre plat. */
  voisin?: boolean;
  /** Score personnel du client connecté (0 à 1), absent sans profil. */
  perso?: number;
  /** Nombre de fois où le client a commandé ce plat (tous restaurants) ; absent sans profil. */
  dejaCommande?: number;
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
  /** `introuvable` : aucun article ne répond ; `filtre_vide` : les filtres écartent toutes les offres qui répondent vraiment (il peut rester des suggestions larges dans `offres`). */
  etat: "requete_vide" | "introuvable" | "filtre_vide" | "ok";
  offres: Offre[];
  /** Nombre d'offres trouvées AVANT les filtres (pour « Voir toutes les offres »). */
  totalSansFiltres: number;
  /** Filtres actifs qui ont écarté des offres (le premier sert au message « Aucune livraison confirmée à Kipé… »). */
  filtresBloquants: FiltreOffres[];
  /** Vrai quand le moteur a atteint sa limite interne : des offres peuvent exister au-delà, l'écran doit le dire. */
  tronque?: boolean;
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

export function livraisonVers(restaurant: RestaurantOffre, repere: RepereLivraison | null, sousTotalGnf = 0): { statut: LivraisonOffre; fraisGnf: number | null } {
  const zones = restaurant.zones ?? [];
  if (!repere || zones.length === 0) return { statut: "a_confirmer", fraisGnf: null };
  const ligne = (repere.quartierId ? zones.find((z) => z.quartierId === repere.quartierId) : undefined) ?? zones.find((z) => z.communeId === repere.communeId);
  const frais = ligne ? repere.fraisVers?.(restaurant, sousTotalGnf) ?? null : "hors_rayon";
  return frais === "hors_rayon" ? { statut: "ne_livre_pas", fraisGnf: null } : { statut: "livre", fraisGnf: frais };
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
  if (livraison === "livre" && repere) return fraisGnf !== null ? `Livre à ${repere.nom} · ${fraisGnf === 0 ? "livraison gratuite" : `environ ${fraisGnf.toLocaleString("fr-FR")} GNF`}` : `Livre à ${repere.nom}`;
  if (livraison === "ne_livre_pas") return "À retirer sur place";
  return "Livraison à confirmer · retrait possible";
}

/** Au-delà de cette distance, « à emporter » n'est plus une solution : avec un budget, ces adresses passent après les autres. */
const RAYON_EMPORTER_KM = 10;
const estLoin = (o: Offre) => Number(o.distanceKm !== null && o.distanceKm > RAYON_EMPORTER_KM && o.livraison !== "livre");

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
  /** Nombre de portions du même plat (1 par défaut) ; la livraison n'est comptée qu'une fois. */
  personnes?: number;
  /** Profil de goûts du client connecté (lot 2) : départage les offres de pertinence comparable, jamais au-dessus du plat demandé. */
  profil?: ProfilGouts | null;
}

export function chercherOffres(saisie: string, catalogue: CatalogueOffres, options: OptionsOffres = {}): ResultatOffres {
  const requete = preparerRequete(saisie);
  if (!requete || requete.compacte.length < 2) return { etat: "requete_vide", offres: [], totalSansFiltres: 0, filtresBloquants: [] };
  const maintenant = options.maintenant ?? new Date();
  const repere = options.repere ?? null;
  const origine = options.origine ?? null;
  const personnes = options.personnes ?? 1;
  const trouves = rechercherArticles(resoudreRequete(requete, catalogue.index), catalogue.index, options.limite ?? 400);
  // La recherche rend une ligne de plus que la limite : la présence de cette ligne prouve la troncature, sans faux positif à la borne exacte.
  const tronque = trouves.length > (options.limite ?? 400);
  const toutes: Offre[] = [];
  for (const t of trouves.slice(0, options.limite ?? 400)) {
    const article = catalogue.articles.get(t.article.id);
    const restaurant = article ? catalogue.restaurants.get(article.restaurantId) : undefined;
    if (!article || !restaurant) continue;
    const livraison = livraisonVers(restaurant, repere, article.prixGnf * personnes);
    const distance = origine && typeof restaurant.latitude === "number" && typeof restaurant.longitude === "number" ? distanceKm(origine, { latitude: restaurant.latitude, longitude: restaurant.longitude }) : null;
    toutes.push({
      article, restaurant, niveau: t.niveau, score: t.score, ...(t.voisin ? { voisin: true } : {}),
      ...(options.profil && options.profil.commandes > 0 ? { perso: scorePersonnel(options.profil, article), dejaCommande: foisCommande(options.profil, article.nom) } : {}),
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
  if (typeof f.budgetMax === "number" && f.budgetMax > 0) tests.push(["budgetMax", (o) => o.article.prixGnf * personnes <= (f.budgetMax as number)]);
  const gardees = toutes.filter((o) => tests.every(([, t]) => t(o)));
  // Un filtre « bloque » quand il écarte toutes les offres qui répondent vraiment (exactes ou proches), même s'il reste des suggestions larges :
  // la personne doit savoir que l'article existe ailleurs (« Aucune livraison confirmée à Kipé pour cet article » + « Voir toutes les offres »).
  const principales = toutes.filter((o) => o.niveau !== "similaire");
  const reference = principales.length > 0 ? principales : toutes;
  const filtresBloquants = tests.filter(([, t]) => !reference.some((o) => t(o))).map(([n]) => n);
  const principalesGardees = gardees.some((o) => o.niveau !== "similaire");

  const tri = options.tri ?? "pertinence";
  // Proximité connue sans position : une offre livrée au quartier choisi passe devant une offre qui n'y livre pas (Kipé avant Kamsar à pertinence égale).
  const rangLivraison = (o: Offre) => (o.livraison === "livre" ? 0 : o.livraison === "a_confirmer" ? 1 : 2);
  const departage = (a: Offre, b: Offre) =>
    RANG_DISPO[a.article.disponibilite] - RANG_DISPO[b.article.disponibilite] ||
    Number(b.commandable) - Number(a.commandable) ||
    // Lot 2 : à pertinence et disponibilité comparables, ce que le client aime (par quarts, pour ne pas écraser la proximité).
    Math.round((b.perso ?? 0) * 4) - Math.round((a.perso ?? 0) * 4) ||
    rangLivraison(a) - rangLivraison(b) ||
    (a.distanceKm ?? Number.POSITIVE_INFINITY) - (b.distanceKm ?? Number.POSITIVE_INFINITY);
  gardees.sort((a, b) => {
    // Les correspondances exactes et proches restent devant les suggestions larges, quel que soit le tri.
    const groupe = Number(a.niveau === "similaire") - Number(b.niveau === "similaire");
    if (groupe !== 0) return groupe;
    if (tri === "pertinence" && f.budgetMax && estLoin(a) !== estLoin(b)) return estLoin(a) - estLoin(b);
    if (tri === "prix") return a.article.prixGnf - b.article.prixGnf || RANG_NIVEAU[a.niveau] - RANG_NIVEAU[b.niveau] || departage(a, b);
    if (tri === "distance") return (a.distanceKm ?? Number.POSITIVE_INFINITY) - (b.distanceKm ?? Number.POSITIVE_INFINITY) || RANG_NIVEAU[a.niveau] - RANG_NIVEAU[b.niveau] || b.score - a.score;
    return RANG_NIVEAU[a.niveau] - RANG_NIVEAU[b.niveau] || tranche(b.score) - tranche(a.score) || departage(a, b) || b.score - a.score || a.article.prixGnf - b.article.prixGnf;
  });
  const vide = gardees.length === 0 || (principales.length > 0 && !principalesGardees);
  return { etat: vide ? "filtre_vide" : "ok", offres: gardees, totalSansFiltres: reference.length, filtresBloquants: vide && filtresBloquants.length === 0 ? tests.map(([n]) => n) : filtresBloquants, tronque };
}

/**
 * « Dans mon budget » (signature Speedfood) : sans mot tapé, tous les plats dont les portions tiennent dans `budgetMax`. D'abord ceux livrés dans le budget
 * (livraison comprise), puis ceux dont la livraison est inconnue, puis ceux à emporter ; à rang égal, les repas, ouverts, confirmés, les plus copieux.
 */
export interface OffreBudget extends Offre {
  personnes: number;
  /** Prix des portions, sans la livraison. */
  sousTotalGnf: number;
  totalAvecLivraison: number | null;
  /** `livre` : total livré dans le budget ; `retrait` : la livraison fait dépasser, ou ne dessert pas le repère ; `plat_seul` : livraison inconnue. */
  dansLeBudget: "livre" | "retrait" | "plat_seul";
}

/** Place une offre par rapport au budget. L'offre doit avoir été calculée avec le même nombre de personnes (frais selon le sous-total). */
export function versOffreBudget(o: Offre, budgetMax: number, personnes = 1): OffreBudget {
  const sousTotalGnf = o.article.prixGnf * personnes;
  const total = o.livraison === "livre" && o.fraisLivraisonGnf !== null ? sousTotalGnf + o.fraisLivraisonGnf : null;
  const dansLeBudget = total !== null ? (total <= budgetMax ? "livre" : "retrait") : o.livraison === "ne_livre_pas" ? "retrait" : "plat_seul";
  const libelles = total !== null && total > budgetMax ? { ...o.libelles, reception: "À retirer sur place pour rester dans le budget" } : o.libelles;
  return { ...o, libelles, personnes, sousTotalGnf, totalAvecLivraison: total, dansLeBudget };
}

export function offresBudget(catalogue: CatalogueOffres, budgetMax: number, options: Omit<OptionsOffres, "tri"> = {}): OffreBudget[] {
  // Règle du budget plancher : sous 15 000 GNF, aucune offre (l'écran affiche le message de `verifierBudget`).
  if (!verifierBudget(budgetMax).ok) return [];
  const maintenant = options.maintenant ?? new Date();
  const repere = options.repere ?? null; const origine = options.origine ?? null;
  const personnes = options.personnes ?? 1;
  const f = options.filtres ?? {};
  const rang = (o: Offre) => (o.livraison === "livre" || (repere && o.restaurant.quartierId && o.restaurant.quartierId === repere.quartierId) ? 0 : o.livraison === "a_confirmer" ? 1 : 2);
  const offres: OffreBudget[] = [];
  for (const article of catalogue.articles.values()) {
    if (article.prixGnf * personnes > budgetMax || article.disponibilite === "epuise") continue;
    const restaurant = catalogue.restaurants.get(article.restaurantId); if (!restaurant) continue;
    if (f.ouvertMaintenant && !(restaurant.ouvert && restaurant.accepteCommandes)) continue;
    const livraison = livraisonVers(restaurant, repere, article.prixGnf * personnes);
    if (f.livreDansMonQuartier && repere && livraison.statut !== "livre") continue;
    const distance = origine && typeof restaurant.latitude === "number" && typeof restaurant.longitude === "number" ? distanceKm(origine, { latitude: restaurant.latitude, longitude: restaurant.longitude }) : null;
    offres.push(versOffreBudget({ article, restaurant, niveau: "exact", score: 1, commandable: restaurant.ouvert && restaurant.accepteCommandes, livraison: livraison.statut, fraisLivraisonGnf: livraison.fraisGnf, distanceKm: distance,
      libelles: { plat: libellePlat(article, maintenant), commandes: libelleCommandes(restaurant, maintenant), reception: libelleReception(livraison.statut, repere, livraison.fraisGnf) } }, budgetMax, personnes));
  }
  const rangBudget = (o: OffreBudget) => (o.dansLeBudget === "livre" ? 0 : o.dansLeBudget === "plat_seul" ? 1 : 2);
  // Un budget sert d'abord à trouver un REPAS : boissons, alcools et desserts passent après les plats (même règle que la photo de couverture).
  const repas = (o: Offre) => (estRepas(o.article.nom) ? 0 : 1);
  return offres.sort((a, b) => estLoin(a) - estLoin(b) || rangBudget(a) - rangBudget(b) || rang(a) - rang(b) || repas(a) - repas(b) || Number(b.commandable) - Number(a.commandable) || RANG_DISPO[a.article.disponibilite] - RANG_DISPO[b.article.disponibilite] || b.article.prixGnf - a.article.prixGnf || (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
}

/** Types de plat qui ne font pas un repas : boissons, alcools, desserts, en-cas et accompagnements (reconnus par `typeDePlat`). */
const TYPE_NON_REPAS = /^(jus|smoothie|milkshake|the|cafe|eau|soda|biere|vin|glace|gateau|sundae|cookie|donut|muffin|frites|potatoes|onion-rings|beignets-sucres|salade-fruits|yaourt|lait|chocolat|tarte|mousse|panna|tiramisu|creme|cheesecake|eclair|flan|crepes-confiture|limonade|infusion|mocktail|cocktail|margarita|mojito|pina|daiquiri|caipirinha|cognac|whisky|gin|rhum|vodka|tequila|spritz|cosmopolitan|liqueur|lassi|bubble|matcha|masala-chai|horchata|ayran|jallab|punch|boisson|compote|mangue-fraiche|baklava|halva|lokum|kulfi|jalebi|gulab|churros|gaufre|pancakes|chips|arachides|biscotti|pain|croissant|brioche|baguette|cornet-frites|papadum|olives|pickles|riz-vapeur|naan|raita|tzatziki|guacamole|pico)/;
/** Vrai quand l'article peut constituer un repas (« J'ai 30 000 GNF et je cherche un repas »). */
export function estRepas(nom: string): boolean {
  if (ecarterPourCouverture({ nom, section: null })) return false;
  const type = typeDePlat(nom);
  return !(type && TYPE_NON_REPAS.test(type));
}

/** Ce que coûte l'offre au regard du budget : total livré et reste, ou ce qui manque et la solution à emporter. Jamais « dans le budget » sans livraison connue. */
export function phraseBudget(o: OffreBudget, budgetMax: number, repere: RepereLivraison | null): string {
  const f = (n: number) => `${n.toLocaleString("fr-FR")} GNF`;
  const pour = o.personnes > 1 ? `Pour ${o.personnes} : ` : "";
  const emporter = `à emporter ${f(o.sousTotalGnf)}, il vous reste ${f(budgetMax - o.sousTotalGnf)}`;
  if (o.totalAvecLivraison !== null && repere) {
    return o.totalAvecLivraison <= budgetMax
      ? `${pour}${f(o.totalAvecLivraison)} livraison à ${repere.nom} comprise, il vous reste ${f(budgetMax - o.totalAvecLivraison)}`
      : `${pour}livré ${f(o.totalAvecLivraison)}, il vous manque ${f(o.totalAvecLivraison - budgetMax)}. Ou ${emporter}`;
  }
  if (o.dansLeBudget === "retrait" && repere) return `${pour}pas de livraison à ${repere.nom}. ${emporter.charAt(0).toUpperCase()}${emporter.slice(1)}`;
  return `${pour}${f(o.sousTotalGnf)} sans la livraison (${repere ? "à confirmer" : "choisissez votre quartier"})`;
}

/** Quand rien n'est livré dans le budget : le moins cher livré et le moins cher à emporter près de chez soi. `null` sans quartier, ou si une offre livrée tient. */
export function resumeBudget(offres: readonly Offre[], budgetMax: number, personnes: number, repere: RepereLivraison | null): string | null {
  if (!repere) return null;
  const toutes = principalesProposees(offres).map((o) => versOffreBudget(o, budgetMax, personnes));
  if (toutes.length === 0 || toutes.some((o) => o.dansLeBudget === "livre")) return null;
  const f = (n: number) => `${n.toLocaleString("fr-FR")} GNF`;
  const livres = toutes.flatMap((o) => (o.totalAvecLivraison !== null ? [o.totalAvecLivraison] : []));
  const proches = toutes.flatMap((o) => (o.distanceKm !== null && o.distanceKm <= RAYON_EMPORTER_KM ? [o.sousTotalGnf] : []));
  return `Aucune livraison confirmée à ${repere.nom} dans ${f(budgetMax)}${personnes > 1 ? ` pour ${personnes}` : ""}.${livres.length ? ` Le moins cher livré : ${f(Math.min(...livres))}.` : ""}${proches.length ? ` À emporter près de vous dès ${f(Math.min(...proches))}.` : ""}`;
}

/** Titre des résultats : les offres qui répondent vraiment (exactes ou proches), les suggestions larges comptées à part. */
export function titreOffres(offres: readonly Offre[], saisie: string): string {
  const principales = offres.filter((o) => o.niveau !== "similaire").length;
  const larges = offres.length - principales;
  const q = `« ${saisie.trim()} »`;
  if (principales === 0) return larges > 0 ? `Pas d’offre exacte pour ${q} · ${larges} suggestion${larges > 1 ? "s" : ""}` : `Offres pour ${q}`;
  return `${principales} offre${principales > 1 ? "s" : ""} pour ${q}${larges > 0 ? ` · ${larges} suggestion${larges > 1 ? "s" : ""} plus large${larges > 1 ? "s" : ""}` : ""}`;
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

// ===== Lot 1 de la recherche (01/12/2026) : plat demandé partout, plats voisins, côte à côte en tête =====

/** Une offre est « près de vous » si elle livre au quartier choisi, ou si elle est à cette distance (km) ou moins de son centre. */
export const RAYON_PROCHE_KM = 3;

export function estPresDeVous(o: Offre): boolean {
  return o.livraison === "livre" || (o.distanceKm !== null && o.distanceKm <= RAYON_PROCHE_KM);
}

/** Offres qui répondent vraiment à la demande (le plat lui-même, exact ou sous un autre nom), encore proposées (pas épuisées). */
function principalesProposees(offres: readonly Offre[]): Offre[] {
  return offres.filter((o) => o.niveau !== "similaire" && o.article.disponibilite !== "epuise");
}

/**
 * Tête de résultats « côte à côte » (choix de la propriétaire, 01/12/2026) : quand le plat demandé n'existe que LOIN du quartier choisi,
 * on montre en tête, à égalité, la meilleure offre du plat demandé ET l'offre la plus pertinente près de vous (le même plat chez un voisin
 * s'il existe, sinon un plat voisin). Sans repère, ou quand la meilleure offre est déjà près de vous, rien de plus : la liste suffit.
 */
export function teteCoteACote(offres: readonly Offre[], repereConnu: boolean): { demande: Offre; presDeVous: Offre } | null {
  if (!repereConnu) return null;
  const principales = principalesProposees(offres);
  const demande = principales[0];
  if (!demande || estPresDeVous(demande)) return null;
  const presDeVous =
    principales.find(estPresDeVous) ?? offres.find((o) => o.niveau === "similaire" && o.voisin && o.article.disponibilite !== "epuise" && estPresDeVous(o));
  return presDeVous ? { demande, presDeVous } : null;
}

/**
 * Message quand le plat demandé manque : jamais un écran vide, les plats voisins (de tous les quartiers) suivent.
 * `null` quand des offres répondent vraiment à la demande.
 */
export function messagePlatAbsent(offres: readonly Offre[], saisie: string): string | null {
  const q = `« ${saisie.trim()} »`;
  const reponses = offres.filter((o) => o.niveau !== "similaire");
  const voisins = offres.some((o) => o.niveau === "similaire");
  if (reponses.length === 0) return voisins ? `Pas de ${q} disponible pour le moment. Voici des plats proches, dans tous les quartiers.` : null;
  if (principalesProposees(offres).length === 0) return `${q} est épuisé partout pour le moment.${voisins ? " Voici des plats proches." : ""}`;
  return null;
}

/** Vrai si la recherche n'a trouvé aucune offre encore proposée du plat demandé (sert au journal anonyme des recherches sans offre). */
export function sansOffreDuPlat(offres: readonly Offre[]): boolean {
  return principalesProposees(offres).length === 0;
}

/**
 * Distinctions entre offres du plat demandé (front de Pareto réduit à deux critères connus : prix et distance) : « Le moins cher »,
 * « Le plus proche ». Seulement s'il y a au moins deux offres à comparer, et jamais pour un plat voisin.
 */
export function distinctionsOffres(offres: readonly Offre[]): Map<string, string[]> {
  const res = new Map<string, string[]>();
  const principales = principalesProposees(offres);
  if (principales.length < 2) return res;
  const ajouter = (o: Offre, l: string) => res.set(o.article.id, [...(res.get(o.article.id) ?? []), l]);
  const moinsCher = principales.reduce((a, b) => (b.article.prixGnf < a.article.prixGnf ? b : a));
  if (principales.some((o) => o.article.prixGnf > moinsCher.article.prixGnf)) ajouter(moinsCher, "Le moins cher");
  const avecDistance = principales.filter((o) => o.distanceKm !== null);
  if (avecDistance.length >= 2) {
    const plusProche = avecDistance.reduce((a, b) => ((b.distanceKm as number) < (a.distanceKm as number) ? b : a));
    if (avecDistance.some((o) => (o.distanceKm as number) > (plusProche.distanceKm as number))) ajouter(plusProche, "Le plus proche");
  }
  return res;
}
