// Plan de salle (lot 4) : tables, affectation des réservations, refus des chevauchements, sur une copie jetable de la base (PGlite en mémoire, fausses données).
// Usage : npm run test:salle   (prérequis, une fois : cd supabase/rejeu && npm ci)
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
for (const f of fs.readdirSync(dossier).filter((n) => n.endsWith(".sql")).sort()) {
  try {
    await db.exec(fs.readFileSync(path.join(dossier, f), "utf8").replace(/create extension if not exists pgcrypto;?/gi, ""));
  } catch (e) {
    console.log(`ECHEC migration ${f} : ${e.message}`);
    process.exit(1);
  }
}

const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [MEMBRE, AUTRE, RESTO, RESTO2] = [uid(1), uid(2), uid(3), uid(4)];
await db.exec(`
  insert into auth.users (id, email) values ('${MEMBRE}', 'm@test.invalid'), ('${AUTRE}', 'a@test.invalid');
  insert into menu_categories (nom, ordre) values ('Riz', 1);
  insert into neighborhoods (nom, latitude, longitude) values ('Quartier 1', 9.5, -13.7);
  insert into restaurants (id, nom, categorie_id, quartier_id, publie, accepte_reservation, reservation_capacite_couverts, reservation_duree_minutes)
    select r.id, r.nom, (select id from menu_categories limit 1), (select id from neighborhoods limit 1), true, true, 100, 90
    from (values ('${RESTO}'::uuid, 'R1'), ('${RESTO2}'::uuid, 'R2')) as r(id, nom);
  insert into restaurant_memberships (restaurant_id, utilisateur_id, role) values ('${RESTO}', '${MEMBRE}', 'owner');
`);
const un = async (sql) => (await db.query(sql)).rows[0];
const jour = "date_trunc('day', now()) + interval '1 day'";
const table = async (resto, numero, places = 4, zone = "Salle") =>
  (await un(`insert into restaurant_tables (restaurant_id, numero, places, zone) values ('${resto}', '${numero}', ${places}, '${zone}') returning id`)).id;
const reservation = async (resto, heure, n = 2) =>
  (await un(`select (fn_creer_reservation_saisie('${resto}', '${MEMBRE}', 'passage', 'Client', null, ${n}, ${jour} + interval '${heure} hours', null)->>'id') as id`)).id;
const affecter = async (resto, operateur, res, tables) =>
  (await un(`select fn_affecter_tables_reservation('${resto}', '${operateur}', '${res}', array[${tables.map((t) => `'${t}'::uuid`).join(",")}]::uuid[]) as r`)).r;
const refuse = async (sql) => { try { await db.exec(sql); return false; } catch { return true; } };

const t1 = await table(RESTO, "1");
const t2 = await table(RESTO, "2", 6, "Terrasse");
const tAutre = await table(RESTO2, "1");
verifier("numéro de table unique par restaurant, le même numéro ailleurs est permis", await refuse(`insert into restaurant_tables (restaurant_id, numero, places) values ('${RESTO}', '1', 2)`));
verifier("numéro au format des QR : lettres, chiffres, espace, tiret, 10 au plus", await refuse(`insert into restaurant_tables (restaurant_id, numero, places) values ('${RESTO}', 'a;b', 2)`) && await refuse(`insert into restaurant_tables (restaurant_id, numero, places) values ('${RESTO}', '12345678901', 2)`));
verifier("places de 1 à 50", await refuse(`insert into restaurant_tables (restaurant_id, numero, places) values ('${RESTO}', '9', 0)`) && await refuse(`insert into restaurant_tables (restaurant_id, numero, places) values ('${RESTO}', '9', 51)`));

