// Pur, sans dépendance : testable seul (npm run test:unit).
// « Vos dernières recherches » : gardées sur l'appareil seulement (localStorage), jamais envoyées au serveur.

export const CLE_RECHERCHES = "speedfood.recherches.v1";
export const RECHERCHES_MAX = 6;
const LONGUEUR_MAX = 100;

/** Lit la valeur stockée ; tout ce qui n'est pas une liste de textes est ignoré. */
export function lireRecherches(brut: string | null): string[] {
  try {
    const v: unknown = JSON.parse(brut ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "").slice(0, RECHERCHES_MAX) : [];
  } catch {
    return [];
  }
}

/** La recherche la plus récente en tête, sans doublon (casse ignorée), au plus `RECHERCHES_MAX`. */
export function ajouterRecherche(liste: readonly string[], terme: string): string[] {
  const t = terme.trim().slice(0, LONGUEUR_MAX);
  if (!t) return [...liste];
  return [t, ...liste.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, RECHERCHES_MAX);
}
