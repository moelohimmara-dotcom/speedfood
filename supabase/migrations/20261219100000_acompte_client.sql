-- Acompte de réservation, suite (lot 7b) : l'acompte vu et payé par le client (simulation seulement), et la liste des remboursements à verser à la main.
-- Rien n'est allumé ici : l'interrupteur `acompte_reservation` reste coupé. Sans lui, aucun acompte n'existe, donc rien à montrer ni à payer.
-- Règle de sécurité : le paiement SIMULÉ n'est possible que pour un restaurant de démonstration (`restaurants.donnees_demo`). Pour un vrai restaurant il est refusé
-- (code REEL), même appelé directement : un acompte réel ne se marque payé que par le fournisseur de paiement, qui n'est pas encore branché.

-- 1. Le paiement simulé est refusé pour un restaurant qui n'est pas de démonstration (ajout d'une garde ; le reste de la fonction est inchangé).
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
  if not exists (select 1 from public.restaurants r where r.id = v_a.restaurant_id and r.donnees_demo) then
    return jsonb_build_object('etat', 'refus', 'code', 'REEL');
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

-- 2. Lecture par le client : SON acompte, sans référence de paiement ni identifiant interne. Un autre compte reçoit « introuvable », comme pour la réservation.
--    `acompte` vaut null quand aucun acompte n'est demandé (état « non_requis » compris). `simulation` dit si le paiement de démonstration est possible.
create or replace function public.fn_acompte_pour_client(p_utilisateur uuid, p_reservation uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_resa public.reservations_table%rowtype;
  v_a public.reservation_acomptes%rowtype;
  v_demo boolean;
begin
  select * into v_resa from public.reservations_table where id = p_reservation and client_user_id = p_utilisateur;
  if not found then
    return jsonb_build_object('etat', 'refus', 'code', 'INTROUVABLE');
  end if;
  select coalesce(r.donnees_demo, false) into v_demo from public.restaurants r where r.id = v_resa.restaurant_id;
  select * into v_a from public.reservation_acomptes where reservation_id = p_reservation;
  if not found or v_a.etat = 'non_requis' then
    return jsonb_build_object('etat', 'ok', 'simulation', coalesce(v_demo, false), 'acompte', null);
  end if;
  return jsonb_build_object(
    'etat', 'ok',
    'simulation', coalesce(v_demo, false),
    'acompte', jsonb_build_object('etat', v_a.etat, 'montant_gnf', v_a.montant_gnf, 'echeance_le', v_a.echeance_le, 'paye_le', v_a.paye_le, 'rembourse_le', v_a.rembourse_le)
  );
end;
$$;
revoke all on function public.fn_acompte_pour_client(uuid, uuid) from public, anon, authenticated;
grant execute on function public.fn_acompte_pour_client(uuid, uuid) to service_role;

-- 3. Paiement simulé par le client : seulement SA réservation, seulement un restaurant de démonstration, seulement un acompte attendu (les gardes de fn_acompte_marquer_paye s'appliquent).
create or replace function public.fn_acompte_payer_simulation(p_utilisateur uuid, p_reservation uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.reservations_table where id = p_reservation and client_user_id = p_utilisateur) then
    return jsonb_build_object('etat', 'refus', 'code', 'INTROUVABLE');
  end if;
  return public.fn_acompte_marquer_paye(p_reservation, 'simulation', 'SIM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)));
end;
$$;
revoke all on function public.fn_acompte_payer_simulation(uuid, uuid) from public, anon, authenticated;
grant execute on function public.fn_acompte_payer_simulation(uuid, uuid) to service_role;

-- 4. Liste des remboursements à verser à la main (administration seulement, côté serveur) : les acomptes « à rembourser ».
--    AUCUN nom ni téléphone ici : le contact se révèle à part (fn_acompte_contact), par une action journalisée côté site. `coordonnees_effacees` dit si la
--    réservation est déjà anonymisée (le client n'est alors plus joignable), pour que l'équipe le sache avant de chercher.
create or replace function public.fn_acomptes_a_rembourser()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'etat', 'ok',
    'acomptes', coalesce(jsonb_agg(jsonb_build_object(
      'reservation_id', a.reservation_id,
      'reference', t.reference,
      'montant_gnf', a.montant_gnf,
      'restaurant_nom', r.nom,
      'creneau', t.creneau,
      'motif', t.motif_refus,
      'paye_le', a.paye_le,
      'simulation', coalesce(r.donnees_demo, false),
      'coordonnees_effacees', t.anonymise_le is not null,
      'etat', a.etat
    ) order by a.paye_le), '[]'::jsonb)
  )
  from public.reservation_acomptes a
  join public.reservations_table t on t.id = a.reservation_id
  join public.restaurants r on r.id = a.restaurant_id
  where a.etat = 'a_rembourser';
$$;
revoke all on function public.fn_acomptes_a_rembourser() from public, anon, authenticated;
grant execute on function public.fn_acomptes_a_rembourser() to service_role;

-- 5. Contact du client pour un remboursement : seulement pour un acompte « à rembourser » (jamais une lecture libre des téléphones). Réservation anonymisée : numéro absent.
create or replace function public.fn_acompte_contact(p_reservation_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_a public.reservation_acomptes%rowtype;
  v_t public.reservations_table%rowtype;
begin
  select * into v_a from public.reservation_acomptes where reservation_id = p_reservation_id;
  if not found then
    return jsonb_build_object('etat', 'refus', 'code', 'INTROUVABLE');
  end if;
  if v_a.etat <> 'a_rembourser' then
    return jsonb_build_object('etat', 'refus', 'code', 'ETAT');
  end if;
  select * into v_t from public.reservations_table where id = p_reservation_id;
  return jsonb_build_object(
    'etat', 'ok',
    'nom_client', case when v_t.anonymise_le is null then v_t.nom_client else null end,
    'telephone', case when v_t.anonymise_le is null then v_t.telephone else null end,
    'coordonnees_effacees', v_t.anonymise_le is not null
  );
end;
$$;
revoke all on function public.fn_acompte_contact(uuid) from public, anon, authenticated;
grant execute on function public.fn_acompte_contact(uuid) to service_role;
