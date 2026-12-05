-- Numéro court de commande (décision du 05/12/2026) : un numéro par établissement, remis à 1 chaque jour, le même pour le client,
-- la cuisine, la caisse, le livreur et les tickets. Attribué par la base à l'insertion (toutes les voies de création l'ont, sans code
-- applicatif) avec un compteur par établissement et par jour, incrémenté dans la même transaction que la commande : deux commandes
-- simultanées reçoivent deux numéros différents, et une commande qui échoue ne consomme pas de numéro. Conakry est à l'heure UTC.
-- Le numéro d'appel du comptoir (`numero_appel`, sur place) n'est pas touché.

alter table public.orders add column numero_court integer check (numero_court is null or numero_court > 0);
-- Les droits de lecture de orders sont donnés colonne par colonne (jeton_suivi est caché) : la console doit pouvoir lire le numéro.
grant select (numero_court) on public.orders to authenticated;

-- Commandes déjà passées : rang dans la journée de l'établissement, dans l'ordre de création.
update public.orders o
set numero_court = r.rang
from (
  select id, row_number() over (partition by restaurant_id, (cree_le at time zone 'utc')::date order by cree_le, id) as rang
  from public.orders
) r
where r.id = o.id;

alter table public.orders alter column numero_court set not null;
create unique index orders_numero_court_jour on public.orders (restaurant_id, ((cree_le at time zone 'utc')::date), numero_court);

create table public.numeros_courts_jour (
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  jour date not null,
  dernier integer not null check (dernier > 0),
  primary key (restaurant_id, jour)
);
alter table public.numeros_courts_jour enable row level security;
revoke all on table public.numeros_courts_jour from public, anon, authenticated;

insert into public.numeros_courts_jour (restaurant_id, jour, dernier)
select restaurant_id, (cree_le at time zone 'utc')::date, max(numero_court)
from public.orders
group by restaurant_id, (cree_le at time zone 'utc')::date;

create or replace function public.fn_attribuer_numero_court()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.numeros_courts_jour as n (restaurant_id, jour, dernier)
  values (new.restaurant_id, (coalesce(new.cree_le, now()) at time zone 'utc')::date, 1)
  on conflict (restaurant_id, jour) do update set dernier = n.dernier + 1
  returning n.dernier into new.numero_court;
  return new;
end;
$$;
revoke execute on function public.fn_attribuer_numero_court() from public, anon, authenticated;

create trigger trg_orders_numero_court
  before insert on public.orders
  for each row execute function public.fn_attribuer_numero_court();

-- Le numéro ne change plus après la création (même par un administrateur : il est imprimé sur les tickets).
create or replace function public.fn_figer_numero_court()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.numero_court is distinct from old.numero_court then
    raise exception 'Le numéro court d''une commande ne se modifie pas';
  end if;
  return new;
end;
$$;
revoke execute on function public.fn_figer_numero_court() from public, anon, authenticated;

create trigger trg_orders_figer_numero_court
  before update of numero_court on public.orders
  for each row execute function public.fn_figer_numero_court();
