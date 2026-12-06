/**
 * Formats de plats (lot C4b, décision de Morgano du 05/12/2026) : deux plats de même nom ne se comparent que s'ils ont le même format.
 * Le format est DÉCLARÉ par l'établissement. `proposerFormat` lit le nom pour pré-remplir le choix, sans jamais l'imposer : mieux vaut
 * ne rien proposer que se tromper. Fonctions pures.
 */

export type FormatPlat = "portion" | "demi" | "entier" | "familial" | "piece" | "poids" | "volume";

export const FORMATS_PLATS: readonly { valeur: FormatPlat; libelle: string; aide: string; quantite?: "g" | "cl" }[] = [
  { valeur: "portion", libelle: "Portion", aide: "une assiette pour une personne" },
  { valeur: "demi", libelle: "Demi", aide: "un demi-poulet, un demi-poisson…" },
  { valeur: "entier", libelle: "Entier", aide: "un poulet ou un poisson entier" },
  { valeur: "familial", libelle: "Familial", aide: "un plat à partager, pour plusieurs personnes" },
  { valeur: "piece", libelle: "Pièce", aide: "un sandwich, un chawarma, une brochette…" },
  { valeur: "poids", libelle: "Au poids", aide: "une quantité en grammes (dibi 500 g…)", quantite: "g" },
  { valeur: "volume", libelle: "En volume", aide: "une boisson en centilitres (bissap 50 cl…)", quantite: "cl" },
];

const VALEURS = new Set<string>(FORMATS_PLATS.map((f) => f.valeur));
export const QUANTITE_FORMAT_MAX = 100_000;

export function estFormatPlat(v: unknown): v is FormatPlat {
  return typeof v === "string" && VALEURS.has(v);
}

export function formatAvecQuantite(f: FormatPlat): boolean {
  return f === "poids" || f === "volume";
}

/** Libellé court affiché au client : « demi », « 500 g », « 50 cl » ; `null` sans format déclaré (ou incohérent). */
export function libelleFormat(format: string | null | undefined, quantite: number | null | undefined): string | null {
  if (!estFormatPlat(format)) return null;
  if (format === "poids") return Number.isSafeInteger(quantite) && (quantite as number) > 0 ? `${(quantite as number).toLocaleString("fr-FR")} g` : null;
  if (format === "volume") return Number.isSafeInteger(quantite) && (quantite as number) > 0 ? `${(quantite as number).toLocaleString("fr-FR")} cl` : null;
  return { portion: "portion", demi: "demi", entier: "entier", familial: "familial", piece: "pièce" }[format];
}

/**
 * Clé de comparaison : deux offres ne se comparent que si leurs clés sont égales (« demi », « poids:500 »). `null` = format non
 * déclaré ou incohérent : l'offre n'entre dans aucun prix habituel.
 */
export function cleFormat(format: string | null | undefined, quantite: number | null | undefined): string | null {
  if (!estFormatPlat(format)) return null;
  if (formatAvecQuantite(format)) return Number.isSafeInteger(quantite) && (quantite as number) > 0 && (quantite as number) <= QUANTITE_FORMAT_MAX ? `${format}:${quantite}` : null;
  return quantite === null || quantite === undefined ? format : null;
}

export type ResultatFormat = { ok: true; format: FormatPlat | null; quantite: number | null } | { ok: false; erreur: string };

/** Valide les champs du formulaire (texte brut). Vide = pas de format. */
export function validerFormat(formatBrut: unknown, quantiteBrute: unknown): ResultatFormat {
  const f = typeof formatBrut === "string" ? formatBrut.trim() : "";
  if (f === "") return { ok: true, format: null, quantite: null };
  if (!estFormatPlat(f)) return { ok: false, erreur: "Format inconnu." };
  if (!formatAvecQuantite(f)) return { ok: true, format: f, quantite: null };
  const q = typeof quantiteBrute === "string" ? quantiteBrute.trim() : typeof quantiteBrute === "number" ? String(quantiteBrute) : "";
  const n = /^\d{1,6}$/.test(q) ? Number(q) : Number.NaN;
  if (!Number.isSafeInteger(n) || n <= 0 || n > QUANTITE_FORMAT_MAX) {
    return { ok: false, erreur: f === "poids" ? "Indiquez le poids en grammes (un nombre entier)." : "Indiquez le volume en centilitres (un nombre entier)." };
  }
  return { ok: true, format: f, quantite: n };
}

