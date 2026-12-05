-- Lot C1 (décision du 05/12/2026) : la commission Speedfood est de 10 % du sous-total (montant du repas, hors livraison).
-- Une seule source fait foi : `parametres_paiement.commission_speedfood_permille` (100 pour mille). La constante du code
-- (`COMMISSION_SPEEDFOOD_PERMILLE_DEFAUT`, packages/shared/src/paiement/commission.ts) n'est plus qu'un repli si la ligne
-- est illisible.
--
-- On ne remplace que la valeur d'origine (0) : un taux déjà réglé dans la console (/system/parametres/paiement) est respecté.
-- Le frais fixe par commande (`frais_speedfood_commande_gnf`) n'est pas touché ici.
alter table public.parametres_paiement alter column commission_speedfood_permille set default 100;

update public.parametres_paiement
set commission_speedfood_permille = 100, mis_a_jour_le = now()
where commission_speedfood_permille = 0;
