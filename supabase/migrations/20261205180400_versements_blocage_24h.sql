-- Lot C1 (décision du 05/12/2026) : après un changement de numéro de versement, les versements vers le nouveau numéro
-- attendent 24 h (délai réglable, `parametres_paiement.blocage_changement_compte_heures`). Repris d'un premier jet du même
-- lot (patch refonte-c1, 20261205200000), avec deux ajouts : le changement direct du numéro d'un compte compte aussi,
-- et le code applicatif lit `versable_des` à part (sans casser les versements tant que la migration n'est pas appliquée).
--
-- Un compte qui REMPLACE un autre compte du même bénéficiaire n'est versable qu'après le délai ; le tout premier compte
-- l'est tout de suite. Défense en base : un versement ne passe pas à « envoyé » ou « confirmé » vers un compte bloqué.
alter table public.parametres_paiement add column if not exists blocage_changement_compte_heures integer not null default 24
  check (blocage_changement_compte_heures between 0 and 720);

alter table public.comptes_versement add column versable_des timestamptz;
update public.comptes_versement set versable_des = cree_le where versable_des is null;
alter table public.comptes_versement alter column versable_des set not null;

create or replace function public.fn_comptes_versement_versable_des()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_heures integer;
  v_remplace boolean;
begin
  if tg_op = 'UPDATE' then
    if new.numero is not distinct from old.numero and new.operateur is not distinct from old.operateur then
      new.versable_des := old.versable_des;
      return new;
    end if;
    v_remplace := true;
  else
    v_remplace := exists (
      select 1 from public.comptes_versement c
      where c.id <> new.id
        and ((new.restaurant_id is not null and c.restaurant_id = new.restaurant_id)
          or (new.livreur_id is not null and c.livreur_id = new.livreur_id))
    );
  end if;
  if v_remplace then
    select blocage_changement_compte_heures into v_heures from public.parametres_paiement where id;
    new.versable_des := now() + make_interval(hours => coalesce(v_heures, 24));
  else
    new.versable_des := coalesce(new.cree_le, now());
  end if;
  return new;
end;
$$;
revoke execute on function public.fn_comptes_versement_versable_des() from public, anon, authenticated;

create trigger trg_comptes_versement_versable_des
  before insert or update of numero, operateur, versable_des on public.comptes_versement
  for each row execute function public.fn_comptes_versement_versable_des();

create or replace function public.fn_paiement_versements_compte_bloque()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.etat in ('envoye', 'confirme') and new.etat is distinct from old.etat and new.compte_versement_id is not null
     and exists (select 1 from public.comptes_versement c where c.id = new.compte_versement_id and c.versable_des > now()) then
    raise exception 'Compte de versement modifié récemment : versement bloqué jusqu''à la fin du délai' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.fn_paiement_versements_compte_bloque() from public, anon, authenticated;

create trigger trg_paiement_versements_compte_bloque
  before update of etat on public.paiement_versements
  for each row execute function public.fn_paiement_versements_compte_bloque();
