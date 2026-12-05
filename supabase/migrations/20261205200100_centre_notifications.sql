-- Version 20261205200100 (et non 200000) : un premier jet du lot C1 avait porté la version 20261205200000 ; ce numéro est évité
-- pour qu'une base qui l'aurait enregistré n'ignore pas cette migration.
-- Centre de notifications du client (lot C5b, compléments client écran 7). NON appliquée sans le feu vert de Morgano.
--
-- `client_notifications` servait seulement au push web des commandes (texte relu par le Service Worker, `lue_le` = remise au push).
-- Elle devient aussi l'historique affiché dans « Notifications » :
--   - `vue_le` : la ligne a été vue dans le centre (distinct de `lue_le`, qui reste la remise au push) ; « Nouveau » tant qu'elle est vide ;
--   - `reservation_id` : les réponses des établissements aux demandes de table y entrent aussi ;
--   - une ligne vise UNE commande ou UNE réservation, jamais les deux.
-- Le texte n'est toujours pas stocké : il est composé à la lecture (nom de l'établissement, numéro), comme pour le push.
-- Lecture : la politique existante (propriétaire seulement, jamais anon) ; écritures : serveur seulement (clé de service), inchangé.

-- `vue_le` : à sa création seulement, les lignes déjà là sont posées vues (elles ont été remises sous forme d'alerte, ou sont anciennes) ;
-- rejouer la migration ne touche plus aux « Nouveau » du centre.
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'client_notifications' and column_name = 'vue_le') then
    alter table public.client_notifications add column vue_le timestamptz;
    update public.client_notifications set vue_le = coalesce(lue_le, cree_le);
  end if;
end $$;

alter table public.client_notifications
  add column if not exists reservation_id uuid references public.reservations_table (id) on delete cascade;

alter table public.client_notifications drop constraint if exists client_notifications_type_check;
alter table public.client_notifications add constraint client_notifications_type_check check (
  type in ('acceptee', 'prete', 'refusee', 'annulee', 'terminee', 'reservation_confirmee', 'reservation_refusee', 'reservation_annulee')
);

alter table public.client_notifications drop constraint if exists client_notifications_une_cible;
alter table public.client_notifications add constraint client_notifications_une_cible check (
  (order_id is not null and reservation_id is null and type in ('acceptee', 'prete', 'refusee', 'annulee', 'terminee'))
  or (order_id is null and reservation_id is not null and type in ('reservation_confirmee', 'reservation_refusee', 'reservation_annulee'))
);

-- Une réponse par réservation et par type, comme pour les commandes.
create unique index if not exists client_notifications_une_par_reponse_uq
  on public.client_notifications (utilisateur_id, reservation_id, type) where reservation_id is not null;
-- Lecture du centre : les plus récentes d'un compte.
create index if not exists client_notifications_centre_idx on public.client_notifications (utilisateur_id, cree_le desc);

-- Suppression d'une réservation (cascade) : retrouver ses lignes sans parcourir la table.
create index if not exists client_notifications_reservation_idx on public.client_notifications (reservation_id) where reservation_id is not null;

comment on column public.client_notifications.vue_le is 'Vue dans le centre de notifications du client ; vide = « Nouveau ». Distinct de lue_le (remise au push).';
comment on column public.client_notifications.reservation_id is 'Réservation de table concernée (réponse de l''établissement) ; exclusif de order_id.';
