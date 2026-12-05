-- Lot C1 (décision du 05/12/2026) : un prix se reconfirme après 7 jours.
--
-- `menu_items.prix_confirme_le` : date de la dernière confirmation du prix d'un plat (null = jamais confirmé, affiché
-- « à confirmer »). `parametres_application.prix_fraicheur_jours` (7 par défaut) : au-delà, le prix est « à confirmer ».
-- Distinct de la fraîcheur de DISPONIBILITÉ (`disponibilite_confirmee_le`, 6 h), qui ne change pas.
--
-- Qui confirme : l'établissement ou l'équipe Speedfood, jamais une commande (décision 5 du 05/12 : une commande payée ne
-- reconfirme pas un prix « à confirmer »). Aucune route de commande ou de paiement n'écrit cette colonne.
--
-- Horodatage posé par la base, comme pour la disponibilité :
--  - prix ou prix promotionnel modifié : le nouveau prix est confirmé maintenant ;
--  - un compte connecté (restaurateur, équipe) qui écrit la colonne : confirmé maintenant, quelle que soit la date envoyée
--    (personne ne peut antidater ni postdater une confirmation par l'API directe) ;
--  - le serveur (clé de service, auth.uid() nul : console, données de démonstration) peut fournir la date.

alter table public.menu_items add column prix_confirme_le timestamptz;

-- Plats existants : leur dernière modification est la meilleure date connue (le prix n'a pas changé depuis). C'est une borne
-- généreuse (une modification de la disponibilité compte aussi) ; un plat non touché depuis plus de 7 jours sera de toute façon
-- « à confirmer ». `trg_menu_items_touch` est suspendu : le rattrapage ne doit pas remettre `mis_a_jour_le` à maintenant.
alter table public.menu_items disable trigger trg_menu_items_touch;
update public.menu_items set prix_confirme_le = mis_a_jour_le where prix_confirme_le is null;
alter table public.menu_items enable trigger trg_menu_items_touch;

alter table public.parametres_application add column prix_fraicheur_jours integer not null default 7
  check (prix_fraicheur_jours between 1 and 90);

create or replace function public.fn_horodater_prix_plat()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null or new.prix_confirme_le is null then
      new.prix_confirme_le := now();
    end if;
  elsif new.prix is distinct from old.prix or new.prix_promo is distinct from old.prix_promo then
    new.prix_confirme_le := now();
  elsif new.prix_confirme_le is distinct from old.prix_confirme_le then
    if auth.uid() is not null then
      new.prix_confirme_le := now();
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.fn_horodater_prix_plat() from public, anon, authenticated;

create trigger trg_horodater_prix_plat
  before insert or update of prix, prix_promo, prix_confirme_le on public.menu_items
  for each row execute function public.fn_horodater_prix_plat();
