/**
 * Thème d'affichage du site (direction Mangue, lot 2 du prompt maître).
 * Quatre modes : clair, sombre (base Braise), système (suit le réglage de l'appareil) et personnalisé
 * (clair avec un accent choisi dans une palette fermée déjà vérifiée en contraste). Le choix appliqué est
 * gardé sur l'appareil ; l'aperçu ne l'écrit jamais. Aucun changement de thème ne remonte les composants :
 * seuls les attributs `data-theme` et `data-accent` de la racine changent.
 */
export type ModeTheme = "clair" | "sombre" | "systeme" | "personnalise";

export const MODES_THEME: ReadonlyArray<{ id: ModeTheme; libelle: string }> = [
  { id: "clair", libelle: "Clair" },
  { id: "sombre", libelle: "Sombre" },
  { id: "systeme", libelle: "Système" },
  { id: "personnalise", libelle: "Personnalisé" },
];

/** Accents personnalisés : la même palette fermée que les restaurants (contrastes déjà vérifiés), plus la mangue de marque. */
export const ACCENTS_THEME: ReadonlyArray<{ id: string; libelle: string }> = [
  { id: "", libelle: "Mangue de marque" },
  { id: "brique", libelle: "Brique" },
  { id: "ocean", libelle: "Océan" },
  { id: "foret", libelle: "Forêt" },
  { id: "prune", libelle: "Prune" },
];

export const CLE_THEME = "speedfood-theme";
export const CLE_ACCENT = "speedfood-theme-accent";

export interface ChoixTheme { mode: ModeTheme; accent: string }

export const CHOIX_DEFAUT: ChoixTheme = { mode: "systeme", accent: "" };

export function modeValide(v: unknown): ModeTheme {
  return v === "clair" || v === "sombre" || v === "systeme" || v === "personnalise" ? v : "systeme";
}

export function accentValide(v: unknown): string {
  return typeof v === "string" && ACCENTS_THEME.some((a) => a.id === v) ? v : "";
}

/** Thème réellement affiché : le mode système se résout d'après l'appareil, les autres se lisent tels quels. */
export function themeEffectif(choix: ChoixTheme, systemeSombre: boolean): "clair" | "sombre" {
  if (choix.mode === "sombre") return "sombre";
  if (choix.mode === "systeme") return systemeSombre ? "sombre" : "clair";
  return "clair";
}

export function lireChoixTheme(stockage: { getItem(cle: string): string | null }): ChoixTheme {
  try {
    return { mode: modeValide(stockage.getItem(CLE_THEME)), accent: accentValide(stockage.getItem(CLE_ACCENT)) };
  } catch {
    return CHOIX_DEFAUT;
  }
}
