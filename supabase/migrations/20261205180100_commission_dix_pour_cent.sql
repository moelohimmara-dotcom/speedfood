-- Lot C1 (décisions du 05/12/2026) : la commission Speedfood est de 10 % du sous-total (montant du repas, hors livraison),
-- et rien d'autre : le frais fixe par commande (`frais_speedfood_commande_gnf`, 1 500 GNF depuis 20261021140000) est retiré.
--
-- Une seule source fait foi : `parametres_paiement` (100 pour mille, frais fixe 0), réglable ensuite dans la console
-- (/system/parametres/paiement) sans déploiement. La constante du code (`COMMISSION_SPEEDFOOD_PERMILLE_DEFAUT`,
-- packages/shared/src/paiement/commission.ts) n'est que le repli si la ligne est illisible.
-- La réduction du palier « excellent » (`commission_reduction_excellent_permille`) n'est pas touchée.
--
-- La décision s'applique quelle que soit la valeur réglée avant : l'ancienne valeur est écrite dans le journal de la migration.
alter table public.parametres_paiement alter column commission_speedfood_permille set default 100;
alter table public.parametres_paiement alter column frais_speedfood_commande_gnf set default 0;

do $$
declare
  r record;
begin
  select commission_speedfood_permille, frais_speedfood_commande_gnf into r from public.parametres_paiement where id;
  if found then
    raise notice 'Commission avant le lot C1 : % pour mille + % GNF par commande ; après : 100 pour mille + 0 GNF',
      r.commission_speedfood_permille, r.frais_speedfood_commande_gnf;
  end if;
end;
$$;

update public.parametres_paiement
set commission_speedfood_permille = 100, frais_speedfood_commande_gnf = 0, mis_a_jour_le = now()
where id;