function normaliser(texte: string): string {
  return texte.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9/,.]+/g, " ").trim();
}

/**
 * Nom de comparaison d'un plat : minuscules, sans accents, sans les mots de format ni les quantités, ni les petits mots
 * (« Demi-poulet braisé » et « Poulet braisé » donnent « poulet braise »). Deux offres ne se comparent que si ce nom ET la clé de format
 * sont égaux : un « Sandwich au poulet » ne pèse jamais dans le prix habituel du poulet braisé.
 */
export function nomDeComparaison(nom: string): string {
  // « Pâté(s) » repéré AVANT le retrait des accents : sans eux, « pâtés » et « pâtes » s'écriraient pareil.
  const nomNettoye = ` ${normaliser(nom.toLowerCase().replace(/pâtés?(?![a-zà-ÿ])/g, "pate")).replace(/[/,.]/g, " ")} `
    .replace(/ \d+ ?(g|gr|grammes?|kg|cl|l|litres?) /g, " ")
    .replace(/ pour \d+ personnes? /g, " ")
    .replace(/ a partager /g, " ")
    .split(" ")
    .filter((m) => m && !MOTS_HORS_NOM.has(m) && !/^(x?\d+x?|x)$/.test(m))
    // Pluriel ramené au singulier (« Poulets braisés » = « Poulet braisé ») : un « s » final retiré aux mots de plus de 3 lettres.
    .map((m) => (m.length > 3 && m.endsWith("s") && !PLURIELS_GARDES.has(m) ? m.slice(0, -1) : m))
    .join(" ");
  // Noms génériques (plat du jour, menu, formule…) : d'un établissement à l'autre ce sont des plats différents, jamais comparés.
  return NOMS_GENERIQUES.has(nomNettoye) ? "" : nomNettoye;
}
/** Pluriels gardés : « pâtes » (le plat) ne se confond pas avec « pâté » (l'en-cas), les accents étant déjà retirés. */
const PLURIELS_GARDES = new Set(["pates"]);
const NOMS_GENERIQUES = new Set(["plat", "plat jour", "menu", "menu jour", "formule", "formule jour", "special", "specialite", "specialite maison", "plat maison", "suggestion", "suggestion chef"]);
const MOTS_HORS_NOM = new Set(["demi", "entier", "entiere", "familial", "familiale", "portion", "piece", "pieces", "le", "la", "les", "de", "du", "des", "d", "l", "au", "aux", "a", "et"]);

/** Propose un format d'après le nom (et la description) ; `null` si rien de sûr. Seulement une proposition à confirmer. */
export function proposerFormat(nom: string, description = ""): { format: FormatPlat; quantite: number | null } | null {
  const t = ` ${normaliser(`${nom} ${description}`)} `;
  const g = t.match(/ (\d{2,5}) ?(g|gr|grammes?) /);
  if (g) return { format: "poids", quantite: Number(g[1]) };
  const kg = t.match(/ (\d)(?:[.,](\d))? ?kg /);
  if (kg) return { format: "poids", quantite: Number(kg[1]) * 1000 + (kg[2] ? Number(kg[2]) * 100 : 0) };
  const cl = t.match(/ (\d{1,3}) ?cl /);
  if (cl) return { format: "volume", quantite: Number(cl[1]) };
  const litre = t.match(/ (\d)(?:[.,](\d{1,2}))? ?(l|litres?) /);
  if (litre) return { format: "volume", quantite: Number(litre[1]) * 100 + (litre[2] ? Number(litre[2].padEnd(2, "0")) : 0) };
  if (/ (demi|1\/2) /.test(t)) return { format: "demi", quantite: null };
  if (/ (familial|familiale|a partager|pour \d+ personnes) /.test(t)) return { format: "familial", quantite: null };
  if (/ (entier|entiere) /.test(t)) return { format: "entier", quantite: null };
  if (/ (portion|assiette) /.test(t)) return { format: "portion", quantite: null };
  if (/ (piece|unite|chawarma|shawarma|sandwich|brochette|burger|hamburger) /.test(t)) return { format: "piece", quantite: null };
  return null;
}
