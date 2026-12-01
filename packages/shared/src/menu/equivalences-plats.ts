/**
 * Équivalences culinaires (lot 1 de la recherche, 01/12/2026) : quand le plat demandé manque, proposer des plats VOISINS au lieu d'un écran vide.
 * « Foutou banane » introuvable : foufou, tô, placali, igname pilée… passent en « plats proches », étiquetés comme des plats différents.
 *
 * Méthode (fonction pure, sans réseau) :
 *  - chaque nom de plat est décrit par des FACETTES : sa base (foutou, tô, riz, attiéké…), sa sauce (graine, gombo, arachide…) et sa protéine ;
 *  - deux bases ont une AFFINITÉ entre 0 et 1 (table ci-dessous, symétrique), 1 pour la même base ;
 *  - la proximité d'un plat avec la recherche est une moyenne pondérée des affinités, sur les seules facettes présentes dans la recherche
 *    (base 0,6 ; sauce 0,3 ; protéine 0,1). C'est une similarité de Jaccard pondérée, adoucie par les affinités ;
 *  - les mots sont comparés par une CLÉ PHONÉTIQUE simple (« foufou » = « fufu », « plakali » = « placali »).
 * Les valeurs d'affinité sont des choix de goût, à valider et ajuster par la propriétaire (docs/REGISTRE-SF-AND-ADM.md, SF-03).
 */

/** Minuscules, sans accents ni ponctuation (même règle que `normaliserNom`, recopiée ici pour éviter une dépendance circulaire). */
function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Clé phonétique d'un mot (déjà normalisé ou non) : rapproche les graphies d'un même son.
 * ou → u, ph → f, qu/ck/c dur → k, y → i, h muet retiré (sauf ch/sh), lettres doublées réduites, e/s/x final retirés (mots de plus de 3 lettres).
 */
export function clePhonetique(mot: string): string {
  let m = normaliser(mot).replace(/ /g, "");
  if (!m) return "";
  m = m
    .replace(/ou/g, "u")
    .replace(/ph/g, "f")
    .replace(/qu/g, "k")
    .replace(/ck/g, "k")
    .replace(/c(?=[aoukrlt]|$)/g, "k")
    .replace(/y/g, "i")
    .replace(/([^cs])h/g, "$1")
    .replace(/^h/, "")
    .replace(/(.)\1+/g, "$1");
  if (m.length > 3) m = m.replace(/[esx]$/, "");
  return m;
}

/** Texte en clés phonétiques, mots séparés par des espaces et entouré d'espaces (pour chercher un terme par mots entiers). */
function textePhonetique(texte: string): string {
  const mots = normaliser(texte).split(" ").filter(Boolean).map(clePhonetique);
  return ` ${mots.join(" ")} `;
}

type Facette = "base" | "sauce" | "proteine";

interface Terme { id: string; libelle: string; termes: readonly string[] }

/** Bases (féculent ou céréale qui porte le repas). L'ordre compte : la première base reconnue d'un nom est sa base principale. */
export const BASES: readonly Terme[] = [
  { id: "foutou", libelle: "foutou", termes: ["foutou", "foutou banane", "foutou igname"] },
  { id: "foufou", libelle: "foufou", termes: ["foufou", "fufu", "fou fou"] },
  { id: "igname-pilee", libelle: "igname pilée", termes: ["igname pilee", "igname pile", "ignames pilees", "pounded yam"] },
  { id: "manioc-pile", libelle: "manioc pilé", termes: ["manioc pile", "manioc pilee"] },
  { id: "kabato", libelle: "kabato", termes: ["kabato"] },
  { id: "to", libelle: "tô", termes: ["to", "tuo"] },
  { id: "placali", libelle: "placali", termes: ["placali", "plakali"] },
  { id: "banku", libelle: "banku", termes: ["banku", "kenkey"] },
  { id: "gari", libelle: "gari", termes: ["gari", "eba", "gari foto"] },
  { id: "attieke", libelle: "attiéké", termes: ["attieke", "atieke", "acheke", "garba"] },
  { id: "couscous", libelle: "couscous", termes: ["couscous"] },
  { id: "fonio", libelle: "fonio", termes: ["fonio"] },
  { id: "plantain", libelle: "banane plantain", termes: ["alloco", "aloko", "plantain", "banane plantain"] },
  { id: "igname", libelle: "igname", termes: ["igname", "ignames"] },
  { id: "riz", libelle: "riz", termes: ["riz", "rice", "arroz", "riz gras", "riz blanc", "jollof"] },
  { id: "pates", libelle: "pâtes", termes: ["spaghetti", "pates", "macaroni", "penne", "tagliatelle"] },
];

