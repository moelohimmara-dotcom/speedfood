/**
 * Ce que la page « Votre commande » affiche. Après un envoi réussi, le panier est vidé avant que la page de suivi soit chargée :
 * l'envoi passe donc avant l'état du panier, pour ne jamais annoncer « panier vide » à une personne qui vient de commander.
 */
export function ecranCommande(etat: { pret: boolean; panierVide: boolean; envoyee: boolean }): "chargement" | "envoyee" | "vide" | "formulaire" {
  if (etat.envoyee) return "envoyee";
  if (!etat.pret) return "chargement";
  return etat.panierVide ? "vide" : "formulaire";
}
