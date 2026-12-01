-- Lot 2 de la recherche (01/12/2026) : interrupteur « Suggestions personnalisées » du compte client.
-- Activé par défaut (choix de la propriétaire), désactivable dans « Mes préférences ». Les suggestions sont calculées à la volée à partir des
-- commandes du compte : rien de plus n'est stocké. Le client modifie sa propre ligne avec la policy existante de client_profils.
alter table public.client_profils
  add column if not exists suggestions_personnalisees boolean not null default true;
comment on column public.client_profils.suggestions_personnalisees is
  'Suggestions et classement personnalisés d''après les commandes du compte (Pour vous, recherche). Activé par défaut, désactivable par le client.';
