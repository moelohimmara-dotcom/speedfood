/**
 * Profil de goûts d'un client (lot 2 de la recherche, 01/12/2026) : déduit de SES commandes, sans rien lui demander. Fonction pure.
 *
 * Méthode :
 *  - chaque plat commandé pèse sa quantité × une DÉCROISSANCE EXPONENTIELLE de l'ancienneté : poids = quantité × 0,5^(âge / demi-vie),
 *    demi-vie 30 jours (une commande d'il y a un mois compte moitié moins qu'aujourd'hui) ;
 *  - les poids s'additionnent par article, par plat (nom normalisé, tous restaurants), par restaurant et par facette culinaire
 *    (base, sauce, protéine : voir equivalences-plats.ts) ;
 *  - le score personnel d'un plat combine : déjà commandé (45 %), restaurant habituel (15 %), goût (40 %, affinités des facettes) ;
 *  - les découvertes sont choisies par PERTINENCE MARGINALE MAXIMALE (MMR, λ = 0,7) : chaque suggestion doit plaire ET différer des
 *    précédentes (pas trois foufous du même restaurant d'affilée).
 * Aucune donnée de santé n'est déduite. Le client peut couper ces suggestions dans « Mes préférences ».
 */
import { affinite, facettesDe, libelleBase, type Facettes } from "./equivalences-plats.ts";
import { normaliserNom } from "./types-plats.ts";
import type { ArticleOffre, CatalogueOffres, RestaurantOffre } from "./offres-recherche.ts";

export const DEMI_VIE_JOURS = 30;

export interface LigneCommandeProfil {
  menuItemId: string | null;
  nom: string;
  quantite: number;
}
export interface CommandeProfil {
  creeLe: string;
  restaurantId: string;
  lignes: readonly LigneCommandeProfil[];
}

interface PlatRetenu { nom: string; poids: number; fois: number }

export interface ProfilGouts {
  /** Poids par article commandé (identifiant). */
  articles: Map<string, number>;
  /** Par plat, nom normalisé (le même plat chez un autre restaurant compte aussi). */
  plats: Map<string, PlatRetenu>;
  restaurants: Map<string, number>;
  base: Map<string, number>;
  sauce: Map<string, number>;
  proteine: Map<string, number>;
  /** Nombre de commandes prises en compte. */
  commandes: number;
}

export function profilVide(): ProfilGouts {
  return { articles: new Map(), plats: new Map(), restaurants: new Map(), base: new Map(), sauce: new Map(), proteine: new Map(), commandes: 0 };
}

const ajouter = (m: Map<string, number>, cle: string, v: number) => m.set(cle, (m.get(cle) ?? 0) + v);

/** Poids d'une commande passée selon son âge (1 aujourd'hui, 0,5 à 30 jours, 0,25 à 60 jours…). Une date future ou illisible compte 1 ou 0. */
export function decroissance(creeLe: string, maintenant: Date, demiVieJours = DEMI_VIE_JOURS): number {
  const t = new Date(creeLe).getTime();
  if (Number.isNaN(t)) return 0;
  const ageJours = Math.max(0, (maintenant.getTime() - t) / 86_400_000);
  return Math.pow(0.5, ageJours / demiVieJours);
}

export function construireProfil(commandes: readonly CommandeProfil[], maintenant: Date, demiVieJours = DEMI_VIE_JOURS): ProfilGouts {
  const p = profilVide();
  for (const c of commandes) {
    const d = decroissance(c.creeLe, maintenant, demiVieJours);
    if (d <= 0) continue;
    p.commandes++;
    let total = 0;
    for (const l of c.lignes) {
      const q = Math.max(1, Math.min(20, Math.round(l.quantite) || 1));
      const w = q * d;
      total += w;
      if (l.menuItemId) ajouter(p.articles, l.menuItemId, w);
      const cle = normaliserNom(l.nom);
      if (cle) {
        const ancien = p.plats.get(cle);
        p.plats.set(cle, { nom: ancien?.nom ?? l.nom, poids: (ancien?.poids ?? 0) + w, fois: (ancien?.fois ?? 0) + 1 });
      }
      const f = facettesDe(l.nom);
      for (const b of f.base) ajouter(p.base, b, w);
      for (const s of f.sauce) ajouter(p.sauce, s, w);
      for (const pr of f.proteine) ajouter(p.proteine, pr, w);
    }
    ajouter(p.restaurants, c.restaurantId, total);
  }
  return p;
}

