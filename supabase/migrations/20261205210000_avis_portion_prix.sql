-- Avis après commande : portion et prix conformes (lot C5d, maquette D écran 39). NON appliquée sans le feu vert de Morgano.
--
-- Deux questions facultatives, posées au client qui note l'ÉTABLISSEMENT : « La portion était-elle conforme ? » (oui, non, je ne sais pas)
-- et « Avez-vous payé le prix affiché ? » (oui, non). Elles serviront à vérifier les prix du comparateur ; elles ne changent ni la note
-- ni son calcul. Écritures par le serveur seulement. LECTURE : serveur seulement. La lecture de `avis` est accordée colonne par colonne
-- (migration 20261019100000) et ces deux colonnes ne reçoivent AUCUN droit pour les comptes connectés : un établissement ne peut pas
-- repérer le client qui a répondu « non ». Ouvrir ce droit un jour sera une décision explicite (un test le vérifie).

alter table public.avis
  add column if not exists portion_conforme text check (portion_conforme is null or portion_conforme in ('oui', 'non', 'ne_sait_pas')),
  add column if not exists prix_conforme text check (prix_conforme is null or prix_conforme in ('oui', 'non'));

-- Seulement sur l'avis d'un client à propos d'un établissement.
alter table public.avis drop constraint if exists avis_questions_repas_client_restaurant;
alter table public.avis add constraint avis_questions_repas_client_restaurant check (
  (portion_conforme is null and prix_conforme is null) or (auteur = 'client' and cible = 'restaurant')
);

comment on column public.avis.portion_conforme is 'Réponse du client : la portion était-elle conforme ? (oui, non, ne_sait_pas) ; null = pas de réponse.';
comment on column public.avis.prix_conforme is 'Réponse du client : a-t-il payé le prix affiché ? (oui, non) ; null = pas de réponse.';
