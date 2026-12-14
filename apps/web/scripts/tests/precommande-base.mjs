// Précommande à la réservation (SF-PIVOT-003, lot 2), sur une copie jetable de la base (PGlite en mémoire : toutes les migrations rejouées, fausses données, aucun accès à une vraie base).
// Usage : npm run test:precommande   (prérequis, une fois : cd supabase/rejeu && npm ci)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const racine = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const depot = path.join(racine, "..", "..");
const { PGlite } = await import(pathToFileURL(path.join(depot, "supabase", "rejeu", "node_modules", "@electric-sql", "pglite", "dist", "index.js")).href);

let echecs = 0;
const verifier = (nom, ok, detail = "") => {
  if (!ok) echecs += 1;
  console.log(`${ok ? "OK   " : "ECHEC"} ${nom}${ok || !detail ? "" : "\n         " + detail}`);
};

const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid, status text);
  create schema storage;
  create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
  grant usage on schema public, auth to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`);
const dossier = path.join(depot, "supabase", "migrations");
const fichiers = fs.readdirSync(dossier).filter((n) => n.endsWith(".sql")).sort();
for (const f of fichiers) {
  try {
    await db.exec(fs.readFileSync(path.join(dossier, f), "utf8").replace(/create extension if not exists pgcrypto;?/gi, ""));
  } catch (e) {
    console.log(`ECHEC migration ${f} : ${e.message}`);
    process.exit(1);
  }
}
console.log(`${fichiers.length} migrations rejouées sur la copie jetable\n`);

const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [CLIENT, CLIENT2, RESTO, AUTRE, POULET, JUS, ARCHIVE, EPUISE, VIEUX, ETRANGER, PIMENT, OPTION_JUS] = Array.from({ length: 12 }, (_, i) => uid(i + 1));

await db.exec(`
  insert into auth.users (id, email) values ('${CLIENT}', 'a@test.invalid'), ('${CLIENT2}', 'b@test.invalid');
  insert into menu_categories (nom, ordre) values ('Riz', 1);
  insert into neighborhoods (nom, latitude, longitude) values ('Quartier 1', 9.5, -13.7);
  insert into restaurants (id, nom, categorie_id, quartier_id, publie, accepte_reservation)
    select r.id::uuid, r.nom, (select id from menu_categories limit 1), (select id from neighborhoods limit 1), true, true
    from (values ('${RESTO}', 'RESTO'), ('${AUTRE}', 'AUTRE')) as r(id, nom);
  insert into menu_items (id, restaurant_id, nom, prix, prix_promo, disponible, archive_le) values
    ('${POULET}', '${RESTO}', 'Poulet braisé', 50000, 45000, true, null),
    ('${JUS}', '${RESTO}', 'Jus de bissap', 10000, null, true, null),
    ('${ARCHIVE}', '${RESTO}', 'Ancien plat', 1000, null, true, now()),
    ('${EPUISE}', '${RESTO}', 'Plat épuisé', 1000, null, false, null),
    ('${VIEUX}', '${RESTO}', 'Prix ancien', 1000, null, true, null),
    ('${ETRANGER}', '${AUTRE}', 'Plat d''ailleurs', 1000, null, true, null);
  insert into menu_item_options (id, menu_item_id, nom, prix) values ('${PIMENT}', '${POULET}', 'Piment', 2000), ('${OPTION_JUS}', '${JUS}', 'Glaçons', 0);
  update menu_items set prix_confirme_le = now() - interval '8 days' where id = '${VIEUX}';
