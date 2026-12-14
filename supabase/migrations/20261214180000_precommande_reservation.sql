-- Précommande à la réservation (SF-PIVOT-003, lot 2). Les plats choisis sont enregistrés AVEC la demande, par une seule fonction : tout ou rien.
-- Noms et prix sont relus en base puis figés ; rien de ce qu'envoie le navigateur n'est repris, sauf le plat, la quantité et les suppléments choisis.
-- La table ne contient aucune donnée personnelle. Lecture et écriture par le serveur seulement (clé de service). Aucune donnée existante n'est modifiée.

create table public.reservation_plats (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations_table(id) on delete cascade,
  -- Le plat peut disparaître de la carte : la ligne garde son nom et son prix.
  menu_item_id uuid references public.menu_items(id) on delete set null,
  nom text not null,
  -- Prix d'UNE portion, suppléments compris, tel qu'au moment de la demande (GNF entier).
  prix_unitaire_gnf integer not null check (prix_unitaire_gnf >= 0),
  quantite integer not null check (quantite between 1 and 20),
  -- [{ "id", "nom", "prix" }]
  options jsonb not null default '[]'::jsonb,
  position integer not null
);
comment on table public.reservation_plats is 'Plats précommandés d''une réservation, figés à la demande. Écriture et lecture par le serveur seulement.';
create index idx_reservation_plats_reservation on public.reservation_plats (reservation_id, position);
create index idx_reservation_plats_menu_item on public.reservation_plats (menu_item_id);

revoke all on public.reservation_plats from anon, authenticated;
alter table public.reservation_plats enable row level security;
-- Aucune policy : seul le rôle de service (qui contourne la RLS) lit et écrit.

-- Une ligne ne se modifie pas. Seul cas permis : le plat retiré de la carte (lien remis à vide par la base).
create or replace function public.fn_garder_reservation_plat()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.menu_item_id is not null and new.menu_item_id is distinct from old.menu_item_id
     or (to_jsonb(new) - 'menu_item_id') is distinct from (to_jsonb(old) - 'menu_item_id') then
    raise exception 'Une précommande ne se modifie pas.';
  end if;
  return new;
end;
$$;
revoke all on function public.fn_garder_reservation_plat() from public, anon, authenticated;
create trigger trg_reservation_plats_garder before update on public.reservation_plats for each row execute function public.fn_garder_reservation_plat();

