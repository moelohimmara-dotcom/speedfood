-- 7 décembre 2026 : la capacité d'une réservation de table se compte sur la DURÉE du repas, plus sur le seul créneau exact. Appliquée en production le 7 décembre 2026, avec le feu vert de Malika.
-- Dépend de 20261127090000_reservations_table.sql et 20261127091000_reservation_creation_atomique.sql.
--
-- Pourquoi : jusqu'ici, 20 couverts à 19:00 et 20 couverts à 19:15 passaient ensemble pour une capacité de 20, alors que la première table occupe encore la salle à 19:15.
-- Une table occupe la salle pendant `reservation_duree_minutes` (90 minutes par défaut). Une demande est acceptée si, à AUCUN instant de sa durée, les couverts déjà
-- réservés plus les siens ne dépassent la capacité (pas la somme de toutes les réservations voisines : deux réservations qui ne se chevauchent pas ne se cumulent pas).
--
-- Ajouts :
--  1. restaurants.reservation_duree_minutes (30 à 240, défaut 90), lisible comme les autres réglages de réservation.
--  2. fn_couverts_occupes_max(restaurant, créneau, durée) : plus grand nombre de couverts occupés pendant la durée qui commence au créneau.
--  3. fn_creer_reservation_atomique : même contrat, même codes de refus ; la capacité utilise la fonction 2 ; le verrou consultatif est pris par RESTAURANT (et non plus par
--     restaurant + créneau), sinon deux demandes à 19:00 et 19:15 ne s'attendraient pas et dépasseraient la capacité ensemble.
--  4. fn_places_libres(restaurant, jour) : pour chaque créneau du jour (10:00 à 22:45, tous les 15 minutes), les couverts libres. Aucune donnée personnelle. Réservée au rôle de service (règle du dépôt : aucune fonction SECURITY DEFINER n''est exécutable par `anon`) : le SERVEUR du site la lit et ne montre que ce qu''il décide d''afficher ;
--     ne renvoie rien si le restaurant n'est pas publié, est suspendu, n'accepte pas les réservations ou n'a pas fixé de capacité.

alter table public.restaurants add column reservation_duree_minutes integer not null default 90
  check (reservation_duree_minutes between 30 and 240);
comment on column public.restaurants.reservation_duree_minutes is 'Durée pendant laquelle une table réservée occupe la salle (minutes). Sert au calcul de la capacité d''un créneau.';
-- Comme les deux autres réglages de réservation : lisible par tous (règle du dépôt : toute colonne de restaurants a un droit de lecture explicite, sauf deux motifs).
grant select (reservation_duree_minutes) on public.restaurants to anon, authenticated;

-- Couverts occupés au plus fort de la durée [p_creneau, p_creneau + p_duree). Instants à examiner : le début du créneau et le début de chaque réservation qui commence pendant la durée.
create or replace function public.fn_couverts_occupes_max(p_restaurant_id uuid, p_creneau timestamptz, p_duree_minutes integer)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  with duree as (select make_interval(mins => p_duree_minutes) as d),
  proches as (
    select r.creneau, r.nb_personnes
    from public.reservations_table r, duree
    where r.restaurant_id = p_restaurant_id
      and r.statut in ('demandee', 'confirmee')
      and r.creneau > p_creneau - duree.d
      and r.creneau < p_creneau + duree.d
  ),
  instants as (
    select p_creneau as t
    union
    select pr.creneau from proches pr where pr.creneau >= p_creneau
  )
  select coalesce(max(occupes), 0)::integer
  from (
    select (
      select coalesce(sum(pr.nb_personnes), 0)
      from proches pr, duree
      where pr.creneau <= i.t and i.t < pr.creneau + duree.d
    ) as occupes
    from instants i
  ) x;
$$;

revoke all on function public.fn_couverts_occupes_max(uuid, timestamptz, integer) from public, anon, authenticated;
grant execute on function public.fn_couverts_occupes_max(uuid, timestamptz, integer) to service_role;

