-- Plan de salle (SF-PIVOT-003, lot 4) : les tables du restaurant et l'affectation des réservations. Additif : aucune suppression.
-- Les deux tables ne sont ouvertes qu'au rôle de service (le serveur contrôle l'appartenance au restaurant avant chaque écriture).
-- La capacité en couverts reste la règle de la réservation en ligne ; les tables servent au placement par le restaurant.

create table public.restaurant_tables (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  numero text not null check (numero ~ '^[A-Za-z0-9 -]{1,10}$'),
  places integer not null check (places between 1 and 50),
  zone text not null default 'Salle' check (char_length(btrim(zone)) between 1 and 40),
  active boolean not null default true,
  cree_le timestamptz not null default now(),
  unique (restaurant_id, numero)
);
comment on table public.restaurant_tables is 'Tables d''un restaurant. Le numéro suit le format des QR de table. Une table se désactive, elle ne se supprime pas.';
alter table public.restaurant_tables enable row level security;
revoke all on public.restaurant_tables from anon, authenticated;

create table public.reservation_tables (
  reservation_id uuid not null references public.reservations_table(id) on delete cascade,
  table_id uuid not null references public.restaurant_tables(id) on delete restrict,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  debut timestamptz not null,
  fin timestamptz not null check (fin > debut),
  actif boolean not null default true,
  primary key (reservation_id, table_id)
);
comment on table public.reservation_tables is 'Tables occupées par une réservation, sur la durée du repas à l''affectation. `actif` tombe à faux quand la réservation se termine sans repas.';
create index idx_reservation_tables_table on public.reservation_tables (table_id, debut) where actif;
alter table public.reservation_tables enable row level security;
revoke all on public.reservation_tables from anon, authenticated;

-- La base elle-même refuse deux affectations actives qui se chevauchent sur une table (même en écriture directe avec la clé de service).
create or replace function public.fn_garde_reservation_tables()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not exists (select 1 from public.restaurant_tables t where t.id = new.table_id and t.restaurant_id = new.restaurant_id)
     or not exists (select 1 from public.reservations_table r where r.id = new.reservation_id and r.restaurant_id = new.restaurant_id) then
    raise exception 'Cette table et cette réservation ne sont pas du même restaurant.';
  end if;
  if new.actif then
    perform pg_advisory_xact_lock(hashtextextended('speedfood:salle:table:' || new.table_id::text, 0));
    if exists (
      select 1 from public.reservation_tables o
      where o.table_id = new.table_id and o.actif and o.reservation_id <> new.reservation_id and o.debut < new.fin and o.fin > new.debut
    ) then
      raise exception 'Cette table est déjà prise à ce moment-là.' using errcode = '23P01';
    end if;
  end if;
  return new;
end;
$$;
create trigger trg_garde_reservation_tables
  before insert or update on public.reservation_tables
  for each row execute function public.fn_garde_reservation_tables();

-- Une réservation qui se termine sans repas libère ses tables.
create or replace function public.fn_liberer_tables_reservation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.statut in ('refusee', 'annulee_client', 'annulee_restaurant', 'non_honoree') and new.statut is distinct from old.statut then
    update public.reservation_tables set actif = false where reservation_id = new.id and actif;
  end if;
  return null;
end;
$$;
revoke all on function public.fn_liberer_tables_reservation() from public, anon, authenticated;
create trigger trg_liberer_tables_reservation
  after update of statut on public.reservations_table
  for each row execute function public.fn_liberer_tables_reservation();

-- Affectation : remplace les tables de la réservation (liste vide = aucune). Tout ou rien.
create or replace function public.fn_affecter_tables_reservation(p_restaurant_id uuid, p_operateur uuid, p_reservation_id uuid, p_tables uuid[])
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_res record;
  v_duree integer;
begin
  if not exists (select 1 from public.restaurant_memberships m where m.restaurant_id = p_restaurant_id and m.utilisateur_id = p_operateur) then
    return jsonb_build_object('etat', 'refus', 'code', 'NON_MEMBRE');
  end if;
  select id, creneau, statut into v_res from public.reservations_table where id = p_reservation_id and restaurant_id = p_restaurant_id;
  if not found then
    return jsonb_build_object('etat', 'refus', 'code', 'RESERVATION');
  end if;
  if v_res.statut not in ('demandee', 'confirmee') then
    return jsonb_build_object('etat', 'refus', 'code', 'ETAT');
  end if;
  if p_tables is null or coalesce(array_length(p_tables, 1), 0) > 6
     or (select count(distinct x) from unnest(p_tables) x) <> coalesce(array_length(p_tables, 1), 0)
     or (select count(*) from public.restaurant_tables t where t.id = any (p_tables) and t.restaurant_id = p_restaurant_id and t.active) <> coalesce(array_length(p_tables, 1), 0) then
    return jsonb_build_object('etat', 'refus', 'code', 'TABLE');
  end if;
  select reservation_duree_minutes into v_duree from public.restaurants where id = p_restaurant_id;
  begin
    delete from public.reservation_tables where reservation_id = p_reservation_id;
    insert into public.reservation_tables (reservation_id, table_id, restaurant_id, debut, fin)
    select p_reservation_id, x, p_restaurant_id, v_res.creneau, v_res.creneau + make_interval(mins => v_duree) from unnest(p_tables) x;
  exception when exclusion_violation then
    return jsonb_build_object('etat', 'refus', 'code', 'TABLE_OCCUPEE');
  end;
  return jsonb_build_object('etat', 'affectee');
end;
$$;
revoke all on function public.fn_affecter_tables_reservation(uuid, uuid, uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.fn_affecter_tables_reservation(uuid, uuid, uuid, uuid[]) to service_role;
