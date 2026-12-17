/**
 * SF-PIVOT-003 : Speedfood ne prend plus de commande en ligne, on réserve une table et on choisit ses plats à l'avance.
 * Ce réglage masque le panier, « Commander » et la livraison dans l'application ; rien n'est supprimé (le suivi des commandes déjà passées reste ouvert) et le serveur refuse de toute façon
 * toute nouvelle commande (interrupteur `commande_en_ligne`). Le remettre à `true` rend l'ancien parcours.
 */
export const COMMANDE_EN_LIGNE_DANS_APPLI = false;
