-- Lot C1 (décisions du 05/12/2026) : frais de livraison par zone, comme dans les maquettes de l'espace établissement.
--   Zone 1 : jusqu'à 2 km, 10 000 GNF
--   Zone 2 : de 2 à 4 km, 15 000 GNF
--   Zone 3 : de 4 à 7 km, 20 000 GNF
--   Zone 4 : de 7 à 10 km, 25 000 GNF (ajout du 05/12/2026, décision de Morgano : les adresses de 7 à 10 km, livrées
--            aujourd'hui avec le calcul à la distance et son rayon de 10 km, restent livrées ; prix réglable dans la console)
-- Au-delà de la dernière zone : pas de livraison. La gratuité à partir d'un montant (`gratuit_des_gnf`) reste valable ;
-- le minimum et l'arrondi ne s'appliquent pas à un prix de zone, déjà rond.
--
-- `tarif_mode` choisit le calcul : 'zones' (décision du 05/12) ou 'distance' (base + prix au km, l'ancien calcul, gardé
-- pour revenir en arrière sans déploiement). Rien ne change pour les clients tant que l'interrupteur `frais_actifs` est
-- éteint : les frais restent alors « à convenir ». S'il est allumé, les frais affichés suivent les zones dès l'application.
alter table public.parametres_livraison
  add column tarif_mode text not null default 'zones' check (tarif_mode in ('distance', 'zones')),
  add column zone1_jusqu_km numeric(5,1) not null default 2 check (zone1_jusqu_km > 0),
  add column zone1_gnf integer not null default 10000 check (zone1_gnf between 0 and 1000000),
  add column zone2_jusqu_km numeric(5,1) not null default 4,
  add column zone2_gnf integer not null default 15000 check (zone2_gnf between 0 and 1000000),
  add column zone3_jusqu_km numeric(5,1) not null default 7 check (zone3_jusqu_km <= 200),
  add column zone3_gnf integer not null default 20000 check (zone3_gnf between 0 and 1000000),
  add column zone4_jusqu_km numeric(5,1) not null default 10 check (zone4_jusqu_km <= 200),
  add column zone4_gnf integer not null default 25000 check (zone4_gnf between 0 and 1000000),
  add constraint parametres_livraison_zones_croissantes
    check (zone1_jusqu_km < zone2_jusqu_km and zone2_jusqu_km < zone3_jusqu_km and zone3_jusqu_km < zone4_jusqu_km);
