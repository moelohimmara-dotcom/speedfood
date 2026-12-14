-- Effacement des coordonnées des réservations échues (SF-PIVOT-003), sur le modèle des commandes (20261003121152).
-- Mêmes durées réglables : `conservation_coordonnees_jours` après la date (ou la clôture) d'une réservation terminée,
-- `conservation_non_cloturee_jours` après le créneau d'une demande restée « demandée » ou « confirmée ».
-- Nom et note effacés ; le numéro est remplacé par le numéro neutre +224600000000, car la colonne et les applications déjà
-- installées exigent un numéro au bon format. IRRÉVERSIBLE. La tâche nocturne existante appelle déjà la fonction.

alter table public.reservations_table add column if not exists anonymise_le timestamptz;

-- Garde à la modification : un seul cas nouveau, l'effacement (par la base, jamais par un compte connecté, rien d'autre ne change).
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

create or replace function public.fn_anonymiser_donnees()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  p record;
  n_commandes integer;
  n_reservations integer;
  n_audit integer;
begin
  select conservation_coordonnees_jours as clotures,
         conservation_non_cloturee_jours as ouvertes,
         conservation_audit_mois as audit
    into p from parametres_application where id;
  if not found then
    raise exception 'Parametres de conservation introuvables';
  end if;

  update orders
     set client_nom = 'Client',
         client_telephone = '',
         client_adresse = null,
         anonymise_le = now()
   where anonymise_le is null
     and (
       (statut in ('terminee', 'refusee', 'annulee')
         and mis_a_jour_le < now() - make_interval(days => p.clotures))
       or (statut not in ('terminee', 'refusee', 'annulee')
         and cree_le < now() - make_interval(days => p.ouvertes))
     );
  get diagnostics n_commandes = row_count;

  update reservations_table
     set nom_client = 'Client',
         telephone = '+224600000000',
         note = null,
         anonymise_le = now()
   where anonymise_le is null
     and (
       (statut not in ('demandee', 'confirmee')
         and greatest(mis_a_jour_le, creneau) < now() - make_interval(days => p.clotures))
       or (statut in ('demandee', 'confirmee')
         and creneau < now() - make_interval(days => p.ouvertes))
     );
  get diagnostics n_reservations = row_count;

  delete from audit_events where horodatage < now() - make_interval(months => p.audit);
  get diagnostics n_audit = row_count;

  if n_commandes + n_reservations + n_audit > 0 then
    insert into audit_events (acteur_id, action, cible_type, cible_id, motif)
    values (null, 'donnees.anonymisation', 'systeme', 'conservation',
            n_commandes || ' commande(s) et ' || n_reservations || ' reservation(s) anonymisee(s), ' || n_audit || ' evenement(s) d''audit purge(s)');
  end if;

  return jsonb_build_object('commandes_anonymisees', n_commandes, 'reservations_anonymisees', n_reservations, 'audit_purge', n_audit);
end;
$$;

revoke execute on function public.fn_anonymiser_donnees() from public, anon, authenticated;
