-- Lots S1 et S2 (08/12/2026) : choix du client sur ses données et activité enregistrée avec son accord. Voir speedfood/SUIVI-ET-PERSONNALISATION.
-- Journal des choix (preuve) : on ajoute, on ne modifie ni n'efface. L'état courant est la dernière ligne de chaque sujet.
create table public.consentements_clients (
  id bigint generated always as identity primary key,
  utilisateur_id uuid not null references auth.users (id) on delete cascade,
  sujet text not null check (sujet in ('gouts', 'activite', 'offres', 'effacement')),
  accorde boolean not null,
  version_texte text not null check (char_length(version_texte) between 1 and 20),
  source text not null check (source in ('site', 'appli')),
  cree_le timestamptz not null default now()
);
create index consentements_clients_courant on public.consentements_clients (utilisateur_id, sujet, id desc);

alter table public.consentements_clients enable row level security;
revoke all on public.consentements_clients from anon, authenticated;
grant select on public.consentements_clients to authenticated;
-- La date (cree_le) n'est pas fournie par le client : elle vient toujours de la base.
grant insert (utilisateur_id, sujet, accorde, version_texte, source) on public.consentements_clients to authenticated;

create policy "client_lit_ses_choix" on public.consentements_clients
  for select to authenticated using (utilisateur_id = (select auth.uid()));
create policy "client_ajoute_ses_choix" on public.consentements_clients
  for insert to authenticated with check (utilisateur_id = (select auth.uid()));

-- Activité : écrite et lue par le SERVEUR seul (clé de service), après vérification de l'accord. Aucune policy : ni visiteur ni compte.
create table public.activite_clients (
  id bigint generated always as identity primary key,
  utilisateur_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in ('recherche', 'plat_vu', 'panier')),
  restaurant_id uuid,
  article_id uuid,
  terme text check (char_length(terme) <= 100),
  budget_gnf integer check (budget_gnf > 0),
  quartier_id uuid,
  cree_le timestamptz not null default now()
);
create index activite_clients_utilisateur on public.activite_clients (utilisateur_id, cree_le desc);
create index activite_clients_date on public.activite_clients (cree_le);

alter table public.activite_clients enable row level security;
revoke all on public.activite_clients from anon, authenticated;

-- Conservation : 90 jours. Même forme que les autres tâches planifiées (ignorée là où pg_cron n'existe pas, comme le rejeu des tests).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.unschedule(jobid) from cron.job where jobname = 'speedfood-purge-activite';
    perform cron.schedule('speedfood-purge-activite', '25 3 * * *', 'delete from public.activite_clients where cree_le < now() - interval ''90 days''');
  end if;
end $$;