-- Création atomique : identique à 20261127091000, sauf le verrou par restaurant et le calcul de la capacité.
create or replace function public.fn_creer_reservation_atomique(
  p_client_user_id uuid,
  p_restaurant_id uuid,
  p_nom text,
  p_telephone text,
  p_nb_personnes integer,
  p_creneau timestamptz,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c_premier constant integer := 10 * 60;      -- 10:00
  c_dernier constant integer := 22 * 60 + 45; -- 22:45
  c_plafond constant integer := 3;
  c_essais constant integer := 4;
  v_minutes integer;
  v_resto record;
  v_existante uuid;
  v_nb_actives integer;
  v_deja integer;
  v_id uuid;
  v_essai integer := 0;
  v_contrainte text;
begin
  if p_client_user_id is null or p_restaurant_id is null or p_creneau is null or p_nb_personnes is null then
    raise exception 'Demande de réservation incomplète.' using errcode = '22023';
  end if;

  v_minutes := extract(hour from (p_creneau at time zone 'UTC'))::integer * 60 + extract(minute from (p_creneau at time zone 'UTC'))::integer;
  if v_minutes < c_premier or v_minutes > c_dernier then
    return jsonb_build_object('etat', 'refus', 'code', 'HORS_PLAGE');
  end if;

  -- Verrous de transaction, toujours dans le même ordre : compte, puis restaurant (toute la salle : les durées se chevauchent d'un créneau à l'autre).
  perform pg_advisory_xact_lock(hashtextextended('speedfood:reservation:compte:' || p_client_user_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('speedfood:reservation:restaurant:' || p_restaurant_id::text, 0));

  select r.id into v_existante
  from public.reservations_table r
  where r.client_user_id = p_client_user_id
    and r.restaurant_id = p_restaurant_id
    and r.creneau = p_creneau
    and r.nb_personnes = p_nb_personnes
    and r.statut in ('demandee', 'confirmee')
    and r.creneau > now()
  order by r.cree_le, r.id
  limit 1;
  if found then
    return jsonb_build_object('etat', 'rejeu', 'reservation', public.fn_reservation_pour_client(v_existante));
  end if;

  if p_creneau < now() + interval '30 minutes' then
    return jsonb_build_object('etat', 'refus', 'code', 'FENETRE_PROCHE');
  end if;
  if p_creneau > now() + interval '60 days' then
    return jsonb_build_object('etat', 'refus', 'code', 'FENETRE_LOIN');
  end if;

  select s.publie, s.suspendu_le, s.accepte_reservation, s.reservation_capacite_couverts, s.reservation_duree_minutes
    into v_resto
  from public.restaurants s
  where s.id = p_restaurant_id;
  if not found then
    return jsonb_build_object('etat', 'refus', 'code', 'RESTAURANT_INTROUVABLE');
  end if;
  if v_resto.publie is not true or v_resto.suspendu_le is not null then
    return jsonb_build_object('etat', 'refus', 'code', 'RESTAURANT_INDISPONIBLE');
  end if;
  if v_resto.accepte_reservation is not true then
    return jsonb_build_object('etat', 'refus', 'code', 'RESERVATION_FERMEE');
  end if;

  select count(*)::integer into v_nb_actives
  from public.reservations_table r
  where r.client_user_id = p_client_user_id
    and r.statut in ('demandee', 'confirmee')
    and r.creneau > now();
  if v_nb_actives >= c_plafond then
    return jsonb_build_object('etat', 'refus', 'code', 'PLAFOND');
  end if;

  perform 1
  from public.reservations_table r
  where r.client_user_id = p_client_user_id
    and r.statut in ('demandee', 'confirmee')
    and r.creneau > now()
    and r.creneau = p_creneau;
  if found then
    return jsonb_build_object('etat', 'refus', 'code', 'DOUBLON');
  end if;

  if v_resto.reservation_capacite_couverts is not null then
    v_deja := public.fn_couverts_occupes_max(p_restaurant_id, p_creneau, v_resto.reservation_duree_minutes);
    if v_deja + p_nb_personnes > v_resto.reservation_capacite_couverts then
      return jsonb_build_object('etat', 'refus', 'code', 'CAPACITE');
    end if;
  end if;

  loop
    v_essai := v_essai + 1;
    begin
      insert into public.reservations_table (restaurant_id, client_user_id, nom_client, telephone, nb_personnes, creneau, note)
      values (p_restaurant_id, p_client_user_id, p_nom, p_telephone, p_nb_personnes, p_creneau, p_note)
      returning id into v_id;
      exit;
    exception when unique_violation then
      get stacked diagnostics v_contrainte = constraint_name;
      if v_contrainte is distinct from 'reservations_table_reference_key' then
        raise;
      end if;
      if v_essai >= c_essais then
        return jsonb_build_object('etat', 'refus', 'code', 'REFERENCE_INDISPONIBLE');
      end if;
    end;
  end loop;

  return jsonb_build_object('etat', 'creee', 'reservation', public.fn_reservation_pour_client(v_id));
end;
$$;

-- Les droits d'une fonction recréée sont conservés ; on les réaffirme par prudence.
revoke all on function public.fn_creer_reservation_atomique(uuid, uuid, text, text, integer, timestamptz, text) from public, anon, authenticated;
grant execute on function public.fn_creer_reservation_atomique(uuid, uuid, text, text, integer, timestamptz, text) to service_role;

-- Places libres d'un jour (jour UTC = jour de Conakry). Aucune donnée personnelle : seulement un créneau et un nombre de couverts.
create or replace function public.fn_places_libres(p_restaurant_id uuid, p_jour date)
returns table (creneau timestamptz, libres integer)
language sql
stable
security definer
set search_path = public
as $$
  select c.creneau,
         greatest(s.reservation_capacite_couverts - public.fn_couverts_occupes_max(s.id, c.creneau, s.reservation_duree_minutes), 0)::integer
  from public.restaurants s
  cross join lateral (
    select (p_jour::timestamp at time zone 'UTC') + make_interval(mins => m) as creneau
    from generate_series(10 * 60, 22 * 60 + 45, 15) as m
  ) c
  where s.id = p_restaurant_id
    and s.publie is true
    and s.suspendu_le is null
    and s.accepte_reservation is true
    and s.reservation_capacite_couverts is not null
  order by c.creneau;
$$;

revoke all on function public.fn_places_libres(uuid, date) from public, anon, authenticated;
grant execute on function public.fn_places_libres(uuid, date) to service_role;
