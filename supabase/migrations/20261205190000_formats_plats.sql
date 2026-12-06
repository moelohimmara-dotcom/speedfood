-- Formats de plats (lot C4b, décision de Morgano du 05/12/2026) : deux plats de même nom ne se comparent que s'ils ont le même format.
-- Un demi-poulet n'est jamais jugé face à un poulet entier. Le format est DÉCLARÉ par l'établissement (console, plus tard l'application) ;
-- le site peut le proposer d'après le nom, jamais l'imposer. Sans format déclaré, un plat n'entre dans aucun prix habituel ni signal.
--   portion | demi | entier | familial | piece : sans quantité ;
--   poids (en grammes) | volume (en centilitres) : avec une quantité, comparée telle quelle (500 g ne se compare qu'à 500 g).

alter table public.menu_items
  add column if not exists format text
    check (format is null or format in ('portion', 'demi', 'entier', 'familial', 'piece', 'poids', 'volume')),
  add column if not exists format_quantite integer
    check (format_quantite is null or (format_quantite > 0 and format_quantite <= 100000));

-- Quantité exigée pour poids et volume, interdite pour les autres formats et sans format. Chaque branche teste « format is not null »
-- d'abord : sinon `null in (…)` vaut NULL, et un CHECK qui vaut NULL laisse passer une quantité sans format.
alter table public.menu_items drop constraint if exists menu_items_format_quantite_coherente;
alter table public.menu_items add constraint menu_items_format_quantite_coherente check (
  (format is null and format_quantite is null)
  or (format is not null and format in ('poids', 'volume') and format_quantite is not null)
  or (format is not null and format in ('portion', 'demi', 'entier', 'familial', 'piece') and format_quantite is null)
);

comment on column public.menu_items.format is 'Format déclaré par l''établissement (portion, demi, entier, familial, piece, poids, volume) ; null = non déclaré, hors comparaison de prix.';
comment on column public.menu_items.format_quantite is 'Quantité du format poids (grammes) ou volume (centilitres) ; null pour les autres formats.';

-- Réglages du comparateur (lot C4b, signaux de prix) : des données, jamais des valeurs figées dans le code (règle de Morgano).
alter table public.parametres_application
  add column if not exists comparateur_min_prix integer not null default 5 check (comparateur_min_prix between 2 and 50),
  add column if not exists comparateur_min_adresses integer not null default 3 check (comparateur_min_adresses between 2 and 20),
  add column if not exists comparateur_ecart_permille integer not null default 100 check (comparateur_ecart_permille between 20 and 500);

comment on column public.parametres_application.comparateur_min_prix is 'Prix habituel : nombre minimal de prix (même plat, même format, même zone) pour publier une médiane.';
comment on column public.parametres_application.comparateur_min_adresses is 'Prix habituel : nombre minimal d''établissements différents parmi ces prix.';
comment on column public.parametres_application.comparateur_ecart_permille is 'Écart au prix habituel (pour mille) à partir duquel « Bon prix » ou « Plus cher » s''affiche ; en deçà, « Prix habituel ».';
