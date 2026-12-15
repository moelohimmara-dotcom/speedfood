-- Statistiques des réservations (SF-PIVOT-003, lot 6). Additif : une fonction de lecture, aucune donnée créée ni modifiée.
-- Calculées à la demande à partir des réservations réelles du restaurant ; les restaurants de démonstration (`donnees_demo`) sont exclus ;
-- une période sans données renvoie des zéros et AUCUN taux (null), jamais un chiffre inventé. Fonctionne après l'effacement des coordonnées
-- (elle ne lit ni nom, ni numéro, ni note). Journées en UTC (Conakry = UTC+0).

create or replace function public.fn_statistiques_reservations(p_restaurant_id uuid, p_operateur uuid, p_jours integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_demo boolean;
  v_fin timestamptz;
  v_debut timestamptz;
  v_total integer;
  v_attente integer; v_confirmees integer; v_refusees integer; v_annulees integer; v_honorees integer; v_non_honorees integer;
  v_cv_reserves integer; v_cv_honores integer; v_cv_non_honores integer;
  v_conf_ok integer; v_conf_refus integer;
  v_portions integer;
  v_plats jsonb;
  v_origines jsonb;
  v_serie jsonb;
begin
  if not exists (select 1 from public.restaurant_memberships m where m.restaurant_id = p_restaurant_id and m.utilisateur_id = p_operateur) then
    return jsonb_build_object('etat', 'refus', 'code', 'NON_MEMBRE');
  end if;
  if p_jours is null or p_jours not in (7, 30, 90) then
    return jsonb_build_object('etat', 'refus', 'code', 'PERIODE');
  end if;
  select donnees_demo into v_demo from public.restaurants where id = p_restaurant_id;
  v_fin := (date_trunc('day', now() at time zone 'utc') + interval '1 day') at time zone 'utc';
  v_debut := v_fin - make_interval(days => p_jours);

  -- Restaurant de démonstration : exclu, on ne lit rien.
  if coalesce(v_demo, false) then
    v_total := 0; v_attente := 0; v_confirmees := 0; v_refusees := 0; v_annulees := 0; v_honorees := 0; v_non_honorees := 0;
    v_cv_reserves := 0; v_cv_honores := 0; v_cv_non_honores := 0; v_conf_ok := 0; v_conf_refus := 0; v_portions := 0;
    v_plats := '[]'::jsonb;
    v_origines := jsonb_build_object('en_ligne', 0, 'telephone', 0, 'passage', 0);
  else
    select
      count(*)::int,
      count(*) filter (where statut = 'demandee')::int,
      count(*) filter (where statut = 'confirmee')::int,
      count(*) filter (where statut = 'refusee')::int,
      count(*) filter (where statut in ('annulee_client', 'annulee_restaurant'))::int,
      count(*) filter (where statut = 'honoree')::int,
      count(*) filter (where statut = 'non_honoree')::int,
      coalesce(sum(nb_personnes) filter (where statut in ('confirmee', 'honoree', 'non_honoree')), 0)::int,
      coalesce(sum(nb_personnes) filter (where statut = 'honoree'), 0)::int,
      coalesce(sum(nb_personnes) filter (where statut = 'non_honoree'), 0)::int,
      -- Taux de confirmation : demandes EN LIGNE seulement (les saisies du restaurant naissent confirmées). Une annulation par le client ne dit pas si
      -- la demande avait été confirmée : elle n'entre ni au numérateur ni au dénominateur.
      count(*) filter (where origine = 'en_ligne' and statut in ('confirmee', 'honoree', 'non_honoree', 'annulee_restaurant'))::int,
      count(*) filter (where origine = 'en_ligne' and statut = 'refusee')::int,
      jsonb_build_object(
        'en_ligne', count(*) filter (where origine = 'en_ligne'),
        'telephone', count(*) filter (where origine = 'telephone'),
        'passage', count(*) filter (where origine = 'passage'))
    into v_total, v_attente, v_confirmees, v_refusees, v_annulees, v_honorees, v_non_honorees,
         v_cv_reserves, v_cv_honores, v_cv_non_honores, v_conf_ok, v_conf_refus, v_origines
    from public.reservations_table
    where restaurant_id = p_restaurant_id and creneau >= v_debut and creneau < v_fin;

    select coalesce(sum(pl.quantite), 0)::int into v_portions
    from public.reservation_plats pl
    join public.reservations_table r on r.id = pl.reservation_id
    where r.restaurant_id = p_restaurant_id and r.creneau >= v_debut and r.creneau < v_fin and r.statut in ('confirmee', 'honoree', 'non_honoree');

    select coalesce(jsonb_agg(jsonb_build_object('nom', t.nom, 'quantite', t.total) order by t.total desc, t.nom), '[]'::jsonb) into v_plats
    from (
      select pl.nom, sum(pl.quantite)::int as total
      from public.reservation_plats pl
      join public.reservations_table r on r.id = pl.reservation_id
      where r.restaurant_id = p_restaurant_id and r.creneau >= v_debut and r.creneau < v_fin and r.statut in ('confirmee', 'honoree', 'non_honoree')
      group by pl.nom
      order by sum(pl.quantite) desc, pl.nom
      limit 5
    ) t;
  end if;

  select jsonb_agg(jsonb_build_object('jour', j.jour::text, 'reservations', coalesce(s.n, 0), 'couverts', coalesce(s.c, 0)) order by j.jour) into v_serie
  from generate_series(0, p_jours - 1) i
  cross join lateral (select ((v_debut at time zone 'utc')::date + i) as jour) j
  left join (
    select (creneau at time zone 'utc')::date as jour, count(*)::int as n,
           coalesce(sum(nb_personnes) filter (where statut in ('confirmee', 'honoree', 'non_honoree')), 0)::int as c
    from public.reservations_table
    where restaurant_id = p_restaurant_id and not coalesce(v_demo, false) and creneau >= v_debut and creneau < v_fin
    group by 1
  ) s on s.jour = j.jour;

  return jsonb_build_object(
    'etat', 'ok',
    'demonstration', coalesce(v_demo, false),
    'jours_periode', p_jours,
    'reservations', jsonb_build_object('total', v_total, 'en_attente', v_attente, 'confirmees', v_confirmees, 'refusees', v_refusees,
                                       'annulees', v_annulees, 'honorees', v_honorees, 'non_honorees', v_non_honorees),
    'couverts', jsonb_build_object('reserves', v_cv_reserves, 'honores', v_cv_honores, 'non_honores', v_cv_non_honores),
    'taux_confirmation', case when v_conf_ok + v_conf_refus = 0 then null else round(100.0 * v_conf_ok / (v_conf_ok + v_conf_refus))::int end,
    'taux_absence', case when v_honorees + v_non_honorees = 0 then null else round(100.0 * v_non_honorees / (v_honorees + v_non_honorees))::int end,
    'plats', jsonb_build_object('portions', v_portions, 'top', v_plats),
    'origines', v_origines,
    'serie', v_serie
  );
end;
$$;
revoke all on function public.fn_statistiques_reservations(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.fn_statistiques_reservations(uuid, uuid, integer) to service_role;
