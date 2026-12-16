/**
 * Plats choisis depuis le menu de la fiche, avant le formulaire « Réserver une table ». Le choix voyage dans l'adresse (`?plats=id.quantite,…`) : il survit à la
 * connexion et ne porte aucun prix. Le formulaire relit l'adresse et ne garde que les plats réellement précommandables ; la base revérifie ensuite tout.
 */
import type { PlatDemande } from "../contracts/precommande";
import type { PlatCarte } from "./precommande-carte";

/** Au-delà, l'adresse dépasserait les 500 caractères acceptés au retour de la connexion. Le formulaire permet d'en ajouter d'autres. */
export const CHOIX_MENU_LIGNES_MAX = 10;
/** Plus grande quantité proposée par le formulaire. */
export const CHOIX_MENU_QUANTITE_MAX = 10;

/** Portions choisies par identifiant de plat. */
export type ChoixMenu = Readonly<Record<string, number>>;

export function ajusterChoix(choix: ChoixMenu, platId: string, ecart: number): Record<string, number> {
  const suivant = { ...choix };
  if (!(platId in suivant) && Object.keys(suivant).length >= CHOIX_MENU_LIGNES_MAX) return suivant;
  const quantite = Math.min((suivant[platId] ?? 0) + ecart, CHOIX_MENU_QUANTITE_MAX);
  if (quantite > 0) suivant[platId] = quantite;
  else delete suivant[platId];
  return suivant;
}

export function nombrePortions(choix: ChoixMenu): number {
  return Object.values(choix).reduce((s, n) => s + n, 0);
}

export function lienReserver(restaurantId: string, choix: ChoixMenu): string {
  const plats = Object.entries(choix).map(([id, n]) => `${id}.${n}`).join(",");
  return `/restaurants/${restaurantId}/reserver${plats ? `?plats=${plats}` : ""}`;
}

export function lireChoixMenu(brut: string | string[] | undefined, carte: readonly PlatCarte[]): PlatDemande[] {
  if (typeof brut !== "string") return [];
  const lignes: PlatDemande[] = [];
  for (const morceau of brut.split(",")) {
    const trouve = /^([0-9a-f-]{36})\.([1-9]\d{0,3})$/i.exec(morceau);
    if (!trouve || lignes.length >= CHOIX_MENU_LIGNES_MAX) continue;
    const id = trouve[1].toLowerCase();
    if (lignes.some((l) => l.menuItemId === id) || !carte.some((p) => p.id === id)) continue;
    lignes.push({ menuItemId: id, quantite: Math.min(Number(trouve[2]), CHOIX_MENU_QUANTITE_MAX), optionIds: [] });
  }
  return lignes;
}
