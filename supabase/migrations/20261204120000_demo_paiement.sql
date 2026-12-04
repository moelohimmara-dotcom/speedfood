-- Démo de paiement en ligne (04/12/2026, décision de Malika).
--
-- Un interrupteur À PART du vrai paiement : quand il est allumé (et le vrai éteint), le paiement en ligne est proposé
-- SEULEMENT aux commandes de test (dont toutes les commandes chez un restaurant de démonstration). Deux parcours :
-- la simulation (aucun argent) et l'essai Chap Chap Pay avec la clé de TEST. Un paiement de démonstration n'est jamais
-- libéré (aucun versement), jamais remboursé par le système, et peut être supprimé avec le lot de démonstration.

alter table public.parametres_paiement add column if not exists demo_paiement_actif boolean not null default false;
alter table public.paiements add column if not exists demonstration boolean not null default false;

-- Un paiement de démonstration n'existe que pour une commande de test, et ce caractère ne change jamais.
create or replace function public.fn_paiement_demonstration_garde()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if tg_op = 'INSERT' then
    if new.demonstration and not exists (select 1 from orders o where o.id = new.order_id and o.est_test) then
      raise exception 'Un paiement de démonstration ne concerne qu''une commande de test' using errcode = '23514';
    end if;
  elsif new.demonstration is distinct from old.demonstration then
    raise exception 'Le caractère de démonstration d''un paiement ne se modifie pas' using errcode = '23514';
  end if;
  return new;
end;
$function$;
revoke execute on function public.fn_paiement_demonstration_garde() from public, anon, authenticated;
drop trigger if exists trg_paiement_demonstration_garde on public.paiements;
create trigger trg_paiement_demonstration_garde
  before insert or update on public.paiements
  for each row execute function public.fn_paiement_demonstration_garde();

-- Suppression : un paiement de démonstration peut partir avec son lot (réinitialisation), comme une simulation.
create or replace function public.fn_paiement_interdit_suppression_reelle()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if old.fournisseur <> 'simulation' and not old.demonstration and old.etat in ('confirme', 'libere', 'en_litige', 'rembourse') then
    raise exception 'Un paiement d''argent réel ne se supprime pas' using errcode = '23514';
  end if;
  return old;
end;
$function$;
revoke execute on function public.fn_paiement_interdit_suppression_reelle() from public, anon, authenticated;
