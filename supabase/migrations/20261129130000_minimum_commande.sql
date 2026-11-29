-- Minimum de commande par restaurant (29/11/2026, demande de Malika : « en dessous d'un certain seuil, il faut des conditions »).
-- 0 = aucun minimum (valeur par défaut : rien ne change pour les restaurants existants).
-- Le site refuse l'envoi d'une commande dont le sous-total (après remise) est sous ce minimum ; l'appli et le site l'affichent avant.
-- Retour arrière : `alter table public.restaurants drop column if exists minimum_commande_gnf;`
alter table public.restaurants
  add column if not exists minimum_commande_gnf integer not null default 0
  check (minimum_commande_gnf >= 0 and minimum_commande_gnf <= 2000000);

comment on column public.restaurants.minimum_commande_gnf is
  'Montant minimum (GNF, hors livraison, après remise) pour envoyer une commande dans ce restaurant ; 0 = aucun minimum.';

-- Lecture publique colonne par colonne (voir 20261118120100) : le minimum s'affiche sur la fiche et dans le panier.
grant select (minimum_commande_gnf) on public.restaurants to anon, authenticated;
