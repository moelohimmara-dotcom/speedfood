-- 10 décembre 2026 : chantier « concept The Fork », plan C, lot 1a (BASE SEULEMENT). Cadrage : speedfood/CADRAGE-SPEEDFOOD-MOTEUR-THEFORK-2026-12-07.md.
-- Dépend de 20261127090000_reservations_table.sql, 20261127091000_reservation_creation_atomique.sql et 20261207100000_reservation_capacite_duree.sql.
--
-- Décisions de Malika (10/12/2026) :
--  - Offres de plusieurs types selon l'établissement : remise en % (portée : toute la carte, hors boissons ou plats choisis), article offert, menu à prix fixe,
--    prix réduit sur des plats ; canal sur place (réservation) ou à emporter / livré. La base prévoit tout ; le lot 1 n'utilise que la remise en % et l'article offert, sur place.
--  - Remise de 10 à 50 % par paliers de 5, bornes réglables dans la console (parametres_application).
--  - Places comptées par jour et par offre ; une seule offre active à la fois sur un même créneau (même canal).
--  - Commission par COUVERT sur chaque réservation HONORÉE, même montant avec ou sans offre, réglable dans la console. Elle est seulement ENREGISTRÉE ici
--    (montant figé au passage à « honorée ») ; aucune facturation dans ce lot.
--  - Tout est derrière l'interrupteur `offres_creneau`, COUPÉ par défaut.
--
-- Principes de sécurité (identiques aux réservations) : aucune lecture ni écriture directe des offres par `anon` ou `authenticated` ; tout passe par le serveur
-- (rôle de service) et par des fonctions réservées au rôle de service. Les colonnes de commission ne sont lisibles par aucun compte connecté.

-- ---------------------------------------------------------------------------
-- 1. Réglages de l'équipe
-- ---------------------------------------------------------------------------
alter table public.parametres_application
  add column offre_remise_min_pct integer not null default 10 check (offre_remise_min_pct between 5 and 90 and offre_remise_min_pct % 5 = 0),
  add column offre_remise_max_pct integer not null default 50 check (offre_remise_max_pct between 5 and 90 and offre_remise_max_pct % 5 = 0),
  -- 0 = montant pas encore fixé par l'équipe : rien n'est dû.
  add column reservation_commission_par_couvert_gnf integer not null default 0 check (reservation_commission_par_couvert_gnf between 0 and 1000000);
alter table public.parametres_application
  add constraint parametres_offre_remise_bornes check (offre_remise_min_pct <= offre_remise_max_pct);

-- ---------------------------------------------------------------------------
-- 2. Les offres
-- ---------------------------------------------------------------------------
create table public.offres_creneau (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  type text not null check (type in ('remise_pourcentage', 'article_offert', 'menu_prix_fixe', 'prix_reduit_plats')),
  canal text not null default 'sur_place' check (canal in ('sur_place', 'emporter_livre')),
  -- Texte montré au client, composé par le serveur à la création et figé (ex. « -20 % sur la carte, hors boissons »).
  libelle text not null check (char_length(btrim(libelle)) between 3 and 120),
  pourcentage integer check (pourcentage is null or (pourcentage between 5 and 90 and pourcentage % 5 = 0)),
  portee text check (portee is null or portee in ('toute_carte', 'hors_boissons', 'plats_choisis')),
  article_offert text check (article_offert is null or char_length(btrim(article_offert)) between 2 and 80),
  prix_menu_gnf integer check (prix_menu_gnf is null or prix_menu_gnf between 1 and 100000000),
  -- Jours ISO : 1 = lundi … 7 = dimanche (heure de Conakry = UTC).
  jours integer[] not null check (cardinality(jours) between 1 and 7 and jours <@ array[1, 2, 3, 4, 5, 6, 7]),
  heure_debut_min integer not null check (heure_debut_min between 0 and 1425 and heure_debut_min % 15 = 0),
  heure_fin_min integer not null check (heure_fin_min between 15 and 1440 and heure_fin_min % 15 = 0),
  couverts_par_jour integer not null check (couverts_par_jour between 1 and 500),
  personnes_min integer not null default 1 check (personnes_min between 1 and 12),
  debut_le date not null,
  fin_le date not null,
  arretee_le timestamptz,
  cree_par uuid references auth.users(id) on delete set null,
  cree_le timestamptz not null default now(),
  constraint offres_creneau_plage check (heure_debut_min < heure_fin_min),
  constraint offres_creneau_dates check (debut_le <= fin_le and fin_le <= debut_le + 90),
  constraint offres_creneau_remise check (type <> 'remise_pourcentage' or (pourcentage is not null and portee is not null)),
  constraint offres_creneau_article check (type <> 'article_offert' or article_offert is not null),
  constraint offres_creneau_menu check (type <> 'menu_prix_fixe' or prix_menu_gnf is not null)
);
comment on table public.offres_creneau is 'Offres sur créneau (concept The Fork, lot 1a). Écriture et lecture par le serveur seulement ; seule la date d''arrêt change après la création.';
create index idx_offres_creneau_restaurant on public.offres_creneau (restaurant_id, fin_le) where arretee_le is null;

