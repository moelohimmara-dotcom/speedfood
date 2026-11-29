import type { OrientationAccueil } from './parcours-accueil';
/**
 * Orientation choisie à l'accueil, en attente : le parcours d'accueil (monté par le layout) la dépose, l'écran catalogue la prend (au montage, ou aussitôt
 * s'il est déjà monté) pour ouvrir le bon écran de compte. Même principe que `lien-en-attente`. Une orientation prise est consommée : jamais rejouée.
 */
type Ecouteur = (o: OrientationAccueil) => void;
let enAttente: OrientationAccueil | null = null;
const ecouteurs = new Set<Ecouteur>();

export function deposerOrientation(o: OrientationAccueil): void {
  enAttente = o;
  for (const e of [...ecouteurs]) e(o);
}
export function prendreOrientation(): OrientationAccueil | null {
  const o = enAttente; enAttente = null; return o;
}
/**
 * « Je suis restaurateur ou livreur » (dernier écran de la visite, 29/11/2026) : ouvrir « Mon compte » en visiteur, sélecteur d'espace en haut, SANS choix fait d'avance
 * (la personne choisit elle-même Client, Restaurateur ou Livreur). Aucune orientation n'est déposée.
 */
const ecouteursCompte = new Set<() => void>();
export function demanderCompteVisiteur(): void { for (const e of [...ecouteursCompte]) e(); }
export function abonnerCompteVisiteur(e: () => void): () => void { ecouteursCompte.add(e); return () => { ecouteursCompte.delete(e); }; }

/** Fin de la visite (passée ou terminée) : « Mon compte » se remet en haut, sélecteur d'espace visible, pour la prochaine entrée. */
const ecouteursFin = new Set<() => void>();
export function signalerFinVisite(): void { for (const e of [...ecouteursFin]) e(); }
export function abonnerFinVisite(e: () => void): () => void { ecouteursFin.add(e); return () => { ecouteursFin.delete(e); }; }

export function abonnerOrientation(e: Ecouteur): () => void {
  ecouteurs.add(e);
  return () => { ecouteurs.delete(e); };
}
