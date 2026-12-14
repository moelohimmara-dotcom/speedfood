// Effacement des coordonnées des réservations échues, sur une copie jetable de la base (PGlite en mémoire : toutes les migrations rejouées, fausses données, aucun accès à une vraie base).
// Usage : npm run test:conservation-reservations   (prérequis, une fois : cd supabase/rejeu && npm ci)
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
const dossierMigrations = path.join(racine, "..", "..", "supabase", "migrations");
const fichiers = fs.readdirSync(dossierMigrations).filter((n) => n.endsWith(".sql")).sort();
for (const f of fichiers) {
  try {
    await db.exec(fs.readFileSync(path.join(dossierMigrations, f), "utf8").replace(/create extension if not exists pgcrypto;?/gi, ""));
  } catch (e) {
    console.log(`ECHEC migration ${f} : ${e.message}`);
    process.exit(1);
  }
}
console.log(`${fichiers.length} migrations rejouées sur la copie jetable\n`);

const CLIENT = "00000000-0000-4000-8000-00000000c111";
const RESTO = "00000000-0000-4000-8000-0000000000a1";
await db.exec(`
  insert into auth.users (id, email) values ('${CLIENT}', 'client@test.invalid');
  insert into menu_categories (nom, ordre) values ('Riz', 1);
  insert into neighborhoods (nom, latitude, longitude) values ('Quartier 1', 9.5, -13.7);
  insert into restaurants (id, nom, categorie_id, quartier_id, publie, accepte_reservation)
    select '${RESTO}', 'RESTO', (select id from menu_categories limit 1), (select id from neighborhoods limit 1), true, true;
`);

// Les réservations du passé ne peuvent pas être créées normalement (gardes) : elles sont posées directement, gardes suspendues.
await db.exec("alter table reservations_table disable trigger user");
async function poser(nom, statut, jours) {
  const motif = ["refusee", "annulee_restaurant"].includes(statut) ? "'Complet'" : "null";
  await db.exec(`insert into reservations_table (restaurant_id, client_user_id, nom_client, telephone, nb_personnes, creneau, note, statut, motif_refus, traitee_le, cree_le, mis_a_jour_le)
    values ('${RESTO}', '${CLIENT}', '${nom}', '+224620000001', 2, now() - interval '${jours} days', 'allergie', '${statut}', ${motif},
            ${statut === "demandee" ? "null" : `now() - interval '${jours} days'`}, now() - interval '${jours + 1} days', now() - interval '${jours} days')`);
}
await poser("Honoree ancienne", "honoree", 91);
await poser("Refusee ancienne", "refusee", 120);
await poser("Honoree recente", "honoree", 89);
await poser("Oubliee ancienne", "demandee", 31);
await poser("Oubliee recente", "confirmee", 29);
await poser("A venir", "confirmee", -10);
await db.exec("alter table reservations_table enable trigger user");

const lire = async () => (await db.query("select nom_client, telephone, note, statut, motif_refus, mis_a_jour_le from reservations_table order by creneau, statut")).rows;
const passer = async () => (await db.query("select fn_anonymiser_donnees() as r")).rows[0].r;

const avant = await lire();
const resultat = await passer();
const apres = await lire();
const effacees = apres.filter((r) => r.nom_client === "Client");
verifier("trois réservations échues sont effacées", effacees.length === 3, JSON.stringify(apres.map((r) => r.nom_client)));
verifier("nom, numéro et note effacés", effacees.every((r) => r.telephone === "+224600000000" && r.note === null));
verifier("les récentes et les à venir sont intactes", ["Honoree recente", "Oubliee recente", "A venir"].every((n) => apres.some((r) => r.nom_client === n && r.note === "allergie")));
verifier("statut, motif et date de mise à jour conservés", apres.every((r, i) => r.statut === avant[i].statut && r.motif_refus === avant[i].motif_refus && String(r.mis_a_jour_le) === String(avant[i].mis_a_jour_le)));
verifier("le compte rendu les compte", resultat.reservations_anonymisees === 3, JSON.stringify(resultat));
verifier("un second passage ne retraite rien", (await passer()).reservations_anonymisees === 0);

async function refuse(sql) {
  try {
    await db.exec(sql);
    return false;
  } catch {
    return true;
  }
}
verifier("le nom reste figé en dehors de l'effacement", await refuse("update reservations_table set nom_client = 'Autre' where nom_client = 'A venir'"));
verifier("on ne peut pas glisser un autre numéro sous couvert d'effacement", await refuse("update reservations_table set nom_client = 'Client', telephone = '+224621111111', note = null, anonymise_le = now() where nom_client = 'A venir'"));
await db.exec(`select set_config('request.jwt.claim.sub', '${CLIENT}', false)`);
verifier("un compte connecté ne peut pas effacer lui-même", await refuse("update reservations_table set nom_client = 'Client', telephone = '+224600000000', note = null, anonymise_le = now() where nom_client = 'A venir'"));

console.log(echecs ? `\n${echecs} échec(s)` : "\nEffacement des réservations vérifié.");
process.exit(echecs ? 1 : 0);