-- Plats concernés (portée « plats choisis », prix réduit sur des plats). Préparé pour les lots suivants.
create table public.offres_creneau_plats (
  offre_id uuid not null references public.offres_creneau(id) on delete cascade,
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  prix_offre_gnf integer check (prix_offre_gnf is null or prix_offre_gnf between 1 and 100000000),
  primary key (offre_id, menu_item_id)
);

-- Colonnes de la réservation (avant les fonctions qui les lisent).
alter table public.reservations_table
  add column offre_id uuid references public.offres_creneau(id) on delete restrict,
  add column offre_libelle text check (offre_libelle is null or char_length(offre_libelle) <= 120),
  add column offre_pourcentage integer check (offre_pourcentage is null or offre_pourcentage between 5 and 90),
  add column commission_par_couvert_gnf integer check (commission_par_couvert_gnf is null or commission_par_couvert_gnf >= 0),
  add column commission_gnf integer check (commission_gnf is null or commission_gnf >= 0);
create index idx_reservations_table_offre on public.reservations_table (offre_id, creneau) where offre_id is not null;
-- Le restaurateur et le client voient l'offre obtenue ; la commission n'est lisible par aucun compte connecté (lot de facturation à venir, par le serveur).
grant select (offre_id, offre_libelle, offre_pourcentage) on public.reservations_table to authenticated;

revoke all on public.offres_creneau, public.offres_creneau_plats from anon, authenticated;
alter table public.offres_creneau enable row level security;
alter table public.offres_creneau_plats enable row level security;
-- Aucune policy : seul le rôle de service (qui contourne la RLS) lit et écrit.

-- Une offre ne se modifie pas : on l'arrête et on en crée une autre. Seule la date d'arrêt peut être posée, une fois.
create or replace function public.fn_garder_offre_creneau()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (to_jsonb(new) - 'arretee_le') is distinct from (to_jsonb(old) - 'arretee_le') then
    raise exception 'Une offre ne se modifie pas : arrêtez-la et créez-en une nouvelle.';
  end if;
  if old.arretee_le is not null and new.arretee_le is distinct from old.arretee_le then
    raise exception 'Cette offre est déjà arrêtée.';
  end if;
  return new;
end;
$$;
revoke all on function public.fn_garder_offre_creneau() from public, anon, authenticated;
create trigger trg_offres_creneau_garder before update on public.offres_creneau for each row execute function public.fn_garder_offre_creneau();

