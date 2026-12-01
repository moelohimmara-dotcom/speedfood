-- Lot 1 de la recherche (01/12/2026) : journal ANONYME des recherches qui ne trouvent aucune offre du plat demandé.
-- But : savoir ce que les gens cherchent sans le trouver (enrichir les équivalences, informer les restaurateurs de la demande).
-- Aucune donnée personnelle : ni compte, ni adresse IP, ni appareil. Seulement le terme normalisé, le quartier choisi (facultatif)
-- et un compteur par jour.

create table if not exists public.recherches_sans_offre (
  jour date not null default ((now() at time zone 'utc')::date),
  terme text not null check (char_length(terme) between 2 and 60),
  quartier_id uuid references public.neighborhoods(id) on delete set null,
  nombre integer not null default 1 check (nombre > 0),
  dernier_le timestamptz not null default now()
);

-- Une ligne par (jour, terme, quartier) ; le quartier absent compte comme une valeur à part.
create unique index if not exists recherches_sans_offre_cle
  on public.recherches_sans_offre (jour, terme, coalesce(quartier_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index if not exists recherches_sans_offre_jour on public.recherches_sans_offre (jour desc);

alter table public.recherches_sans_offre enable row level security;
-- Aucune politique : ni le public ni les comptes ne lisent ni n'écrivent. Seul le SERVEUR (rôle de service) écrit, par la fonction ci-dessous ;
-- la lecture (console d'administration, plus tard) passera par le rôle de service.
revoke all on public.recherches_sans_offre from anon, authenticated;

create or replace function public.fn_noter_recherche_sans_offre(p_terme text, p_quartier uuid default null)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_terme text := left(lower(btrim(regexp_replace(coalesce(p_terme, ''), '\s+', ' ', 'g'))), 60);
  v_quartier uuid := null;
begin
  if char_length(v_terme) < 2 then
    return;
  end if;
  -- Un quartier inconnu est ignoré (jamais d'erreur visible pour le visiteur).
  if p_quartier is not null and exists (select 1 from public.neighborhoods where id = p_quartier) then
    v_quartier := p_quartier;
  end if;
  insert into public.recherches_sans_offre as r (jour, terme, quartier_id)
  values ((now() at time zone 'utc')::date, v_terme, v_quartier)
  on conflict (jour, terme, coalesce(quartier_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set nombre = least(r.nombre + 1, 1000000), dernier_le = now();
end;
$$;

revoke all on function public.fn_noter_recherche_sans_offre(text, uuid) from public;
revoke all on function public.fn_noter_recherche_sans_offre(text, uuid) from anon, authenticated;
grant execute on function public.fn_noter_recherche_sans_offre(text, uuid) to service_role;
