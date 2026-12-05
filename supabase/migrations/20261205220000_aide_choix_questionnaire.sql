-- Lot C5e : aide au choix en questionnaire (compléments client, écrans 2 et 3).
-- Les poids du classement et le nombre de propositions du questionnaire se règlent dans la console (/system/parametres/aide-choix).
-- Entiers de 0 à 10 : seule leur proportion compte. Au moins un poids non nul. Idempotente (rejouable sans effacer un réglage).

alter table public.parametres_aide_choix
  add column if not exists poids_prix integer not null default 3,
  add column if not exists poids_distance integer not null default 2,
  add column if not exists poids_note integer not null default 2,
  add column if not exists nb_propositions_questionnaire integer not null default 3;

alter table public.parametres_aide_choix drop constraint if exists parametres_aide_choix_poids_bornes;
alter table public.parametres_aide_choix add constraint parametres_aide_choix_poids_bornes
  check (poids_prix between 0 and 10 and poids_distance between 0 and 10 and poids_note between 0 and 10 and poids_prix + poids_distance + poids_note > 0);

alter table public.parametres_aide_choix drop constraint if exists parametres_aide_choix_nb_questionnaire;
alter table public.parametres_aide_choix add constraint parametres_aide_choix_nb_questionnaire
  check (nb_propositions_questionnaire between 1 and 5);

comment on column public.parametres_aide_choix.poids_prix is 'Poids du prix dans le classement du questionnaire (0 à 10, proportion seule).';
comment on column public.parametres_aide_choix.poids_distance is 'Poids de la distance dans le classement du questionnaire (0 à 10).';
comment on column public.parametres_aide_choix.poids_note is 'Poids de la note des clients dans le classement du questionnaire (0 à 10).';
comment on column public.parametres_aide_choix.nb_propositions_questionnaire is 'Nombre de propositions affichées à la fin du questionnaire (1 à 5).';
