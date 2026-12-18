import { PALETTES, dessiner, type NomIllustration, type PaletteIllustration } from "@speedfood/shared/illustrations/catalogue";

/** Les couleurs sont des variables CSS (app/dessins.css) : le thème sombre du site s'applique sans second dessin. */
const VARIABLES = Object.fromEntries(Object.keys(PALETTES.clair).map((role) => [role, `var(--ds-${role})`])) as PaletteIllustration;

/**
 * Illustration de la bibliothèque partagée, décorative (le titre et le texte voisins disent l'information).
 * Le balisage vient uniquement du registre figé dans le dépôt : aucune donnée saisie n'y entre.
 */
export function Dessin({ nom, taille = "normale" }: { nom: NomIllustration; taille?: "normale" | "petite" | "vignette" }) {
  const classe = taille === "vignette" ? "ds-dessin ds-dessin-vignette" : taille === "petite" ? "ds-dessin ds-dessin-petit" : "ds-dessin";
  return <span className={classe} aria-hidden="true" dangerouslySetInnerHTML={{ __html: dessiner(nom, VARIABLES) }} />;
}