const maximum = (m: Map<string, number>) => Math.max(0, ...m.values());

/** Goût (0 à 1) pour une facette d'un plat : meilleure affinité pondérée par les poids du profil, rapportée au poids le plus fort. */
function goutFacette(profil: Map<string, number>, facette: "base" | "sauce" | "proteine", valeurs: readonly string[]): number {
  const max = maximum(profil);
  if (max === 0 || valeurs.length === 0) return 0;
  let meilleur = 0;
  for (const v of valeurs) for (const [q, w] of profil) meilleur = Math.max(meilleur, (w / max) * affinite(facette, q, v));
  return meilleur;
}

/** Goût (0 à 1) du client pour un plat qu'il n'a peut-être jamais commandé, d'après les facettes. */
export function gout(profil: ProfilGouts, f: Facettes): number {
  const b = goutFacette(profil.base, "base", f.base);
  const s = goutFacette(profil.sauce, "sauce", f.sauce);
  const p = goutFacette(profil.proteine, "proteine", f.proteine);
  return Math.min(1, 0.6 * b + 0.25 * s + 0.15 * p);
}

/** Combien de fois le client a commandé ce plat (même nom, tous restaurants) ; 0 sinon. */
export function foisCommande(profil: ProfilGouts, nom: string): number {
  return profil.plats.get(normaliserNom(nom))?.fois ?? 0;
}

/** Score personnel (0 à 1) d'un article : déjà commandé 45 %, restaurant habituel 15 %, goût 40 %. 0 pour un profil vide. */
export function scorePersonnel(profil: ProfilGouts | null | undefined, article: { id: string; restaurantId: string; nom: string }): number {
  if (!profil || profil.commandes === 0) return 0;
  const maxPlat = Math.max(0, ...[...profil.plats.values()].map((x) => x.poids));
  const parArticle = profil.articles.get(article.id) ?? 0;
  const parPlat = profil.plats.get(normaliserNom(article.nom))?.poids ?? 0;
  const deja = maxPlat > 0 ? Math.min(1, Math.max(parArticle, parPlat) / maxPlat) : 0;
  const maxResto = maximum(profil.restaurants);
  const resto = maxResto > 0 ? (profil.restaurants.get(article.restaurantId) ?? 0) / maxResto : 0;
  return 0.45 * deja + 0.15 * resto + 0.4 * gout(profil, facettesDe(article.nom));
}

export interface Suggestion {
  article: ArticleOffre;
  restaurant: RestaurantOffre;
  /** Raison courte, affichée sous le plat. */
  raison: string;
}

const commandable = (a: ArticleOffre, r: RestaurantOffre) => a.disponibilite !== "epuise" && r.ouvert && r.accepteCommandes;

/** Bras d'exploration d'une découverte : sa base (« foutou »), sinon sa sauce, sinon « autre ». */
export function brasDecouverte(f: Facettes): string {
  return f.base[0] ?? f.sauce[0] ?? "autre";
}

/** « le foutou », « l'attiéké », « les pâtes », « la banane plantain ». */
export function avecArticle(base: string): string {
  const l = libelleBase(base);
  if (base === "pates") return "les pâtes";
  if (base === "plantain") return "la banane plantain";
  return /^[aeiouyhâéèêîôû]/i.test(l) ? `l'${l}` : `le ${l}`;
}

/** Base préférée du client (la plus lourde), pour « Parce que vous aimez le foutou ». */
function basePreferee(profil: ProfilGouts): string | null {
  let meilleure: string | null = null;
  let poids = 0;
  for (const [b, w] of profil.base) if (w > poids) { meilleure = b; poids = w; }
  return meilleure;
}

/**
 * « Pour vous » : les plats préférés du client que l'on peut commander maintenant (le même article d'abord, sinon le même plat ailleurs),
 * puis des DÉCOUVERTES (plats jamais commandés qui ressemblent à ses goûts), variées par MMR.
 */
