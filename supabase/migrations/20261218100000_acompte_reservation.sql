-- Acompte de réservation (SF-PIVOT-003, lot 7). ADDITIF : une table, un interrupteur COUPÉ par défaut, des fonctions réservées à la clé de service.
-- Rien ne se passe tant que `acompte_reservation` est coupé : la confirmation d'une réservation ne crée aucun acompte, et la seule tâche qui tourne
-- quand même est l'expiration d'un acompte déjà attendu (de l'argent peut être en route).
--
-- Règles (spec §10) :
--   * Montant : 30 % du total des plats APRÈS offre (même règle que `totalPrecommande` : remise seulement pour une offre « toute la carte »),
--     arrondi au franc. Sous 3 000 GNF, ou sans plats : aucun acompte.
--   * À la confirmation : acompte « attendu », échéance = 2 h plus tard, et au plus tard 30 minutes avant le créneau.
--     Confirmation à moins d'une heure du créneau : aucun acompte.
--   * Sans paiement à l'échéance : la réservation passe à `annulee_restaurant`, motif « Acompte non reçu à temps » ; la place est libérée
--     (le déclencheur du plan de salle libère déjà les tables).
--   * L'état du paiement est SÉPARÉ de celui de la réservation : non_requis, attendu, paye, a_rembourser, rembourse, conserve.
--   * Remboursement : le restaurant annule, ou le client annule au moins 2 h avant → à rembourser ; absence ou annulation tardive → conservé.
--     Le versement est MANUEL : une personne l'enregistre (moyen, référence, auteur) ; la base ne verse rien.
--   * Seul le fournisseur de simulation peut marquer un acompte payé tant que Chap Chap n'est pas branché et vérifié.

create table public.reservation_acomptes (
  reservation_id uuid primary key references public.reservations_table (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  etat text not null check (etat in ('non_requis', 'attendu', 'paye', 'a_rembourser', 'rembourse', 'conserve')),
  -- Entier en GNF. Zéro seulement quand aucun acompte n'est demandé ; un acompte expiré garde son montant pour mémoire.
  montant_gnf integer not null check (montant_gnf >= 0),
  fournisseur text not null default 'simulation' check (fournisseur in ('simulation', 'chapchap')),
  reference_externe text check (reference_externe is null or char_length(btrim(reference_externe)) between 3 and 80),
  echeance_le timestamptz,
  paye_le timestamptz,
  expire_le timestamptz,
  rembourse_le timestamptz,
  rembourse_moyen text check (rembourse_moyen is null or rembourse_moyen = 'mobile_money_manuel'),
  rembourse_reference text check (rembourse_reference is null or char_length(btrim(rembourse_reference)) between 3 and 80),
  rembourse_par uuid references auth.users (id) on delete set null,
  cree_le timestamptz not null default now(),
  mis_a_jour_le timestamptz not null default now(),
  constraint reservation_acomptes_montant_minimum check (etat = 'non_requis' or montant_gnf >= 3000),
  constraint reservation_acomptes_echeance_attendu check (etat <> 'attendu' or echeance_le is not null),
  constraint reservation_acomptes_paye_date check (etat not in ('paye', 'a_rembourser', 'rembourse', 'conserve') or paye_le is not null or expire_le is not null),
  constraint reservation_acomptes_rembourse_complet check (etat <> 'rembourse' or (rembourse_le is not null and rembourse_moyen is not null and rembourse_reference is not null))
);
comment on table public.reservation_acomptes is 'Acompte de réservation (lot 7). Lecture et écriture par le serveur seulement ; état du paiement séparé de celui de la réservation.';
create index reservation_acomptes_echeance_idx on public.reservation_acomptes (echeance_le) where etat = 'attendu';
create index reservation_acomptes_restaurant_idx on public.reservation_acomptes (restaurant_id, etat);

-- Montants et dates figés ; l'état ne suit que les transitions permises ; un acompte réellement encaissé ne se supprime pas, même en cascade.
create or replace function public.fn_garde_reservation_acomptes()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    if old.fournisseur <> 'simulation' and old.etat in ('paye', 'a_rembourser', 'conserve') then
      raise exception 'Un acompte encaissé ne se supprime pas.';
    end if;
    return old;
  end if;
  if new.reservation_id is distinct from old.reservation_id
     or new.restaurant_id is distinct from old.restaurant_id
     or new.montant_gnf is distinct from old.montant_gnf
     or new.echeance_le is distinct from old.echeance_le
     or new.cree_le is distinct from old.cree_le
     or (old.fournisseur <> new.fournisseur and old.etat <> 'attendu') then
    raise exception 'Le montant, l''échéance et le rattachement d''un acompte ne se modifient pas.';
  end if;
  if new.etat is distinct from old.etat and (old.etat, new.etat) not in (
    ('attendu', 'paye'), ('attendu', 'non_requis'), ('paye', 'a_rembourser'), ('paye', 'conserve'), ('a_rembourser', 'rembourse')
  ) then
    raise exception 'Changement d''état d''acompte impossible : de « % » à « % ».', old.etat, new.etat;
  end if;
  new.mis_a_jour_le := now();
  return new;
end;
$$;
revoke all on function public.fn_garde_reservation_acomptes() from public, anon, authenticated;
create trigger trg_garde_reservation_acomptes
  before update or delete on public.reservation_acomptes
  for each row execute function public.fn_garde_reservation_acomptes();

-- 30 % arrondi au franc ; sous 3 000 GNF ou sans plats, aucun acompte.
create or replace function public.fn_acompte_montant(p_total integer)
returns integer
language sql
immutable
set search_path = public
as $$
  select case
    when p_total is null or p_total <= 0 then 0
    when round(p_total * 0.30) < 3000 then 0
    else round(p_total * 0.30)::integer
  end;
$$;
revoke all on function public.fn_acompte_montant(integer) from public, anon, authenticated;
grant execute on function public.fn_acompte_montant(integer) to service_role;

-- Suit la vie de la réservation : crée l'acompte à la confirmation, règle son sort à la fin de la réservation.
create or replace function public.fn_acompte_suivre_reservation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer;
  v_remise integer := 0;
  v_montant integer;
  v_a public.reservation_acomptes%rowtype;
begin
  if new.statut is not distinct from old.statut then
    return null;
  end if;

  if new.statut = 'confirmee' and old.statut = 'demandee' then
    if not coalesce((select active from public.fonctionnalites where cle = 'acompte_reservation'), false) then
      return null;
    end if;
    select coalesce(sum(prix_unitaire_gnf::bigint * quantite), 0)::integer into v_total from public.reservation_plats where reservation_id = new.id;
    if new.offre_pourcentage is not null
       and exists (select 1 from public.offres_creneau o where o.id = new.offre_id and o.portee = 'toute_carte') then
      v_remise := round(v_total * new.offre_pourcentage / 100.0)::integer;
    end if;
    v_montant := public.fn_acompte_montant(v_total - v_remise);
    if v_montant = 0 or now() > new.creneau - interval '1 hour' then
      insert into public.reservation_acomptes (reservation_id, restaurant_id, etat, montant_gnf)
        values (new.id, new.restaurant_id, 'non_requis', 0)
        on conflict (reservation_id) do nothing;
    else
      insert into public.reservation_acomptes (reservation_id, restaurant_id, etat, montant_gnf, echeance_le)
        values (new.id, new.restaurant_id, 'attendu', v_montant, least(now() + interval '2 hours', new.creneau - interval '30 minutes'))
        on conflict (reservation_id) do nothing;
    end if;
    return null;
  end if;

  select * into v_a from public.reservation_acomptes where reservation_id = new.id for update;
  if not found then
    return null;
  end if;
  if new.statut in ('annulee_client', 'annulee_restaurant') then
    if v_a.etat = 'attendu' then
      update public.reservation_acomptes set etat = 'non_requis' where reservation_id = new.id;
    elsif v_a.etat = 'paye' then
      -- Le client annule au moins 2 h avant, ou c'est le restaurant qui annule : remboursement. Sinon l'acompte est conservé.
      if new.statut = 'annulee_restaurant' or old.creneau - now() >= interval '2 hours' then
        update public.reservation_acomptes set etat = 'a_rembourser' where reservation_id = new.id;
      else
        update public.reservation_acomptes set etat = 'conserve' where reservation_id = new.id;
      end if;
    end if;
  elsif new.statut = 'non_honoree' and v_a.etat = 'paye' then
    update public.reservation_acomptes set etat = 'conserve' where reservation_id = new.id;
  end if;
  return null;
end;
$$;
revoke all on function public.fn_acompte_suivre_reservation() from public, anon, authenticated;
create trigger trg_acompte_suivre_reservation
  after update of statut on public.reservations_table
  for each row execute function public.fn_acompte_suivre_reservation();

-- Paiement : seul le fournisseur de simulation tant que Chap Chap n'est pas branché et vérifié.
create or replace function public.fn_acompte_marquer_paye(p_reservation_id uuid, p_fournisseur text, p_reference text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_a public.reservation_acomptes%rowtype;
begin
  if p_fournisseur is distinct from 'simulation' then
    return jsonb_build_object('etat', 'refus', 'code', 'FOURNISSEUR');
  end if;
  if p_reference is null or char_length(btrim(p_reference)) not between 3 and 80 then
    return jsonb_build_object('etat', 'refus', 'code', 'REFERENCE');
  end if;
  select * into v_a from public.reservation_acomptes where reservation_id = p_reservation_id for update;
  if not found then
    return jsonb_build_object('etat', 'refus', 'code', 'INTROUVABLE');
  end if;
  if v_a.etat <> 'attendu' then
    return jsonb_build_object('etat', 'refus', 'code', 'ETAT');
  end if;
  if v_a.echeance_le <= now() then
    return jsonb_build_object('etat', 'refus', 'code', 'ECHEANCE');
  end if;
  if not exists (select 1 from public.reservations_table where id = p_reservation_id and statut = 'confirmee') then
    return jsonb_build_object('etat', 'refus', 'code', 'ETAT');
  end if;
  update public.reservation_acomptes
    set etat = 'paye', paye_le = now(), fournisseur = p_fournisseur, reference_externe = btrim(p_reference)
    where reservation_id = p_reservation_id;
  return jsonb_build_object('etat', 'ok');
end;
$$;
revoke all on function public.fn_acompte_marquer_paye(uuid, text, text) from public, anon, authenticated;
grant execute on function public.fn_acompte_marquer_paye(uuid, text, text) to service_role;

-- Tâche planifiée : libère les places dont l'acompte n'est pas arrivé. Tourne même interrupteur coupé. Renvoie le nombre de réservations annulées.
create or replace function public.fn_acomptes_expirer()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_n integer := 0;
begin
  for r in
    select a.reservation_id
    from public.reservation_acomptes a
    join public.reservations_table t on t.id = a.reservation_id
    where a.etat = 'attendu' and a.echeance_le <= now() and t.statut = 'confirmee'
    order by a.echeance_le
    for update of a skip locked
  loop
    update public.reservations_table
      set statut = 'annulee_restaurant', motif_refus = 'Acompte non reçu à temps'
      where id = r.reservation_id and statut = 'confirmee';
    update public.reservation_acomptes set expire_le = now() where reservation_id = r.reservation_id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke all on function public.fn_acomptes_expirer() from public, anon, authenticated;
grant execute on function public.fn_acomptes_expirer() to service_role;

-- Remboursement MANUEL : la personne a versé l'argent hors de la base ; on enregistre le moyen, la référence et l'auteur.
create or replace function public.fn_acompte_enregistrer_remboursement(p_reservation_id uuid, p_operateur uuid, p_moyen text, p_reference text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_a public.reservation_acomptes%rowtype;
begin
  if p_moyen is distinct from 'mobile_money_manuel' then
    return jsonb_build_object('etat', 'refus', 'code', 'MOYEN');
  end if;
  if p_reference is null or char_length(btrim(p_reference)) not between 3 and 80 then
    return jsonb_build_object('etat', 'refus', 'code', 'REFERENCE');
  end if;
  select * into v_a from public.reservation_acomptes where reservation_id = p_reservation_id for update;
  if not found then
    return jsonb_build_object('etat', 'refus', 'code', 'INTROUVABLE');
  end if;
  if v_a.etat <> 'a_rembourser' then
    return jsonb_build_object('etat', 'refus', 'code', 'ETAT');
  end if;
  update public.reservation_acomptes
    set etat = 'rembourse', rembourse_le = now(), rembourse_moyen = p_moyen, rembourse_reference = btrim(p_reference), rembourse_par = p_operateur
    where reservation_id = p_reservation_id;
  return jsonb_build_object('etat', 'ok');
end;
$$;
revoke all on function public.fn_acompte_enregistrer_remboursement(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.fn_acompte_enregistrer_remboursement(uuid, uuid, text, text) to service_role;

-- Lecture par le restaurant : SES acomptes des 30 derniers jours et à venir, sans aucune coordonnée de client (la référence suffit au carnet).
create or replace function public.fn_acomptes_restaurant(p_restaurant_id uuid, p_operateur uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.restaurant_memberships m where m.restaurant_id = p_restaurant_id and m.utilisateur_id = p_operateur) then
    return jsonb_build_object('etat', 'refus', 'code', 'NON_MEMBRE');
  end if;
  return jsonb_build_object(
    'etat', 'ok',
    'actif', coalesce((select active from public.fonctionnalites where cle = 'acompte_reservation'), false),
    'acomptes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'reference', t.reference, 'creneau', t.creneau, 'nb_personnes', t.nb_personnes, 'statut', t.statut,
        'etat', a.etat, 'montant_gnf', a.montant_gnf, 'echeance_le', a.echeance_le, 'paye_le', a.paye_le) order by t.creneau desc)
      from (
        select a2.* from public.reservation_acomptes a2
        join public.reservations_table t2 on t2.id = a2.reservation_id
        where a2.restaurant_id = p_restaurant_id and a2.etat <> 'non_requis' and t2.creneau >= now() - interval '30 days'
        order by t2.creneau desc limit 200
      ) a
      join public.reservations_table t on t.id = a.reservation_id
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.fn_acomptes_restaurant(uuid, uuid) from public, anon, authenticated;
grant execute on function public.fn_acomptes_restaurant(uuid, uuid) to service_role;

alter table public.reservation_acomptes enable row level security;
revoke all on table public.reservation_acomptes from anon, authenticated;

-- Interrupteur COUPÉ par défaut (pilotable depuis /system/mises-a-jour). Avant de l'allumer : KYC Chap Chap, frais confirmés en production,
-- avis juridique sur l'argent détenu pour des restaurants, remboursement documenté.
insert into public.fonctionnalites (cle, libelle, description, groupe, ordre, active) values
  ('acompte_reservation', 'Acompte de réservation', 'Après la confirmation d''une réservation avec plats, un acompte de 30 % est demandé. Coupé, aucun acompte n''est demandé ni créé.', 'restaurant', 91, false)
on conflict (cle) do nothing;
