/** Saisie de date au clavier numérique : « 0312202 » devient « 03/12/202 », dix caractères au plus (JJ/MM/AAAA). */
export function formaterDate(saisie: string): string {
  const c = saisie.replace(/\D/g, '').slice(0, 8);
  return [c.slice(0, 2), c.slice(2, 4), c.slice(4)].filter(Boolean).join('/');
}