export const SAUCES: readonly Terme[] = [
  { id: "graine", libelle: "sauce graine", termes: ["graine", "graines", "sauce palme", "noix de palme"] },
  { id: "gombo", libelle: "sauce gombo", termes: ["gombo", "okra", "okro"] },
  { id: "arachide", libelle: "sauce arachide", termes: ["arachide", "arachides", "mafe", "tigadegue", "tiga dege", "pate d arachide"] },
  { id: "feuille", libelle: "sauce feuille", termes: ["feuille", "feuilles", "saka saka", "sauce feuille", "kopé"] },
  { id: "pistache", libelle: "sauce pistache", termes: ["pistache"] },
  { id: "tomate", libelle: "sauce tomate", termes: ["tomate", "sauce rouge"] },
  { id: "claire", libelle: "sauce claire", termes: ["sauce claire", "sauce legere", "pepper soup"] },
  { id: "yassa", libelle: "yassa", termes: ["yassa", "sauce oignon"] },
  { id: "aubergine", libelle: "sauce aubergine", termes: ["aubergine", "aubergines", "djakatou"] },
  { id: "djansan", libelle: "sauce djansan", termes: ["djansan", "akpi"] },
];

export const PROTEINES: readonly Terme[] = [
  { id: "poulet", libelle: "poulet", termes: ["poulet", "poussin", "chicken"] },
  { id: "poisson", libelle: "poisson", termes: ["poisson", "capitaine", "carpe", "sole", "machoiron", "dorade", "thon", "sardine"] },
  { id: "boeuf", libelle: "bœuf", termes: ["boeuf", "beef"] },
  { id: "mouton", libelle: "mouton", termes: ["mouton", "agneau", "cabri", "chevre"] },
  { id: "viande", libelle: "viande", termes: ["viande"] },
  { id: "crevette", libelle: "crevettes", termes: ["crevette", "crevettes", "gambas"] },
  { id: "tripes", libelle: "tripes", termes: ["tripes", "tripe"] },
  { id: "escargot", libelle: "escargots", termes: ["escargot", "escargots"] },
  { id: "oeuf", libelle: "œufs", termes: ["oeuf", "oeufs"] },
];

/** Affinités entre deux éléments différents d'une même facette (symétriques). Absent : 0, ou la valeur de la grande famille (bases). */
const AFFINITES_BASES: readonly (readonly [string, string, number])[] = [
  // Pâtes pilées et pâtes de céréales : les remplaçants naturels du foutou.
  ["foutou", "foufou", 0.9],
  ["foutou", "igname-pilee", 0.95],
  ["foutou", "manioc-pile", 0.85],
  ["foufou", "manioc-pile", 0.9],
  ["foufou", "igname-pilee", 0.85],
  ["igname-pilee", "manioc-pile", 0.8],
  ["foutou", "to", 0.8],
  ["foufou", "to", 0.8],
  ["to", "kabato", 0.95],
  ["foutou", "kabato", 0.75],
  ["foufou", "kabato", 0.75],
  ["foutou", "placali", 0.75],
  ["foufou", "placali", 0.8],
  ["to", "placali", 0.7],
  ["banku", "foufou", 0.8],
  ["banku", "to", 0.8],
  ["banku", "foutou", 0.75],
  ["gari", "foufou", 0.7],
  // Semoules et graines.
  ["gari", "attieke", 0.6],
  ["placali", "attieke", 0.55],
  ["attieke", "couscous", 0.65],
  ["attieke", "fonio", 0.6],
  ["couscous", "fonio", 0.65],
  // Banane et igname entières.
  ["foutou", "plantain", 0.55],
  ["foutou", "igname", 0.6],
  ["igname", "igname-pilee", 0.7],
  ["igname", "plantain", 0.55],
  ["riz", "fonio", 0.5],
];
/** Toutes les bases « féculent servi avec une sauce » : au minimum 0,4 entre elles (même moment de repas, même façon de manger). */
const GRANDE_FAMILLE_SAUCE = new Set(["foutou", "foufou", "igname-pilee", "manioc-pile", "kabato", "to", "placali", "banku", "gari", "attieke", "couscous", "fonio", "plantain", "igname", "riz"]);
const AFFINITE_GRANDE_FAMILLE = 0.4;