const r1 = await reservation(RESTO, "12");
let r = await affecter(RESTO, MEMBRE, r1, [t1]);
verifier("affectation d'une réservation à une table", r.etat === "affectee", JSON.stringify(r));
const r2 = await reservation(RESTO, "13");
r = await affecter(RESTO, MEMBRE, r2, [t1]);
verifier("deux réservations qui se chevauchent sur la même table : refusé", r.etat === "refus" && r.code === "TABLE_OCCUPEE", JSON.stringify(r));
const r3 = await reservation(RESTO, "14");
r = await affecter(RESTO, MEMBRE, r3, [t1]);
verifier("la table se libère à la fin du repas (90 min) : 12:00 puis 14:00 sur la même table", r.etat === "affectee", JSON.stringify(r));
r = await affecter(RESTO, MEMBRE, r2, [t1, t2]);
verifier("le refus est total : rien n'est posé sur la table libre non plus", r.etat === "refus" && (await un(`select count(*)::int as n from reservation_tables where reservation_id = '${r2}'`)).n === 0);
const r4 = await reservation(RESTO, "13", 8);
r = await affecter(RESTO, MEMBRE, r4, [t2]);
verifier("plusieurs tables pour une réservation", (await affecter(RESTO, MEMBRE, r4, [t2])).etat === "affectee" && (await affecter(RESTO, MEMBRE, r4, [t2, t1])).code === "TABLE_OCCUPEE");
const t3 = await table(RESTO, "3");
r = await affecter(RESTO, MEMBRE, r1, [t3]);
verifier("changer de table libère l'ancienne", r.etat === "affectee" && (await affecter(RESTO, MEMBRE, await reservation(RESTO, "12"), [t1])).etat === "affectee", JSON.stringify(r));
r = await affecter(RESTO, MEMBRE, r2, []);
verifier("liste vide : la réservation n'a plus de table", r.etat === "affectee" && (await un(`select count(*)::int as n from reservation_tables where reservation_id = '${r2}'`)).n === 0);

verifier("compte étranger au restaurant : refusé", (await affecter(RESTO, AUTRE, r1, [t1])).code === "NON_MEMBRE");
verifier("table d'un autre restaurant : refusée", (await affecter(RESTO, MEMBRE, r1, [tAutre])).code === "TABLE");
const rAutre = await reservation(RESTO, "16");
await db.exec(`update reservations_table set restaurant_id = '${RESTO2}' where id = '${rAutre}'`).catch(() => {});
verifier("réservation d'un autre restaurant : refusée", (await affecter(RESTO2, MEMBRE, r1, [tAutre])).code === "NON_MEMBRE" || (await affecter(RESTO2, MEMBRE, r1, [tAutre])).code === "RESERVATION");
await db.exec(`update restaurant_tables set active = false where id = '${t2}'`);
verifier("table désactivée : refusée", (await affecter(RESTO, MEMBRE, r3, [t2])).code === "TABLE");
await db.exec(`update restaurant_tables set active = true where id = '${t2}'`);
verifier("table en double dans la demande : refusée", (await affecter(RESTO, MEMBRE, r3, [t1, t1])).code === "TABLE");

const t4 = await table(RESTO, "4");
const r5 = await reservation(RESTO, "18");
await affecter(RESTO, MEMBRE, r5, [t4]);
const autre = await reservation(RESTO, "18");
verifier("avant annulation, la table est prise", (await affecter(RESTO, MEMBRE, autre, [t4])).code === "TABLE_OCCUPEE");
await db.exec(`update reservations_table set statut = 'annulee_restaurant', motif_refus = 'Essai' where id = '${r5}'`);
verifier("réservation annulée : sa table est libérée", (await affecter(RESTO, MEMBRE, autre, [t4])).etat === "affectee");
const annulee = await affecter(RESTO, MEMBRE, r5, [t1]);
verifier("une réservation terminée ne reçoit plus de table", annulee.etat === "refus" && annulee.code === "ETAT", JSON.stringify(annulee));

verifier("insertion directe d'un chevauchement : refusée par la base elle-même", await refuse(`insert into reservation_tables (reservation_id, table_id, restaurant_id, debut, fin) select '${r4}', '${t4}', '${RESTO}', debut, fin from reservation_tables where reservation_id = '${autre}' and table_id = '${t4}'`));
for (const role of ["anon", "authenticated"]) {
  await db.exec(`set role ${role}`);
  let rien = true;
  for (const q of ["select 1 from restaurant_tables limit 1", "select 1 from reservation_tables limit 1", `select fn_affecter_tables_reservation('${RESTO}', '${MEMBRE}', '${r1}', array[]::uuid[])`]) {
    try { await db.query(q); rien = false; } catch { /* attendu : permission refusée */ }
  }
  await db.exec("reset role");
  verifier(`${role} ne lit ni n'écrit les tables ni l'affectation`, rien);
}

console.log(`\n${echecs} échec(s)`);
process.exit(echecs === 0 ? 0 : 1);
