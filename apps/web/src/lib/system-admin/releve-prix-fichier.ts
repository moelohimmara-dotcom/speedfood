// Pur, sans dépendance : testable seul (npm run test:unit).
// Fichier tableau du relevé de prix : modèle à télécharger, relecture au retour. Les plats se retrouvent par identifiant, jamais par nom.

export const ENTETES_MODELE = ["restaurant_id", "restaurant", "quartier", "plat_id", "plat", "prix_actuel", "prix_releve"];
export const LIGNES_FICHIER_MAX = 5000;
export const TAILLE_FICHIER_MAX = 1_500_000;
/** Un écart au-dessus de ce seuil est signalé (jamais bloquant : il faut le confirmer). */
export const ECART_SIGNALE_POURCENT = 50;

export interface LigneFichier { ligne: number; restaurantId: string; platId: string; brut: string }

function separer(ligne: string, separateur: string): string[] {
  const sortie: string[] = [];
  let courant = "";
  let guillemet = false;
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i];
    if (c === '"' && guillemet && ligne[i + 1] === '"') { courant += '"'; i++; continue; }
    if (c === '"') { guillemet = !guillemet; continue; }
    if (c === separateur && !guillemet) { sortie.push(courant.trim()); courant = ""; } else courant += c;
  }
  sortie.push(courant.trim());
  return sortie;
}

/** Excel en français enregistre avec « ; », d'autres outils avec « , » : on suit l'en-tête. */
export function lireFichierReleve(contenu: unknown): { erreur: string } | { lignes: LigneFichier[]; doublons: number[] } {
  if (typeof contenu !== "string" || contenu.trim() === "") return { erreur: "Fichier vide ou illisible : fournissez le tableau enregistré en CSV (UTF-8)." };
  const texte = contenu.replace(/^﻿/, "").split(/\r?\n/);
  const entete = texte.shift() ?? "";
  const separateur = entete.split(";").length >= entete.split(",").length ? ";" : ",";
  const colonnes = separer(entete, separateur).map((c) => c.toLowerCase());
  const [iResto, iPlat, iPrix] = ["restaurant_id", "plat_id", "prix_releve"].map((c) => colonnes.indexOf(c));
  if (iResto < 0 || iPlat < 0 || iPrix < 0) return { erreur: "Colonnes introuvables : le fichier doit garder les colonnes restaurant_id, plat_id et prix_releve du tableau téléchargé." };
  if (texte.length > LIGNES_FICHIER_MAX) return { erreur: `Fichier trop long : ${LIGNES_FICHIER_MAX} lignes au plus.` };
  const lignes: LigneFichier[] = [];
  const doublons: number[] = [];
  const vus = new Set<string>();
  texte.forEach((t, i) => {
    if (!t.trim()) return;
    const c = separer(t, separateur);
    const brut = (c[iPrix] ?? "").trim();
    if (!brut) return;
    const platId = (c[iPlat] ?? "").trim().toLowerCase();
    if (vus.has(platId)) { doublons.push(i + 2); return; }
    vus.add(platId);
    lignes.push({ ligne: i + 2, restaurantId: (c[iResto] ?? "").trim().toLowerCase(), platId, brut });
  });
  return { lignes, doublons };
}

/** Écart en % entre l'ancien et le nouveau prix, arrondi ; `null` si l'ancien prix est nul. */
export function ecartPourcent(ancien: number, nouveau: number): number | null {
  return ancien > 0 ? Math.round(((nouveau - ancien) / ancien) * 100) : null;
}
export const ecartSignale = (ancien: number, nouveau: number): boolean => {
  // Sur l'écart exact, pas sur le pourcentage arrondi : 50,1 % doit être signalé.
  return ancien <= 0 || Math.abs(nouveau - ancien) * 100 > ancien * ECART_SIGNALE_POURCENT;
};