-- Réservation avec plats. Mêmes codes de refus que `fn_creer_reservation_atomique`, plus PLAT_INDISPONIBLE (plat absent, d'un autre restaurant, retiré,
-- épuisé, au prix non reconfirmé, supplément qui ne convient pas, quantité ou nombre de lignes hors bornes).
-- `p_plats` : [{ "menuItemId", "quantite", "optionIds": [] }], 1 à 20 lignes.
create or replace function public.fn_creer_reservation_avec_plats(
  p_client_user_id uuid,
  p_restaurant_id uuid,
  p_nom text,
  p_telephone text,
  p_nb_personnes integer,
  p_creneau timestamptz,
  p_note text,
  p_plats jsonb,
  p_offre_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c_refus constant jsonb := jsonb_build_object('etat', 'refus', 'code', 'PLAT_INDISPONIBLE');
  v_fraicheur integer;
  v_demande jsonb;
  v_enregistre jsonb;
  v_existante uuid;
  v_ligne record;
  v_plat record;
  v_options uuid[];
  v_choisies jsonb;
  v_supplement integer;
  v_lignes jsonb := '[]'::jsonb;
  v_resultat jsonb;
begin
  if p_client_user_id is null or p_restaurant_id is null or p_creneau is null or p_nb_personnes is null then
    raise exception 'Demande de réservation incomplète.' using errcode = '22023';
  end if;
  if p_plats is null or jsonb_typeof(p_plats) <> 'array' or jsonb_array_length(p_plats) not between 1 and 20 then
    return c_refus;
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_plats) as e(l)
    where jsonb_typeof(l) <> 'object'
       or coalesce(l->>'menuItemId', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or coalesce(l->>'quantite', '') !~ '^([1-9]|1[0-9]|20)$'
       or jsonb_typeof(coalesce(l->'optionIds', '[]'::jsonb)) <> 'array'
       or jsonb_array_length(coalesce(l->'optionIds', '[]'::jsonb)) > 10
  ) then
    return c_refus;
  end if;

  -- Mêmes verrous, même ordre que la création sans plats.
  perform pg_advisory_xact_lock(hashtextextended('speedfood:reservation:compte:' || p_client_user_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('speedfood:reservation:restaurant:' || p_restaurant_id::text, 0));

  -- Rejeu : AVANT de relire la carte (elle a pu changer). Mêmes plats : la demande existante. Plats différents : doublon.
  select r.id into v_existante
  from public.reservations_table r
  where r.client_user_id = p_client_user_id
    and r.restaurant_id = p_restaurant_id
    and r.creneau = p_creneau
    and r.nb_personnes = p_nb_personnes
    and r.offre_id is not distinct from p_offre_id
    and r.statut in ('demandee', 'confirmee')
    and r.creneau > now()
  order by r.cree_le, r.id
  limit 1;
  if found then
    select coalesce(jsonb_agg(x.cle order by x.cle), '[]'::jsonb) into v_demande
    from (
      select lower(l->>'menuItemId') || ':' || (l->>'quantite') || ':' || coalesce((select string_agg(lower(o), ',' order by lower(o)) from jsonb_array_elements_text(coalesce(l->'optionIds', '[]'::jsonb)) o), '') as cle
      from jsonb_array_elements(p_plats) as e(l)
    ) x;
    select coalesce(jsonb_agg(x.cle order by x.cle), '[]'::jsonb) into v_enregistre
    from (
      select coalesce(rp.menu_item_id::text, '') || ':' || rp.quantite::text || ':' || coalesce((select string_agg(o->>'id', ',' order by o->>'id') from jsonb_array_elements(rp.options) o), '') as cle
      from public.reservation_plats rp
      where rp.reservation_id = v_existante
    ) x;
    if v_demande = v_enregistre then
      return jsonb_build_object('etat', 'rejeu', 'reservation', public.fn_reservation_pour_client(v_existante));
    end if;
    return jsonb_build_object('etat', 'refus', 'code', 'DOUBLON');
  end if;

  select prix_fraicheur_jours into v_fraicheur from public.parametres_application limit 1;

  for v_ligne in
    select (l->>'menuItemId')::uuid as plat_id, (l->>'quantite')::integer as quantite, coalesce(l->'optionIds', '[]'::jsonb) as option_ids, rang
    from jsonb_array_elements(p_plats) with ordinality as e(l, rang)
    order by rang
  loop
    select m.id, m.nom, coalesce(m.prix_promo, m.prix) as prix into v_plat
    from public.menu_items m
    where m.id = v_ligne.plat_id
      and m.restaurant_id = p_restaurant_id
      and m.archive_le is null
      and m.disponible
      and m.prix_confirme_le is not null
      and m.prix_confirme_le >= now() - make_interval(days => coalesce(v_fraicheur, 7));
    if not found then
      return c_refus;
    end if;

    begin
      select coalesce(array_agg(o::uuid), '{}'::uuid[]) into v_options from jsonb_array_elements_text(v_ligne.option_ids) o;
    exception when invalid_text_representation then
      return c_refus;
    end;
    select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom, 'prix', o.prix) order by o.nom, o.id), '[]'::jsonb), coalesce(sum(o.prix), 0)::integer
      into v_choisies, v_supplement
    from public.menu_item_options o
    where o.id = any (v_options) and o.menu_item_id = v_plat.id and o.disponible;
    -- Un supplément inconnu, d'un autre plat, épuisé ou demandé deux fois : le compte n'y est pas.
    if jsonb_array_length(v_choisies) <> cardinality(v_options) then
      return c_refus;
    end if;

    v_lignes := v_lignes || jsonb_build_object('plat', v_plat.id, 'nom', v_plat.nom, 'prix', v_plat.prix + v_supplement, 'quantite', v_ligne.quantite, 'options', v_choisies, 'position', v_ligne.rang);
  end loop;

  v_resultat := public.fn_creer_reservation_atomique(p_client_user_id, p_restaurant_id, p_nom, p_telephone, p_nb_personnes, p_creneau, p_note, p_offre_id);
  if v_resultat->>'etat' <> 'creee' then
    return v_resultat;
  end if;

  insert into public.reservation_plats (reservation_id, menu_item_id, nom, prix_unitaire_gnf, quantite, options, position)
  select (v_resultat->'reservation'->>'id')::uuid, (l->>'plat')::uuid, l->>'nom', (l->>'prix')::integer, (l->>'quantite')::integer, l->'options', (l->>'position')::integer
  from jsonb_array_elements(v_lignes) as e(l);

  return v_resultat;
end;
$$;

revoke all on function public.fn_creer_reservation_avec_plats(uuid, uuid, text, text, integer, timestamptz, text, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.fn_creer_reservation_avec_plats(uuid, uuid, text, text, integer, timestamptz, text, jsonb, uuid) to service_role;
comment on function public.fn_creer_reservation_avec_plats(uuid, uuid, text, text, integer, timestamptz, text, jsonb, uuid) is
  'Crée une réservation de table et ses plats précommandés en une transaction. Prix et noms relus en base. Réservée au rôle de service.';