export function suggestionsPourVous(profil: ProfilGouts, catalogue: CatalogueOffres, options: { preferes?: number; decouvertes?: number; /** Lot 3 : coefficient d'exploration (bandit) par bras (base du plat), 1 par défaut. */ coefficient?: (bras: string) => number } = {}): { preferes: Suggestion[]; decouvertes: Suggestion[] } {
  if (profil.commandes === 0) return { preferes: [], decouvertes: [] };
  const maxPreferes = options.preferes ?? 6;
  const maxDecouvertes = options.decouvertes ?? 8;

  // 1. Plats préférés : pour chaque plat du profil (du plus lourd au plus léger), l'offre commandable la plus sûre.
  const preferes: Suggestion[] = [];
  const dejaPris = new Set<string>();
  const platsTries = [...profil.plats.entries()].sort((a, b) => b[1].poids - a[1].poids);
  const parNom = new Map<string, ArticleOffre[]>();
  for (const a of catalogue.articles.values()) {
    const cle = normaliserNom(a.nom);
    if (!profil.plats.has(cle)) continue;
    parNom.set(cle, [...(parNom.get(cle) ?? []), a]);
  }
  for (const [cle, plat] of platsTries) {
    if (preferes.length >= maxPreferes) break;
    const candidats = (parNom.get(cle) ?? [])
      .map((a) => ({ a, r: catalogue.restaurants.get(a.restaurantId) }))
      .filter((x): x is { a: ArticleOffre; r: RestaurantOffre } => Boolean(x.r) && commandable(x.a, x.r!))
      // Le même article d'abord, puis le restaurant le plus fréquenté, puis le prix.
      .sort((x, y) => (profil.articles.get(y.a.id) ?? 0) - (profil.articles.get(x.a.id) ?? 0) || (profil.restaurants.get(y.r.id) ?? 0) - (profil.restaurants.get(x.r.id) ?? 0) || x.a.prixGnf - y.a.prixGnf);
    const choix = candidats[0];
    if (!choix) continue;
    dejaPris.add(choix.a.id);
    preferes.push({ article: choix.a, restaurant: choix.r, raison: plat.fois > 1 ? `Vous l'avez commandé ${plat.fois} fois` : "Vous l'avez déjà commandé" });
  }

  // 2. Découvertes : plats jamais commandés, au goût du client, variés (MMR).
  const base = basePreferee(profil);
  const raisonDecouverte = base ? `Parce que vous aimez ${avecArticle(base)}` : "D'après vos commandes";
  const pool: { a: ArticleOffre; r: RestaurantOffre; f: Facettes; g: number }[] = [];
  for (const a of catalogue.articles.values()) {
    if (dejaPris.has(a.id) || profil.plats.has(normaliserNom(a.nom))) continue;
    const r = catalogue.restaurants.get(a.restaurantId);
    if (!r || !commandable(a, r)) continue;
    const f = facettesDe(a.nom);
    if (f.base.length === 0 && f.sauce.length === 0) continue;
    const g = gout(profil, f);
    // Le seuil de goût porte sur le goût seul ; le coefficient d'exploration ne fait que réordonner les plats retenus.
    if (g >= 0.35) pool.push({ a, r, f, g: g * (options.coefficient ? options.coefficient(brasDecouverte(f)) : 1) });
  }
  const similarite = (x: (typeof pool)[number], y: (typeof pool)[number]) => {
    const memeResto = x.r.id === y.r.id ? 0.5 : 0;
    const memeBase = x.f.base.some((b) => y.f.base.includes(b)) ? 0.35 : 0;
    const memeSauce = x.f.sauce.some((s) => y.f.sauce.includes(s)) ? 0.15 : 0;
    return memeResto + memeBase + memeSauce;
  };
  const LAMBDA = 0.7;
  const choisis: (typeof pool)[number][] = [];
  const restants = pool.sort((x, y) => y.g - x.g || x.a.prixGnf - y.a.prixGnf).slice(0, 300);
  while (choisis.length < maxDecouvertes && restants.length > 0) {
    let meilleurIndex = 0;
    let meilleurScore = -Infinity;
    for (let i = 0; i < restants.length; i++) {
      const c = restants[i];
      const redondance = choisis.length === 0 ? 0 : Math.max(...choisis.map((s) => similarite(c, s)));
      const mmr = LAMBDA * c.g - (1 - LAMBDA) * redondance;
      if (mmr > meilleurScore) { meilleurScore = mmr; meilleurIndex = i; }
    }
    choisis.push(restants.splice(meilleurIndex, 1)[0]);
  }
  return { preferes, decouvertes: choisis.map((c) => ({ article: c.a, restaurant: c.r, raison: raisonDecouverte })) };
}
