-- Lot C1 (décisions du 05/12/2026) : code d'établissement et référence globale de commande.
--
-- 1. Code d'établissement : 2 à 4 caractères (A-Z, 0-9), proposé depuis le nom à la création (MK, MK2, BTAO), unique et
--    JAMAIS réutilisé. Le registre `codes_etablissement` garde chaque code attribué, même après la suppression de
--    l'établissement ou un changement de code par le super administrateur : un code y entre une fois et n'en sort plus.
--    Distinct du « lien court » `code_court` (minuscules, 6 caractères, pour les QR), qui ne change pas.
-- 2. Référence globale `SF-AAMMJJ-ÉTAB-NNN` (ex. SF-261205-MK-031), lue par la console : date UTC de la commande (Conakry est
--    à l'heure UTC), code d'établissement, numéro court du jour sur 3 chiffres (davantage au-delà de 999). Posée par la base à
--    l'insertion, figée ensuite. La colonne historique `orders.reference` (SF-4KVB9, suivi client, support, paiements) ne change
--    pas : la nouvelle colonne s'appelle `reference_globale`.
--
-- Dépend de 20261205161308_numero_court_commande (colonne `numero_court` et déclencheur `trg_orders_numero_court`).
-- Les déclencheurs BEFORE INSERT d'une même table s'exécutent par ordre alphabétique de nom : `trg_orders_numero_court`
-- passe avant `trg_orders_reference_globale`, qui lit donc le numéro court déjà attribué.

-- ------------------------------------------------------------------------------------------------ registre des codes
create table public.codes_etablissement (
  code text primary key check (code ~ '^[A-Z0-9]{2,4}$'),
  restaurant_id uuid references public.restaurants (id) on delete set null,
  attribue_le timestamptz not null default now(),
  -- Rempli quand l'établissement change de code ou est supprimé : le code reste réservé pour toujours.
  retire_le timestamptz
);
create unique index codes_etablissement_un_actif on public.codes_etablissement (restaurant_id) where retire_le is null;
alter table public.codes_etablissement enable row level security;
revoke all on table public.codes_etablissement from public, anon, authenticated;
-- Lecture réservée à l'équipe Speedfood (la console lit aussi avec la clé de service).
create policy "admin_lecture_codes_etablissement" on public.codes_etablissement
  for select to authenticated using (public.fn_est_admin_systeme());
grant select on table public.codes_etablissement to authenticated;

-- ------------------------------------------------------------------------------------------------ proposition depuis le nom
-- « Chez Mama Kadiatou » -> MK, puis MK2 ... MK9, puis M + 3 lettres du 2e mot (MKAD), puis les lettres du 1er mot, puis
-- MK10 ... MK99, enfin 4 caractères tirés au hasard (sans lettres ambiguës). Les mots vides (chez, le, la, restaurant...) sont
-- ignorés. Le premier candidat libre dans le registre est retenu.
create or replace function public.fn_proposer_code_etablissement(p_nom text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_vides constant text[] := array['CHEZ', 'LE', 'LA', 'LES', 'L', 'DE', 'DU', 'DES', 'D', 'ET', 'AU', 'AUX', 'A', 'EN', 'THE',
                                   'RESTAURANT', 'RESTO', 'MAQUIS'];
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_propre text;
  v_mots text[] := '{}';
  v_mot text;
  v_base text;
  v_candidats text[] := '{}';
  v_code text;
  i int;
begin
  v_propre := replace(replace(replace(replace(coalesce(p_nom, ''), 'œ', 'oe'), 'Œ', 'OE'), 'æ', 'ae'), 'Æ', 'AE');
  v_propre := upper(translate(v_propre,
    'àâäáãåçéèêëíìîïñóòôöõúùûüýÿÀÂÄÁÃÅÇÉÈÊËÍÌÎÏÑÓÒÔÖÕÚÙÛÜÝŸ',
    'aaaaaaceeeeiiiinooooouuuuyyAAAAAACEEEEIIIINOOOOOUUUUYY'));
  v_propre := regexp_replace(v_propre, '[^A-Z0-9]+', ' ', 'g');
  foreach v_mot in array string_to_array(btrim(v_propre), ' ') loop
    if v_mot <> '' and not (v_mot = any(v_vides)) then
      v_mots := v_mots || v_mot;
    end if;
  end loop;
  -- Nom fait uniquement de mots vides (« Le Restaurant ») : on garde ses mots plutôt que rien.
  if cardinality(v_mots) = 0 then
    v_mots := array_remove(string_to_array(btrim(v_propre), ' '), '');
  end if;

  if cardinality(v_mots) >= 2 then
    v_base := left(v_mots[1], 1) || left(v_mots[2], 1);
  elsif cardinality(v_mots) = 1 and length(v_mots[1]) >= 2 then
    v_base := left(v_mots[1], 2);
  end if;

  if v_base is not null then
    v_candidats := v_candidats || v_base;
    for i in 2..9 loop
      v_candidats := v_candidats || (v_base || i::text);
    end loop;
    if cardinality(v_mots) >= 2 then
      v_candidats := v_candidats || (left(v_mots[1], 1) || left(v_mots[2], 3)) || (left(v_mots[1], 2) || left(v_mots[2], 2));
    end if;
    v_candidats := v_candidats || left(v_mots[1], 3) || left(v_mots[1], 4);
    for i in 10..99 loop
      v_candidats := v_candidats || (v_base || i::text);
    end loop;
  end if;

  foreach v_code in array v_candidats loop
    if v_code ~ '^[A-Z0-9]{2,4}$' and not exists (select 1 from public.codes_etablissement c where c.code = v_code) then
      return v_code;
    end if;
  end loop;

  loop
    v_code := '';
    for i in 1..4 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.codes_etablissement c where c.code = v_code);
  end loop;
  return v_code;
end;
$$;
revoke execute on function public.fn_proposer_code_etablissement(text) from public, anon, authenticated;

-- ------------------------------------------------------------------------------------------------ colonne et déclencheur
alter table public.restaurants add column code_etablissement text
  check (code_etablissement is null or code_etablissement ~ '^[A-Z0-9]{2,4}$');
grant select (code_etablissement) on public.restaurants to anon, authenticated;

-- Attribution à la création (code proposé si aucun n'est fourni), inscription au registre, et changement réservé au
-- super administrateur (ou au serveur, clé de service) : l'ancien code est alors retiré, jamais libéré.
create or replace function public.fn_restaurants_code_etablissement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_titulaire uuid;
  v_trouve boolean;
begin
  if tg_op = 'UPDATE' and new.code_etablissement is not distinct from old.code_etablissement then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.code_etablissement is not null then
    if new.code_etablissement is null then
      raise exception 'Le code d''établissement ne s''efface pas' using errcode = '42501';
    end if;
    if auth.uid() is not null and not public.fn_est_admin_systeme(array['super_admin']) then
      raise exception 'Le code d''établissement ne se modifie pas' using errcode = '42501';
    end if;
  end if;

  -- Une attribution à la fois : deux créations simultanées ne proposent pas le même code.
  perform pg_advisory_xact_lock(hashtext('speedfood.codes_etablissement'));

  if new.code_etablissement is null or btrim(new.code_etablissement) = '' then
    new.code_etablissement := public.fn_proposer_code_etablissement(new.nom);
  end if;
  new.code_etablissement := upper(btrim(new.code_etablissement));

  select c.restaurant_id, true into v_titulaire, v_trouve
  from public.codes_etablissement c where c.code = new.code_etablissement;
  if v_trouve then
    -- Déjà au registre : accepté seulement s'il appartient déjà à cet établissement et n'a jamais été retiré.
    if v_titulaire is distinct from new.id
       or exists (select 1 from public.codes_etablissement c where c.code = new.code_etablissement and c.retire_le is not null) then
      raise exception 'Le code d''établissement % est déjà attribué ou retiré', new.code_etablissement using errcode = '23505';
    end if;
  else
    if tg_op = 'UPDATE' and old.code_etablissement is not null then
      update public.codes_etablissement set retire_le = now()
      where code = old.code_etablissement and retire_le is null;
    end if;
    -- À l'insertion, l'établissement n'existe pas encore : la référence au registre est posée après (déclencheur AFTER).
    insert into public.codes_etablissement (code, restaurant_id)
    values (new.code_etablissement, case when tg_op = 'UPDATE' then new.id else null end);
  end if;
  return new;
end;
$$;
revoke execute on function public.fn_restaurants_code_etablissement() from public, anon, authenticated;

create trigger trg_restaurants_code_etablissement
  before insert or update of code_etablissement on public.restaurants
  for each row execute function public.fn_restaurants_code_etablissement();

-- Après l'insertion : rattacher le code du registre au nouvel établissement (la clé étrangère l'exige existant).
create or replace function public.fn_restaurants_code_etablissement_rattacher()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.codes_etablissement set restaurant_id = new.id
  where code = new.code_etablissement and restaurant_id is null and retire_le is null;
  return null;
end;
$$;
revoke execute on function public.fn_restaurants_code_etablissement_rattacher() from public, anon, authenticated;

create trigger trg_restaurants_code_etablissement_rattacher
  after insert on public.restaurants
  for each row execute function public.fn_restaurants_code_etablissement_rattacher();

-- Suppression d'un établissement : son code est retiré (la clé étrangère met restaurant_id à null, le code reste réservé).
-- Exception : un établissement de DÉMONSTRATION (`donnees_demo` ou `demo_lot`) libère son code, sinon chaque chargement
-- puis effacement de la démonstration (60 établissements) consommerait 60 codes pour toujours.
create or replace function public.fn_restaurants_code_etablissement_retirer()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.donnees_demo or old.demo_lot is not null then
    delete from public.codes_etablissement where code = old.code_etablissement and restaurant_id = old.id;
  else
    update public.codes_etablissement set retire_le = now()
    where code = old.code_etablissement and retire_le is null;
  end if;
  return old;
end;
$$;
revoke execute on function public.fn_restaurants_code_etablissement_retirer() from public, anon, authenticated;

create trigger trg_restaurants_code_etablissement_retirer
  before delete on public.restaurants
  for each row execute function public.fn_restaurants_code_etablissement_retirer();

-- Établissements existants : un code chacun, les vrais d'abord (la démonstration ne leur prend pas « MK »), puis par ordre
-- de création (le plus ancien garde le code le plus court). Le déclencheur `trg_restaurants_touch` est suspendu le temps du
-- rattrapage : sans cela, tous les établissements prendraient `mis_a_jour_le = now()` (dates du plan du site faussées).
alter table public.restaurants disable trigger trg_restaurants_touch;
do $$
declare
  r record;
begin
  for r in select id from public.restaurants where code_etablissement is null
           order by (donnees_demo or demo_lot is not null), cree_le, id loop
    -- Le déclencheur propose le code depuis le nom et l'inscrit au registre.
    update public.restaurants set code_etablissement = '' where id = r.id;
  end loop;
end;
$$;
alter table public.restaurants enable trigger trg_restaurants_touch;
alter table public.restaurants alter column code_etablissement set not null;
create unique index restaurants_code_etablissement_unique on public.restaurants (code_etablissement);

-- ------------------------------------------------------------------------------------------------ référence globale
create or replace function public.fn_format_reference_globale(p_cree_le timestamptz, p_code text, p_numero_court integer)
returns text
language sql
immutable
set search_path = public
as $$
  select 'SF-' || to_char((p_cree_le at time zone 'utc')::date, 'YYMMDD') || '-' || p_code || '-'
    || case when p_numero_court < 1000 then lpad(p_numero_court::text, 3, '0') else p_numero_court::text end
$$;

alter table public.orders add column reference_globale text
  check (reference_globale is null or reference_globale ~ '^SF-[0-9]{6}-[A-Z0-9]{2,4}-[0-9]{3,}$');
-- Les droits de lecture de orders sont donnés colonne par colonne (jeton_suivi est caché).
grant select (reference_globale) on public.orders to authenticated;

create or replace function public.fn_attribuer_reference_globale()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  select r.code_etablissement into v_code from public.restaurants r where r.id = new.restaurant_id;
  if v_code is null or new.numero_court is null then
    raise exception 'Référence globale impossible : code d''établissement ou numéro court manquant';
  end if;
  new.reference_globale := public.fn_format_reference_globale(coalesce(new.cree_le, now()), v_code, new.numero_court);
  return new;
end;
$$;
revoke execute on function public.fn_attribuer_reference_globale() from public, anon, authenticated;

create trigger trg_orders_reference_globale
  before insert on public.orders
  for each row execute function public.fn_attribuer_reference_globale();

-- Commandes déjà passées : même calcul, depuis leur numéro court.
update public.orders o
set reference_globale = public.fn_format_reference_globale(o.cree_le, r.code_etablissement, o.numero_court)
from public.restaurants r
where r.id = o.restaurant_id and o.reference_globale is null;

alter table public.orders alter column reference_globale set not null;
-- Unique (code unique + numéro court unique par établissement et par jour) ; sert aussi à la recherche de la console.
create unique index orders_reference_globale_unique on public.orders (reference_globale);

-- Comme le numéro court : imprimée sur les tickets, elle ne change plus après la création.
create or replace function public.fn_figer_reference_globale()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.reference_globale is distinct from old.reference_globale then
    raise exception 'La référence globale d''une commande ne se modifie pas';
  end if;
  return new;
end;
$$;
revoke execute on function public.fn_figer_reference_globale() from public, anon, authenticated;

create trigger trg_orders_figer_reference_globale
  before update of reference_globale on public.orders
  for each row execute function public.fn_figer_reference_globale();
