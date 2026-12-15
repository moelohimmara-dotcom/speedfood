-- Carnet du jour (SF-PIVOT-003, lot 3) : le restaurant note les réservations reçues par téléphone et les clients de passage.
-- Le téléphone devient facultatif UNIQUEMENT pour « passage ». Aucune suppression ; les réservations existantes sont « en_ligne ».

alter table public.reservations_table add column origine text not null default 'en_ligne' check (origine in ('en_ligne', 'telephone', 'passage'));
alter table public.reservations_table alter column telephone drop not null;
alter table public.reservations_table add constraint reservations_table_telephone_exige check (telephone is not null or origine = 'passage');
grant select (origine) on public.reservations_table to authenticated;

-- Garde à la création : inchangée pour une demande en ligne. Une saisie du restaurant (clé de service seulement) naît « confirmée ».
create or replace function public.fn_garde_creation_reservation()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  r record;
begin
  select accepte_reservation, publie, suspendu_le into r from public.restaurants where id = new.restaurant_id;
  if new.origine <> 'en_ligne' then
    if auth.uid() is not null or r.suspendu_le is not null or new.statut <> 'confirmee' or new.client_user_id is not null then
      raise exception 'Cette saisie du restaurant n''est pas permise.';
    end if;
    return new;
  end if;
  if not found or r.publie is not true or r.suspendu_le is not null then
    raise exception 'Ce restaurant n''est pas disponible pour une réservation.';
  end if;
  if r.accepte_reservation is not true then
    raise exception 'Ce restaurant n''accepte pas les réservations de table.';
  end if;
  if new.creneau < now() + interval '30 minutes' then
    raise exception 'Le créneau doit être dans plus de 30 minutes.';
  end if;
  if new.creneau > now() + interval '60 days' then
    raise exception 'Le créneau ne peut pas dépasser 60 jours.';
  end if;
  if new.statut <> 'demandee' then
    raise exception 'Une réservation commence toujours à l''état « demandée ».';
  end if;
  if new.client_user_id is null and new.jeton_suivi_hash is null then
    raise exception 'Une réservation doit être liée à un compte ou à un jeton de suivi.';
  end if;
  return new;
end;
$$;