-- Création d'une offre : bornes de la remise lues dans les réglages, et refus d'un chevauchement avec une offre active du même canal (même jour, heures qui se
-- recouvrent, dates qui se recouvrent). Verrou par restaurant : deux créations simultanées ne peuvent pas se chevaucher. Réservée au rôle de service : le serveur
-- passe le restaurant de l'appartenance du compte, jamais une valeur du formulaire.
create or replace function public.fn_creer_offre_creneau(p_restaurant_id uuid, p_user_id uuid, p_offre jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_min integer;
  v_max integer;
  v_jours integer[];
  v_debut integer := (p_offre->>'heure_debut_min')::integer;
  v_fin integer := (p_offre->>'heure_fin_min')::integer;
  v_debut_le date := (p_offre->>'debut_le')::date;
  v_fin_le date := (p_offre->>'fin_le')::date;
  v_canal text := coalesce(p_offre->>'canal', 'sur_place');
  v_id uuid;
begin
  if p_restaurant_id is null or p_offre is null then
    raise exception 'Offre incomplète.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('speedfood:offre:restaurant:' || p_restaurant_id::text, 0));

  if v_debut_le < (now() at time zone 'UTC')::date then
    return jsonb_build_object('etat', 'refus', 'code', 'DATE_PASSEE');
  end if;
  if p_offre->>'type' = 'remise_pourcentage' then
    select offre_remise_min_pct, offre_remise_max_pct into v_min, v_max from public.parametres_application limit 1;
    if (p_offre->>'pourcentage')::integer not between coalesce(v_min, 10) and coalesce(v_max, 50) then
      return jsonb_build_object('etat', 'refus', 'code', 'POURCENTAGE_HORS_BORNES', 'min', coalesce(v_min, 10), 'max', coalesce(v_max, 50));
    end if;
  end if;

  select array_agg(distinct j::integer order by j::integer) into v_jours from jsonb_array_elements_text(p_offre->'jours') as j;
  perform 1 from public.offres_creneau o
  where o.restaurant_id = p_restaurant_id and o.arretee_le is null and o.canal = v_canal
    and o.fin_le >= (now() at time zone 'UTC')::date
    and o.debut_le <= v_fin_le and v_debut_le <= o.fin_le
    and o.jours && v_jours
    and o.heure_debut_min < v_fin and v_debut < o.heure_fin_min;
  if found then
    return jsonb_build_object('etat', 'refus', 'code', 'CHEVAUCHEMENT');
  end if;

  insert into public.offres_creneau (restaurant_id, type, canal, libelle, pourcentage, portee, article_offert, prix_menu_gnf, jours, heure_debut_min, heure_fin_min,
                                     couverts_par_jour, personnes_min, debut_le, fin_le, cree_par)
  values (p_restaurant_id, p_offre->>'type', v_canal, p_offre->>'libelle', (p_offre->>'pourcentage')::integer, p_offre->>'portee', p_offre->>'article_offert',
          (p_offre->>'prix_menu_gnf')::integer, v_jours, v_debut, v_fin, (p_offre->>'couverts_par_jour')::integer,
          coalesce((p_offre->>'personnes_min')::integer, 1), v_debut_le, v_fin_le, p_user_id)
  returning id into v_id;
  return jsonb_build_object('etat', 'creee', 'id', v_id);
end;
$$;
revoke all on function public.fn_creer_offre_creneau(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.fn_creer_offre_creneau(uuid, uuid, jsonb) to service_role;

-- Couverts déjà pris sur une offre un jour donné (réservations en cours ou honorées).
create or replace function public.fn_couverts_offre_du_jour(p_offre_id uuid, p_jour date)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(r.nb_personnes), 0)::integer
  from public.reservations_table r
  where r.offre_id = p_offre_id
    and r.statut in ('demandee', 'confirmee', 'honoree')
    and r.creneau >= (p_jour::timestamp at time zone 'UTC')
    and r.creneau < ((p_jour + 1)::timestamp at time zone 'UTC');
$$;
revoke all on function public.fn_couverts_offre_du_jour(uuid, date) from public, anon, authenticated;
grant execute on function public.fn_couverts_offre_du_jour(uuid, date) to service_role;

-- Offres valables un jour donné, avec leurs places restantes. Aucune donnée personnelle. Rien si le restaurant n'est pas publié, est suspendu ou n'accepte pas
-- les réservations (canal sur place).
create or replace function public.fn_offres_du_jour(p_restaurant_id uuid, p_jour date)
returns table (id uuid, type text, libelle text, heure_debut_min integer, heure_fin_min integer, personnes_min integer, places_restantes integer)
language sql
stable
security definer
set search_path = public
as $$
  select o.id, o.type, o.libelle, o.heure_debut_min, o.heure_fin_min, o.personnes_min,
         greatest(o.couverts_par_jour - public.fn_couverts_offre_du_jour(o.id, p_jour), 0)::integer
  from public.offres_creneau o
  join public.restaurants s on s.id = o.restaurant_id
  where o.restaurant_id = p_restaurant_id
    and o.arretee_le is null
    and o.canal = 'sur_place'
    and p_jour between o.debut_le and o.fin_le
    and extract(isodow from p_jour)::integer = any (o.jours)
    and s.publie is true and s.suspendu_le is null and s.accepte_reservation is true
  order by o.heure_debut_min, o.id;
$$;
revoke all on function public.fn_offres_du_jour(uuid, date) from public, anon, authenticated;
grant execute on function public.fn_offres_du_jour(uuid, date) to service_role;

-- ---------------------------------------------------------------------------
-- 3. La réservation garde l'offre utilisée (figée) et la commission due
-- ---------------------------------------------------------------------------

-- L'offre d'une réservation est figée dès la création ; la commission est posée par la base, au passage à « honorée », au montant du réglage À CET INSTANT.
create or replace function public.fn_commission_reservation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_par_couvert integer;
begin
  if tg_op = 'INSERT' then
    new.commission_par_couvert_gnf := null;
    new.commission_gnf := null;
    return new;
  end if;
  if new.offre_id is distinct from old.offre_id or new.offre_libelle is distinct from old.offre_libelle or new.offre_pourcentage is distinct from old.offre_pourcentage then
    raise exception 'L''offre d''une réservation ne peut plus être modifiée.';
  end if;
  if new.statut = 'honoree' and old.statut is distinct from 'honoree' then
    select reservation_commission_par_couvert_gnf into v_par_couvert from public.parametres_application limit 1;
    new.commission_par_couvert_gnf := coalesce(v_par_couvert, 0);
    new.commission_gnf := coalesce(v_par_couvert, 0) * new.nb_personnes;
  else
    new.commission_par_couvert_gnf := old.commission_par_couvert_gnf;
    new.commission_gnf := old.commission_gnf;
  end if;
  return new;
end;
$$;
revoke all on function public.fn_commission_reservation() from public, anon, authenticated;
create trigger trg_reservations_table_commission before insert or update on public.reservations_table
  for each row execute function public.fn_commission_reservation();

-- ---------------------------------------------------------------------------
-- 4. Création atomique d'une réservation, avec offre facultative
-- ---------------------------------------------------------------------------
-- Même contrat et mêmes codes que 20261207100000, plus le paramètre `p_offre_id` (null par défaut : l'API actuelle continue de marcher sans changement) et
-- deux codes : OFFRE_INDISPONIBLE (offre absente, arrêtée, d'un autre restaurant, hors jour, hors heures ou nombre de personnes trop petit) et OFFRE_COMPLETE.
-- Le contrôle de l'offre se fait sous le verrou du restaurant, donc deux demandes simultanées ne dépassent pas les places de l'offre.
drop function public.fn_creer_reservation_atomique(uuid, uuid, text, text, integer, timestamptz, text);

create or replace function public.fn_creer_reservation_atomique(
  p_client_user_id uuid,
  p_restaurant_id uuid,
  p_nom text,
  p_telephone text,
  p_nb_personnes integer,
  p_creneau timestamptz,
  p_note text,
  p_offre_id uuid default null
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
  v_offre_id uuid;
  v_offre_libelle text;
  v_offre_pct integer;
  v_offre_couverts integer;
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
    and r.offre_id is not distinct from p_offre_id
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

  if p_offre_id is not null then
    select o.id, o.libelle, o.pourcentage, o.couverts_par_jour into v_offre_id, v_offre_libelle, v_offre_pct, v_offre_couverts
    from public.offres_creneau o
    where o.id = p_offre_id
      and o.restaurant_id = p_restaurant_id
      and o.arretee_le is null
      and o.canal = 'sur_place'
      and (p_creneau at time zone 'UTC')::date between o.debut_le and o.fin_le
      and extract(isodow from (p_creneau at time zone 'UTC'))::integer = any (o.jours)
      and v_minutes >= o.heure_debut_min and v_minutes < o.heure_fin_min
      and p_nb_personnes >= o.personnes_min;
    if not found then
      return jsonb_build_object('etat', 'refus', 'code', 'OFFRE_INDISPONIBLE');
    end if;
    if public.fn_couverts_offre_du_jour(p_offre_id, (p_creneau at time zone 'UTC')::date) + p_nb_personnes > v_offre_couverts then
      return jsonb_build_object('etat', 'refus', 'code', 'OFFRE_COMPLETE');
    end if;
  end if;

  loop
    v_essai := v_essai + 1;
    begin
      insert into public.reservations_table (restaurant_id, client_user_id, nom_client, telephone, nb_personnes, creneau, note, offre_id, offre_libelle, offre_pourcentage)
      values (p_restaurant_id, p_client_user_id, p_nom, p_telephone, p_nb_personnes, p_creneau, p_note, v_offre_id, v_offre_libelle, v_offre_pct)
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

revoke all on function public.fn_creer_reservation_atomique(uuid, uuid, text, text, integer, timestamptz, text, uuid) from public, anon, authenticated;
grant execute on function public.fn_creer_reservation_atomique(uuid, uuid, text, text, integer, timestamptz, text, uuid) to service_role;
comment on function public.fn_creer_reservation_atomique(uuid, uuid, text, text, integer, timestamptz, text, uuid) is
  'Crée une réservation de table en une transaction (verrous compte puis restaurant), avec une offre sur créneau facultative. Réservée au rôle de service.';

-- La réservation vue par le client montre l'offre obtenue (jamais la commission).
create or replace function public.fn_reservation_pour_client(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', r.id,
    'reference', r.reference,
    'restaurant_id', r.restaurant_id,
    'nom_client', r.nom_client,
    'telephone', r.telephone,
    'nb_personnes', r.nb_personnes,
    'creneau', r.creneau,
    'note', r.note,
    'statut', r.statut,
    'motif_refus', r.motif_refus,
    'cree_le', r.cree_le,
    'offre_libelle', r.offre_libelle,
    'restaurants', jsonb_build_object('nom', s.nom)
  )
  from public.reservations_table r
  join public.restaurants s on s.id = r.restaurant_id
  where r.id = p_id;
$$;

-- ---------------------------------------------------------------------------
-- 5. Interrupteur, COUPÉ par défaut
-- ---------------------------------------------------------------------------
insert into fonctionnalites (cle, libelle, description, groupe, ordre, active) values
  ('offres_creneau', 'Offres sur créneau (concept The Fork)', 'Les restaurateurs créent des offres sur leurs créneaux creux (remise en %, article offert) et les clients les réservent. Coupé, les offres ne s''affichent nulle part et ne peuvent pas être choisies.', 'restaurant', 90, false)
on conflict (cle) do nothing;
