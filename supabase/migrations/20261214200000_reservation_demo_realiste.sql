-- Réservation réaliste chez les restaurants de démonstration (demande de la fondatrice, 14 décembre 2026) : on réserve comme chez un vrai restaurant,
-- la demande passe d'elle-même à « confirmée », et les refus (restaurant fermé, plus de place, doublon) restent ceux d'un vrai service.
-- Ne touche que les restaurants `donnees_demo`. Aucune suppression.

-- Ouverture, une fois : réservations acceptées, capacité plausible si aucune n'est réglée, prix reconfirmés (sinon aucun plat ne peut être précommandé).
create or replace function public.fn_demo_ouvrir_reservations()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.restaurants
     set accepte_reservation = true,
         reservation_capacite_couverts = coalesce(reservation_capacite_couverts, 30 + abs(hashtext(id::text) % 31))
   where donnees_demo;
  update public.menu_items m
     set prix_confirme_le = now()
    from public.restaurants r
   where r.id = m.restaurant_id and r.donnees_demo and m.archive_le is null;
end;
$$;

-- Entretien, à chaque passage de la tâche planifiée : confirme les demandes de plus d'une minute et reconfirme les prix vieux de plus de 3 jours
-- (le seuil public est de 7 jours). Renvoie les réservations confirmées, pour prévenir les clients.
create or replace function public.fn_demo_entretenir_reservations()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_confirmees jsonb;
  v_prix integer;
begin
  with confirmees as (
    update public.reservations_table t
       set statut = 'confirmee'
      from public.restaurants r
     where r.id = t.restaurant_id and r.donnees_demo
       and t.statut = 'demandee'
       and t.creneau > now()
       and t.cree_le <= now() - interval '1 minute'
    returning t.id
  )
  select coalesce(jsonb_agg(id), '[]'::jsonb) into v_confirmees from confirmees;

  update public.menu_items m
     set prix_confirme_le = now()
    from public.restaurants r
   where r.id = m.restaurant_id and r.donnees_demo and m.archive_le is null
     and (m.prix_confirme_le is null or m.prix_confirme_le < now() - interval '3 days');
  get diagnostics v_prix = row_count;

  return jsonb_build_object('confirmees', v_confirmees, 'prix', v_prix);
end;
$$;

revoke all on function public.fn_demo_ouvrir_reservations() from public, anon, authenticated;
revoke all on function public.fn_demo_entretenir_reservations() from public, anon, authenticated;
grant execute on function public.fn_demo_ouvrir_reservations() to service_role;
grant execute on function public.fn_demo_entretenir_reservations() to service_role;

select public.fn_demo_ouvrir_reservations();
