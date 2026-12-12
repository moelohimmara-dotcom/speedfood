/** Jeton porté par le fragment d'un lien de suivi (`/suivi#…`), ou null si le fragment est autre chose. */
export function jetonDuFragment(fragment: string): string | null {
  const valeur = fragment.replace(/^#/, "");
  return /^[A-Za-z0-9_-]{40}$/.test(valeur) ? valeur : null;
}