-- L'origine est figée comme le reste de l'identité d'une réservation.
create or replace function public.fn_valider_reservation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.anonymise_le is distinct from old.anonymise_le then
    if old.anonymise_le is not null
       or auth.uid() is not null
       or new.nom_client is distinct from 'Client'
       or new.telephone is distinct from '+224600000000'
       or new.note is not null
       or (to_jsonb(new) - array['anonymise_le', 'nom_client', 'telephone', 'note'])
          is distinct from (to_jsonb(old) - array['anonymise_le', 'nom_client', 'telephone', 'note']) then
      raise exception 'Cette information d''une réservation ne peut plus être modifiée.';
    end if;
    return new;
  end if;

  -- Colonnes d'identité : figées après la création. Seule exception : `client_user_id` peut passer à null
  -- (suppression du compte : action `on delete set null` de la clé étrangère).
  if new.id is distinct from old.id
     or new.reference is distinct from old.reference
     or new.restaurant_id is distinct from old.restaurant_id
     or new.origine is distinct from old.origine
     or new.creneau is distinct from old.creneau
     or new.nb_personnes is distinct from old.nb_personnes
     or new.nom_client is distinct from old.nom_client
     or new.telephone is distinct from old.telephone
     or new.jeton_suivi_hash is distinct from old.jeton_suivi_hash
     or new.cree_le is distinct from old.cree_le
     or (new.client_user_id is distinct from old.client_user_id and new.client_user_id is not null) then
    raise exception 'Cette information d''une réservation ne peut plus être modifiée.';
  end if;

  if new.statut is distinct from old.statut then
    if (old.statut, new.statut) not in (
      ('demandee', 'confirmee'),
      ('demandee', 'refusee'),
      ('demandee', 'annulee_client'),
      ('confirmee', 'annulee_client'),
      ('confirmee', 'annulee_restaurant'),
      ('confirmee', 'honoree'),
      ('confirmee', 'non_honoree')
    ) then
      raise exception 'Changement d''état impossible : de « % » à « % ».', old.statut, new.statut;
    end if;

    -- L'annulation par le client passe par le serveur (clé de service, sans identité) ; un compte connecté ne peut pas la poser à sa place.
    if new.statut = 'annulee_client' and auth.uid() is not null then
      raise exception 'L''annulation par le client se fait par le serveur.';
    end if;
    if new.statut in ('confirmee', 'annulee_client') and old.creneau <= now() then
      raise exception 'Le créneau est passé : cette réservation ne peut plus être confirmée ni annulée par le client.';
    end if;
    if new.statut = 'honoree' and now() < old.creneau - interval '1 hour' then
      raise exception 'Une réservation ne peut être marquée « honorée » que dans l''heure qui précède le créneau, ou après.';
    end if;
    if new.statut = 'non_honoree' and now() < old.creneau then
      raise exception 'Une réservation ne peut être marquée « non honorée » qu''une fois le créneau passé.';
    end if;

    -- Qui a traité la demande, et quand : posé par la base, pas par l'appelant.
    if old.statut = 'demandee' then
      new.traitee_le := now();
      new.traitee_par := auth.uid();
    else
      new.traitee_le := old.traitee_le;
      new.traitee_par := old.traitee_par;
    end if;
  else
    -- Statut inchangé : état final figé (motif compris). Les autres changements (suppression d'un compte lié) passent.
    if old.statut in ('refusee', 'annulee_client', 'annulee_restaurant', 'honoree', 'non_honoree')
       and new.motif_refus is distinct from old.motif_refus then
      raise exception 'Cette réservation est terminée : son motif ne peut plus changer.';
    end if;
    new.traitee_le := old.traitee_le;
  end if;

  new.mis_a_jour_le := now();
  return new;
end;
$$;

-- Saisie par le restaurant : capacité vérifiée sous le même verrou que les demandes en ligne. L'appartenance de l'opérateur est vérifiée par le serveur ET ici.
create or replace function public.fn_creer_reservation_saisie(
  p_restaurant_id uuid, p_operateur uuid, p_origine text, p_nom text, p_telephone text, p_nb_personnes integer, p_creneau timestamptz, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s record;
  v_id uuid;
begin
  if p_origine is null or p_origine not in ('telephone', 'passage') then
    return jsonb_build_object('etat', 'refus', 'code', 'ORIGINE');
  end if;
  if p_origine = 'telephone' and p_telephone is null then
    return jsonb_build_object('etat', 'refus', 'code', 'TELEPHONE');
  end if;
  -- Un passage se note après coup (12 h au plus) ; rien au-delà de 60 jours.
  if p_creneau is null or p_creneau < now() - interval '12 hours' or p_creneau > now() + interval '60 days' then
    return jsonb_build_object('etat', 'refus', 'code', 'CRENEAU');
  end if;
  if not exists (select 1 from public.restaurant_memberships m where m.restaurant_id = p_restaurant_id and m.utilisateur_id = p_operateur) then
    return jsonb_build_object('etat', 'refus', 'code', 'NON_MEMBRE');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('speedfood:reservation:restaurant:' || p_restaurant_id::text, 0));
  select reservation_capacite_couverts, reservation_duree_minutes, suspendu_le into s from public.restaurants where id = p_restaurant_id;
  if not found or s.suspendu_le is not null then
    return jsonb_build_object('etat', 'refus', 'code', 'RESTAURANT_INDISPONIBLE');
  end if;
  if s.reservation_capacite_couverts is not null
     and public.fn_couverts_occupes_max(p_restaurant_id, p_creneau, s.reservation_duree_minutes) + p_nb_personnes > s.reservation_capacite_couverts then
    return jsonb_build_object('etat', 'refus', 'code', 'CAPACITE');
  end if;
  insert into public.reservations_table (restaurant_id, origine, nom_client, telephone, nb_personnes, creneau, note, statut, traitee_le, traitee_par)
  values (p_restaurant_id, p_origine, p_nom, p_telephone, p_nb_personnes, p_creneau, p_note, 'confirmee', now(), p_operateur)
  returning id into v_id;
  return jsonb_build_object('etat', 'creee', 'id', v_id);
end;
$$;

revoke all on function public.fn_creer_reservation_saisie(uuid, uuid, text, text, text, integer, timestamptz, text) from public, anon, authenticated;
grant execute on function public.fn_creer_reservation_saisie(uuid, uuid, text, text, text, integer, timestamptz, text) to service_role;