`);

// Créneau valable : après-demain à 19:00 (heure de Conakry = UTC).
const creneau = (jours, heure = "19:00") => {
  const d = new Date(Date.now() + jours * 86400000);
  return `${d.toISOString().slice(0, 10)}T${heure}:00Z`;
};
const creer = async (client, quand, plats) =>
  (await db.query("select fn_creer_reservation_avec_plats($1::uuid, $2::uuid, $3, $4, $5::integer, $6::timestamptz, $7, $8::jsonb) as r",
    [client, RESTO, "Awa", "+224620000001", 2, quand, null, JSON.stringify(plats)])).rows[0].r;
const compter = async (table) => Number((await db.query(`select count(*) as n from ${table}`)).rows[0].n);
const ligne = (menuItemId, quantite = 1, optionIds = []) => ({ menuItemId, quantite, optionIds });

// Refus : rien n'est écrit, ni réservation ni plat.
for (const [nom, plats] of [
  ["plat d'un autre restaurant", [ligne(ETRANGER)]],
  ["plat retiré de la carte", [ligne(ARCHIVE)]],
  ["plat épuisé", [ligne(EPUISE)]],
  ["prix non reconfirmé depuis plus de 7 jours", [ligne(VIEUX)]],
  ["supplément d'un autre plat", [ligne(POULET, 1, [OPTION_JUS])]],
  ["quantité nulle", [ligne(POULET, 0)]],
  ["quantité démesurée", [ligne(POULET, 21)]],
  ["plus de 20 lignes", Array.from({ length: 21 }, () => ligne(JUS))],
]) {
  const r = await creer(CLIENT, creneau(2), [ligne(JUS), ...plats].slice(nom === "plus de 20 lignes" ? 1 : 0));
  verifier(`refus : ${nom}`, r.etat === "refus" && r.code === "PLAT_INDISPONIBLE", JSON.stringify(r));
}
verifier("aucun refus n'a écrit quoi que ce soit", (await compter("reservations_table")) === 0 && (await compter("reservation_plats")) === 0);

// Création : prix et noms venant de la base, figés.
const demande = [ligne(POULET, 2, [PIMENT]), ligne(JUS, 3)];
const cree = await creer(CLIENT, creneau(2), demande);
verifier("la réservation est créée avec ses plats", cree.etat === "creee" && (await compter("reservation_plats")) === 2, JSON.stringify(cree));
const lire = async () => (await db.query("select nom, prix_unitaire_gnf, quantite, options from reservation_plats order by position")).rows;
let plats = await lire();
verifier("prix promo et suppléments calculés par la base", plats[0]?.nom === "Poulet braisé" && plats[0].prix_unitaire_gnf === 47000 && plats[0].quantite === 2 && plats[0].options[0]?.nom === "Piment" && plats[1]?.prix_unitaire_gnf === 10000, JSON.stringify(plats));
await db.exec(`update menu_items set nom = 'Autre nom', prix = 90000, prix_promo = null where id = '${POULET}'`);
plats = await lire();
verifier("un changement de carte ne modifie pas la demande", plats[0].nom === "Poulet braisé" && plats[0].prix_unitaire_gnf === 47000);

// Rejeu : la même demande ne double rien, même si la carte a changé ; des plats différents sont refusés.
const rejeu = await creer(CLIENT, creneau(2), demande);
verifier("la même demande rejouée renvoie la réservation", rejeu.etat === "rejeu" && (await compter("reservation_plats")) === 2, JSON.stringify(rejeu));
const autre = await creer(CLIENT, creneau(2), [ligne(JUS, 1)]);
verifier("le même créneau avec d'autres plats est refusé", autre.etat === "refus" && autre.code === "DOUBLON", JSON.stringify(autre));

// Les refus de la réservation elle-même passent tels quels, sans plat écrit.
const tard = await creer(CLIENT2, creneau(90), [ligne(JUS)]);
verifier("un créneau trop lointain reste refusé", tard.etat === "refus" && tard.code === "FENETRE_LOIN" && (await compter("reservation_plats")) === 2, JSON.stringify(tard));

const droits = (await db.query(`select
  has_table_privilege('anon', 'reservation_plats', 'select') as a, has_table_privilege('authenticated', 'reservation_plats', 'select') as c,
  has_table_privilege('authenticated', 'reservation_plats', 'insert') as i,
  has_function_privilege('authenticated', 'fn_creer_reservation_avec_plats(uuid,uuid,text,text,integer,timestamptz,text,jsonb,uuid)', 'execute') as f,
  (select relrowsecurity from pg_class where relname = 'reservation_plats') as rls`)).rows[0];
verifier("aucun compte n'accède à la table ni à la fonction ; règles d'accès actives", !droits.a && !droits.c && !droits.i && !droits.f && droits.rls === true, JSON.stringify(droits));
await db.exec("delete from reservation_plats where false");
let fige = false;
try { await db.exec("update reservation_plats set prix_unitaire_gnf = 1"); } catch { fige = true; }
verifier("une ligne de précommande ne se modifie pas", fige);

console.log(echecs === 0 ? "\nPrécommande vérifiée." : `\n${echecs} échec(s).`);
process.exit(echecs === 0 ? 0 : 1);
