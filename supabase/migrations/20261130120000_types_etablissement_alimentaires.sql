-- Référencement (décision de Malika, 30/11/2026) : tout commerce lié à l'alimentation peut demander son référencement, pas seulement
-- un restaurant ou une épicerie. Le formulaire dit alors « Référencer ma crèmerie », « Référencer mon épicerie »…
-- « autre » exige une précision (2 à 60 caractères) ; l'équipe vérifie au rappel que l'activité est bien alimentaire.
-- Liste à garder identique à TYPES_ETABLISSEMENT (apps/web/src/lib/site/referencement.ts).

alter table public.referencement_demandes
  drop constraint if exists referencement_demandes_type_etablissement_check;

alter table public.referencement_demandes
  add constraint referencement_demandes_type_etablissement_check
  check (type_etablissement in ('restaurant', 'maquis', 'epicerie', 'cremerie', 'dibiterie', 'brasserie', 'boulangerie', 'cafe', 'traiteur', 'autre'));

alter table public.referencement_demandes
  add column if not exists type_precision text;

alter table public.referencement_demandes
  add constraint referencement_demandes_type_precision_check
  check (
    (type_etablissement = 'autre' and type_precision is not null and char_length(type_precision) between 2 and 60)
    or (type_etablissement <> 'autre' and type_precision is null)
  );

comment on column public.referencement_demandes.type_precision is
  'Activité alimentaire précisée par le demandeur quand type_etablissement = autre (sinon null).';
