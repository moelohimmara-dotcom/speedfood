// Réservation réaliste chez les restaurants de démonstration, sur une copie jetable de la base (PGlite en mémoire : toutes les migrations rejouées, fausses données, aucun accès à une vraie base).
// Usage : npm run test:demo-reservations   (prérequis, une fois : cd supabase/rejeu && npm ci)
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
const [CLIENT, CLIENT2, DEMO, REEL, DEMO_REGLE, PLAT, PLAT_REEL] = Array.from({ length: 7 }, (_, i) => uid(i + 1));
await db.exec(`
  insert into auth.users (id, email) values ('${CLIENT}', 'a@test.invalid'), ('${CLIENT2}', 'b@test.invalid');
  insert into menu_categories (nom, ordre) values ('Riz', 1);
  insert into neighborhoods (nom, latitude, longitude) values ('Quartier 1', 9.5, -13.7);
  insert into restaurants (id, nom, categorie_id, quartier_id, publie, accepte_reservation, donnees_demo, reservation_capacite_couverts)
    select r.id::uuid, r.nom, (select id from menu_categories limit 1), (select id from neighborhoods limit 1), true, false, r.demo, r.cap::integer
    from (values ('${DEMO}', 'DEMO', true, null), ('${REEL}', 'REEL', false, null), ('${DEMO_REGLE}', 'REGLE', true, '12')) as r(id, nom, demo, cap);
  insert into menu_items (id, restaurant_id, nom, prix, disponible) values ('${PLAT}', '${DEMO}', 'Riz gras', 30000, true), ('${PLAT_REEL}', '${REEL}', 'Fonio', 30000, true);
  update menu_items set prix_confirme_le = now() - interval '30 days';
`);
const un = async (sql) => (await db.query(sql)).rows[0];
const resto = (id) => un(`select accepte_reservation as ouvert, reservation_capacite_couverts as cap from restaurants where id = '${id}'`);
const prixRecent = async (id) => (await un(`select prix_confirme_le > now() - interval '1 day' as ok from menu_items where id = '${id}'`)).ok;

await db.query("select fn_demo_ouvrir_reservations()");
const demo = await resto(DEMO);
verifier("ouverture : la démonstration accepte les réservations, avec une capacité de 30 à 60 couverts", demo.ouvert === true && demo.cap >= 30 && demo.cap <= 60, JSON.stringify(demo));
verifier("ouverture : une capacité déjà réglée est gardée", (await resto(DEMO_REGLE)).cap === 12);
const reel = await resto(REEL);
verifier("ouverture : le vrai restaurant n'est pas touché", reel.ouvert === false && reel.cap === null, JSON.stringify(reel));
verifier("ouverture : les prix de démonstration sont reconfirmés", (await prixRecent(PLAT)) === true);
verifier("ouverture : les prix du vrai restaurant ne le sont pas", (await prixRecent(PLAT_REEL)) === false);

await db.exec(`update restaurants set accepte_reservation = true where id = '${REEL}'`);
const demain = "date_trunc('day', now()) + interval '1 day 13 hours'";
const creer = async (compte, restaurant, personnes = 2, creneau = demain) =>
  (await un(`select fn_creer_reservation_atomique('${compte}', '${restaurant}', 'Aïssatou', '+224620000000', ${personnes}, ${creneau}, null) as r`)).r;
const idDemo = (await creer(CLIENT, DEMO)).reservation.id;
const idReel = (await creer(CLIENT, REEL, 2, "date_trunc('day', now()) + interval '2 days 13 hours'")).reservation.id;
const idAnnulee = (await creer(CLIENT2, DEMO)).reservation.id;
await db.exec(`update reservations_table set statut = 'annulee_client' where id = '${idAnnulee}'`);
const statut = async (id) => (await un(`select statut from reservations_table where id = '${id}'`)).statut;
const entretenir = async () => (await un("select fn_demo_entretenir_reservations() as r")).r;

let r = await entretenir();
verifier("une demande de moins d'une minute reste en attente", r.confirmees.length === 0 && (await statut(idDemo)) === "demandee", JSON.stringify(r));
await db.exec(`
  alter table reservations_table disable trigger trg_reservations_table_valider;
  update reservations_table set cree_le = now() - interval '3 minutes';
  alter table reservations_table enable trigger trg_reservations_table_valider;
  update menu_items set prix_confirme_le = now() - interval '4 days';
`);
r = await entretenir();
verifier("après une minute, la demande de démonstration est confirmée et signalée", (await statut(idDemo)) === "confirmee" && r.confirmees.length === 1 && r.confirmees[0] === idDemo, JSON.stringify(r));
verifier("la demande chez le vrai restaurant attend le restaurant", (await statut(idReel)) === "demandee");
verifier("une demande annulée par le client le reste", (await statut(idAnnulee)) === "annulee_client");
verifier("l'entretien reconfirme les prix de démonstration de plus de 3 jours, pas ceux du vrai restaurant", (await prixRecent(PLAT)) === true && (await prixRecent(PLAT_REEL)) === false);
r = await entretenir();
verifier("un second passage ne refait rien", r.confirmees.length === 0 && r.prix === 0, JSON.stringify(r));

const complet = await creer(CLIENT2, DEMO_REGLE, 8);
const trop = await creer(CLIENT, DEMO_REGLE, 8, "date_trunc('day', now()) + interval '1 day 13 hours 15 minutes'");
verifier("plus de place : refus, comme chez un vrai restaurant", complet.etat === "creee" && trop.etat === "refus" && trop.code === "CAPACITE", JSON.stringify(trop));

for (const role of ["anon", "authenticated"]) {
  for (const fn of ["fn_demo_ouvrir_reservations", "fn_demo_entretenir_reservations"]) {
    let refuse = false;
    await db.exec(`set role ${role}`);
    try { await db.query(`select ${fn}()`); } catch (e) { refuse = /permission denied/.test(e.message); }
    await db.exec("reset role");
    verifier(`${role} ne peut pas appeler ${fn}`, refuse);
  }
}

console.log(`\n${echecs} échec(s)`);
process.exit(echecs === 0 ? 0 : 1);