const AFFINITES_SAUCES: readonly (readonly [string, string, number])[] = [
  ["arachide", "pistache", 0.6],
  ["claire", "tomate", 0.4],
  ["graine", "djansan", 0.4],
];
const AFFINITES_PROTEINES: readonly (readonly [string, string, number])[] = [
  ["viande", "boeuf", 0.7],
  ["viande", "mouton", 0.7],
  ["viande", "tripes", 0.4],
  ["poisson", "crevette", 0.4],
];

function tableAffinites(liste: readonly (readonly [string, string, number])[]): Map<string, number> {
  const t = new Map<string, number>();
  for (const [a, b, v] of liste) {
    t.set(`${a}|${b}`, v);
    t.set(`${b}|${a}`, v);
  }
  return t;
}
const TABLES: Record<Facette, Map<string, number>> = {
  base: tableAffinites(AFFINITES_BASES),
  sauce: tableAffinites(AFFINITES_SAUCES),
  proteine: tableAffinites(AFFINITES_PROTEINES),
};

/** Affinité entre deux éléments d'une même facette : 1 identiques, sinon la table, sinon la grande famille (bases), sinon 0. */
export function affinite(facette: Facette, a: string, b: string): number {
  if (a === b) return 1;
  const v = TABLES[facette].get(`${a}|${b}`);
  if (v !== undefined) return v;
  if (facette === "base" && GRANDE_FAMILLE_SAUCE.has(a) && GRANDE_FAMILLE_SAUCE.has(b)) return AFFINITE_GRANDE_FAMILLE;
  return 0;
}

interface TermePrepare { id: string; motif: string; longueur: number }
function preparer(liste: readonly Terme[]): TermePrepare[] {
  // Les termes les plus longs d'abord : « igname pilee » est reconnu avant « igname », « riz gras » avant « riz ».
  return liste
    .flatMap((t) => t.termes.map((x) => ({ id: t.id, motif: textePhonetique(x), longueur: normaliser(x).length })))
    .sort((a, b) => b.longueur - a.longueur);
}
const PREPARES: Record<Facette, TermePrepare[]> = { base: preparer(BASES), sauce: preparer(SAUCES), proteine: preparer(PROTEINES) };

export interface Facettes {
  base: string[];
  sauce: string[];
  proteine: string[];
}

/** Facettes reconnues dans un nom de plat ou une recherche. Un passage reconnu par un terme long n'est pas relu par un terme plus court. */
export function facettesDe(texte: string): Facettes {
  const resultat: Facettes = { base: [], sauce: [], proteine: [] };
  for (const facette of ["base", "sauce", "proteine"] as Facette[]) {
    let reste = textePhonetique(texte);
    for (const t of PREPARES[facette]) {
      if (reste.includes(t.motif)) {
        if (!resultat[facette].includes(t.id)) resultat[facette].push(t.id);
        reste = reste.split(t.motif).join(" ");
      }
    }
  }
  return resultat;
}

/** La recherche désigne un PLAT (une base ou une sauce) : une protéine seule (« poulet ») est déjà bien servie par le texte, sans voisins. */
export function aDesFacettes(f: Facettes): boolean {
  return f.base.length > 0 || f.sauce.length > 0;
}

const POIDS: Record<Facette, number> = { base: 0.6, sauce: 0.3, proteine: 0.1 };
/** Sous ce seuil, un plat n'est pas présenté comme voisin. */
export const SEUIL_EQUIVALENCE = 0.4;

/**
 * Proximité (0 à 1) d'un plat avec la recherche, sur les seules facettes présentes dans la recherche.
 * Une recherche qui nomme une base exige une base voisine (affinité ≥ 0,4) : « foutou » ne ramène jamais un burger, même au poulet.
 */
