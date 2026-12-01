-- Lot 3 de la recherche (01/12/2026) : apprendre avec les vraies données, sans rien savoir des personnes.
--  1. mesures_suggestions : compteurs ANONYMES par jour (rubrique, bras, événement). Ni compte, ni adresse IP, ni appareil.
--     Ils servent à mesurer ce qui est affiché et touché, et nourrissent l'exploration (bandit) de l'ordre des familles et des découvertes.
--  2. paires_commandees : plats commandés ENSEMBLE dans une même commande réelle (ni démonstration, ni essai, ni annulée), recalculées
--     chaque nuit sur 180 jours. Affichées seulement à partir d'un seuil (côté site), pour ne jamais inventer une association.
-- Écriture et lecture par le SERVEUR (rôle de service) seulement : aucune fonction privilégiée n'est ouverte aux visiteurs ni aux comptes.

create table if not exists public.mesures_suggestions (
  jour date not null default ((now() at time zone 'utc')::date),
  rubrique text not null check (rubrique ~ '^[a-z_]{2,30}$'),
  bras text not null check (bras ~ '^[a-z0-9_-]{1,40}$'),
  evenement text not null check (evenement in ('affiche', 'touche')),
  nombre integer not null default 0 check (nombre >= 0),
  primary key (jour, rubrique, bras, evenement)
);
alter table public.mesures_suggestions enable row level security;
revoke all on public.mesures_suggestions from anon, authenticated;

-- Ajout groupé : [{ "rubrique": "familles", "bras": "riz-sauce", "evenement": "affiche" }, …], 40 au plus par appel.
create or replace function public.fn_noter_mesures(p_lignes jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v jsonb;
  n integer := 0;
begin
  if jsonb_typeof(p_lignes) <> 'array' then
    return;
  end if;
  for v in select * from jsonb_array_elements(p_lignes) loop
    n := n + 1;
    exit when n > 40;
    continue when coalesce(v->>'rubrique', '') !~ '^[a-z_]{2,30}$'
      or coalesce(v->>'bras', '') !~ '^[a-z0-9_-]{1,40}$'
      or coalesce(v->>'evenement', '') not in ('affiche', 'touche');
    insert into public.mesures_suggestions as m (jour, rubrique, bras, evenement, nombre)
    values ((now() at time zone 'utc')::date, v->>'rubrique', v->>'bras', v->>'evenement', 1)
    on conflict (jour, rubrique, bras, evenement) do update set nombre = least(m.nombre + 1, 100000000);
  end loop;
end;
$$;
revoke all on function public.fn_noter_mesures(jsonb) from public;
revoke all on function public.fn_noter_mesures(jsonb) from anon, authenticated;
grant execute on function public.fn_noter_mesures(jsonb) to service_role;

create table if not exists public.paires_commandees (
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  article_a uuid not null references public.menu_items(id) on delete cascade,
  article_b uuid not null references public.menu_items(id) on delete cascade,
  nombre integer not null check (nombre > 0),
  calcule_le timestamptz not null default now(),
  primary key (article_a, article_b),
  check (article_a < article_b)
);
create index if not exists paires_commandees_restaurant on public.paires_commandees (restaurant_id, nombre desc);
alter table public.paires_commandees enable row level security;
revoke all on public.paires_commandees from anon, authenticated;

-- Recalcul complet : nombre de commandes réelles (180 jours) contenant les deux plats. Lancé chaque nuit.
create or replace function public.fn_calculer_paires_commandees()
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_lignes integer;
begin
  delete from public.paires_commandees;
  insert into public.paires_commandees (restaurant_id, article_a, article_b, nombre)
  select o.restaurant_id, a.menu_item_id, b.menu_item_id, count(distinct o.id)
  from public.orders o
  join public.restaurants r on r.id = o.restaurant_id
  join public.order_items a on a.order_id = o.id and a.menu_item_id is not null
  join public.order_items b on b.order_id = o.id and b.menu_item_id is not null and a.menu_item_id < b.menu_item_id
  where o.est_test = false
    and o.statut = 'terminee'
    and r.demo_lot is null
    and o.cree_le > now() - interval '180 days'
  group by o.restaurant_id, a.menu_item_id, b.menu_item_id;
  get diagnostics v_lignes = row_count;
  return v_lignes;
end;
$$;
revoke all on function public.fn_calculer_paires_commandees() from public;
revoke all on function public.fn_calculer_paires_commandees() from anon, authenticated;
grant execute on function public.fn_calculer_paires_commandees() to service_role;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.unschedule(jobid) from cron.job where jobname = 'speedfood-paires-commandees';
    perform cron.schedule('speedfood-paires-commandees', '40 3 * * *', 'select public.fn_calculer_paires_commandees()');
  end if;
end $$;

select public.fn_calculer_paires_commandees();
