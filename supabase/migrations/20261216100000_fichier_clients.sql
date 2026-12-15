-- Fichier clients (SF-PIVOT-003, lot 5). Additif : une table de notes, deux fonctions, et la tâche d'effacement qui efface aussi les notes.
-- Le fichier n'est PAS une copie des coordonnées : il est calculé à la demande à partir des réservations du restaurant (rapprochement par numéro,
-- dans UN seul restaurant). Quand une réservation est effacée (conservation_coordonnees_jours), le client disparaît donc du fichier ; sa note est
-- effacée par la même tâche dès qu'il ne lui reste aucune réservation non effacée dans ce restaurant. Aucun partage entre restaurants.

create table public.restaurant_clients_notes (
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  telephone text not null check (telephone ~ '^\+224[67][0-9]{8}$'),
  note text not null check (char_length(note) between 1 and 300),
  mis_a_jour_le timestamptz not null default now(),
  mis_a_jour_par uuid references auth.users(id) on delete set null,
  primary key (restaurant_id, telephone)
);
comment on table public.restaurant_clients_notes is 'Notes du restaurateur sur un client (par restaurant et par numéro). Écriture et lecture par le serveur seulement ; effacées avec les coordonnées du client.';
alter table public.restaurant_clients_notes enable row level security;
revoke all on public.restaurant_clients_notes from anon, authenticated;

-- Le fichier d'un restaurant. Un client y figure s'il a au moins une réservation vivante (demandée, confirmée, honorée ou non honorée) non effacée.
create or replace function public.fn_fichier_clients(p_restaurant_id uuid, p_operateur uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_clients jsonb;
begin
  if not exists (select 1 from public.restaurant_memberships m where m.restaurant_id = p_restaurant_id and m.utilisateur_id = p_operateur) then
    return jsonb_build_object('etat', 'refus', 'code', 'NON_MEMBRE');
  end if;
  select coalesce(jsonb_agg(c order by c.derniere_activite desc), '[]'::jsonb) into v_clients
  from (
    select
      r.telephone,
      (array_agg(r.nom_client order by r.creneau desc))[1] as nom,
      count(*) filter (where r.statut = 'honoree')::int as visites,
      count(*) filter (where r.statut = 'non_honoree')::int as absences,
      count(*) filter (where r.statut in ('demandee', 'confirmee') and r.creneau >= now())::int as a_venir,
      max(r.creneau) filter (where r.statut = 'honoree') as derniere_venue,
      max(r.creneau) as derniere_activite,
      coalesce((
        select jsonb_agg(jsonb_build_object('nom', p.nom, 'quantite', p.total) order by p.total desc, p.nom)
        from (
          select pl.nom, sum(pl.quantite)::int as total
          from public.reservation_plats pl
          join public.reservations_table rr on rr.id = pl.reservation_id
          where rr.restaurant_id = p_restaurant_id and rr.telephone = r.telephone and rr.anonymise_le is null and rr.statut in ('confirmee', 'honoree')
          group by pl.nom
          order by sum(pl.quantite) desc, pl.nom
          limit 3
        ) p
      ), '[]'::jsonb) as plats,
      (select n.note from public.restaurant_clients_notes n where n.restaurant_id = p_restaurant_id and n.telephone = r.telephone) as note
    from public.reservations_table r
    where r.restaurant_id = p_restaurant_id
      and r.anonymise_le is null
      and r.telephone is not null
      and r.statut in ('demandee', 'confirmee', 'honoree', 'non_honoree')
    group by r.telephone
    order by max(r.creneau) desc
    limit 500
  ) c;
  return jsonb_build_object('etat', 'ok', 'clients', v_clients);
end;
$$;
revoke all on function public.fn_fichier_clients(uuid, uuid) from public, anon, authenticated;
grant execute on function public.fn_fichier_clients(uuid, uuid) to service_role;

-- Note du restaurateur sur un client de SON fichier. Texte vide : la note est supprimée.
create or replace function public.fn_noter_client(p_restaurant_id uuid, p_operateur uuid, p_telephone text, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not exists (select 1 from public.restaurant_memberships m where m.restaurant_id = p_restaurant_id and m.utilisateur_id = p_operateur) then
    return jsonb_build_object('etat', 'refus', 'code', 'NON_MEMBRE');
  end if;
  if p_telephone is null or p_telephone !~ '^\+224[67][0-9]{8}$' or not exists (
    select 1 from public.reservations_table r
    where r.restaurant_id = p_restaurant_id and r.telephone = p_telephone and r.anonymise_le is null and r.statut in ('demandee', 'confirmee', 'honoree', 'non_honoree')
  ) then
    return jsonb_build_object('etat', 'refus', 'code', 'CLIENT');
  end if;
  if v_note is null then
    delete from public.restaurant_clients_notes where restaurant_id = p_restaurant_id and telephone = p_telephone;
    return jsonb_build_object('etat', 'notee');
  end if;
  if char_length(v_note) > 300 then
    return jsonb_build_object('etat', 'refus', 'code', 'NOTE');
  end if;
  insert into public.restaurant_clients_notes (restaurant_id, telephone, note, mis_a_jour_par)
  values (p_restaurant_id, p_telephone, v_note, p_operateur)
  on conflict (restaurant_id, telephone) do update set note = excluded.note, mis_a_jour_le = now(), mis_a_jour_par = excluded.mis_a_jour_par;
  return jsonb_build_object('etat', 'notee');
end;
$$;
revoke all on function public.fn_noter_client(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.fn_noter_client(uuid, uuid, text, text) to service_role;

-- La tâche d'effacement existante efface aussi les notes des clients qui n'ont plus aucune réservation non effacée dans ce restaurant.
-- Reprise de la définition de 20261214100000 ; seul ajout : les notes (et leur ligne dans le compte rendu).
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
  n_notes integer;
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

  delete from restaurant_clients_notes n
   where not exists (
     select 1 from reservations_table r
      where r.restaurant_id = n.restaurant_id and r.telephone = n.telephone and r.anonymise_le is null
   );
  get diagnostics n_notes = row_count;

  delete from audit_events where horodatage < now() - make_interval(months => p.audit);
  get diagnostics n_audit = row_count;

  if n_commandes + n_reservations + n_notes + n_audit > 0 then
    insert into audit_events (acteur_id, action, cible_type, cible_id, motif)
    values (null, 'donnees.anonymisation', 'systeme', 'conservation',
            n_commandes || ' commande(s) et ' || n_reservations || ' reservation(s) anonymisee(s), ' || n_notes || ' note(s) client effacee(s), ' || n_audit || ' evenement(s) d''audit purge(s)');
  end if;

  return jsonb_build_object('commandes_anonymisees', n_commandes, 'reservations_anonymisees', n_reservations, 'notes_clients_effacees', n_notes, 'audit_purge', n_audit);
end;
$$;

revoke execute on function public.fn_anonymiser_donnees() from public, anon, authenticated;
