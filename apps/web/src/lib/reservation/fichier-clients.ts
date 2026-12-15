import type { ClientFichier } from "../contracts/fichier-clients";

/** Aides d'affichage du fichier clients (SF-PIVOT-003, lot 5). Rien ici ne décide de qui voit quoi : le serveur cloisonne par restaurant. */

const simplifier = (texte: string) => texte.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const chiffres = (texte: string) => texte.replace(/\D/g, "");

/** Recherche par nom (accents et casse ignorés) ou par numéro (indicatif, espaces et signes ignorés). */
export function filtrerClients(clients: readonly ClientFichier[], recherche: string): ClientFichier[] {
  const texte = simplifier(recherche);
  if (texte === "") return [...clients];
  const nombre = chiffres(recherche);
  return clients.filter((c) => simplifier(c.nom).includes(texte) || (nombre.length >= 3 && chiffres(c.telephone).includes(nombre)));
}

export function libelleCompte(n: number, mot: string): string {
  return `${n} ${mot}${n > 1 ? "s" : ""}`;
}

/** Lien d'appel : seulement pour un vrai numéro (jamais le numéro neutre des coordonnées effacées). */
export function ouvrirTelephone(telephone: string): string | null {
  return /^\+224[67][0-9]{8}$/.test(telephone) && telephone !== "+224600000000" ? `tel:${telephone}` : null;
}