export function proximite(recherche: Facettes, plat: Facettes): number {
  let somme = 0;
  let poids = 0;
  for (const facette of ["base", "sauce", "proteine"] as Facette[]) {
    if (recherche[facette].length === 0) continue;
    // Pour chaque élément demandé, le meilleur élément du plat ; puis la moyenne sur les éléments demandés.
    const meilleures = recherche[facette].map((q) => Math.max(0, ...plat[facette].map((p) => affinite(facette, q, p))));
    const valeur = meilleures.reduce((a, b) => a + b, 0) / meilleures.length;
    if (facette === "base" && valeur < AFFINITE_GRANDE_FAMILLE) return 0;
    somme += POIDS[facette] * valeur;
    poids += POIDS[facette];
  }
  return poids === 0 ? 0 : somme / poids;
}

/** Base d'un mot isolé (« fufu » → foufou), ou `undefined` : sert à empêcher qu'une faute de frappe confonde deux plats différents. */
const BASE_DU_MOT = new Map<string, string>();
for (const b of BASES) for (const t of b.termes) if (!t.includes(" ")) BASE_DU_MOT.set(clePhonetique(t), b.id);
export function baseDuMot(mot: string): string | undefined {
  return BASE_DU_MOT.get(clePhonetique(mot));
}

/** Libellé de la base principale d'une recherche (« foutou »), pour « Plats proches du foutou ». */
export function libelleBase(id: string): string {
  return BASES.find((b) => b.id === id)?.libelle ?? id;
}

/**
 * Familles proposées en images à l'accueil et quand rien n'est trouvé : chacune lance une recherche réelle (`q`), dont les plats
 * voisins complètent les résultats. `motif` reconnaît un plat de la famille (nom normalisé) pour choisir sa photo.
 */
export type Moment = "matin" | "midi" | "soir";
export const FAMILLES_PLATS: readonly { cle: string; libelle: string; q: string; motif: RegExp; moments: readonly Moment[] }[] = [
  { cle: "riz-sauce", libelle: "Riz sauce", q: "riz sauce", motif: /\briz (sauce|gras|au gras)\b/, moments: ["midi"] },
  { cle: "pates-pilees", libelle: "Foutou, tô, foufou", q: "foutou", motif: /\b(foutou|foufou|fufu|to|placali|kabato)\b/, moments: ["midi", "soir"] },
  { cle: "attieke", libelle: "Attiéké", q: "attiéké", motif: /\battieke\b/, moments: ["midi", "soir"] },
  { cle: "fonio", libelle: "Fonio", q: "fonio", motif: /\bfonio\b/, moments: ["matin", "midi"] },
  { cle: "braise", libelle: "Poulet et poisson braisés", q: "braisé", motif: /\b(poulet|poisson|capitaine) braise\b/, moments: ["soir"] },
  { cle: "brochettes", libelle: "Brochettes", q: "brochettes", motif: /\bbrochettes?\b/, moments: ["soir"] },
  { cle: "burger", libelle: "Burgers", q: "burger", motif: /\bburger\b/, moments: ["soir"] },
  { cle: "pizza", libelle: "Pizzas", q: "pizza", motif: /\bpizza\b/, moments: ["soir"] },
  { cle: "bouillie", libelle: "Bouillie et petit-déjeuner", q: "bouillie", motif: /\bbouillie\b/, moments: ["matin"] },
];

/** Moment de la journée à Conakry (UTC+0) : matin 5 h-10 h, midi 11 h-16 h, soir sinon. */
export function momentDeLaJournee(maintenant: Date): Moment {
  const h = maintenant.getUTCHours();
  return h >= 5 && h < 11 ? "matin" : h >= 11 && h < 17 ? "midi" : "soir";
}

/** Familles dans l'ordre du moment (celles du moment d'abord, ordre d'origine conservé à l'intérieur). Pour tous, sans profil. */
export function famillesDuMoment<T extends { moments: readonly Moment[] }>(familles: readonly T[], maintenant: Date): T[] {
  const m = momentDeLaJournee(maintenant);
  return [...familles].sort((a, b) => Number(!a.moments.includes(m)) - Number(!b.moments.includes(m)));
}

/** Normalisation exposée pour les motifs de `FAMILLES_PLATS`. */
export const normaliserPourFamille = normaliser;
