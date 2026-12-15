// Carnet du jour (lot 3) : saisies du restaurant (téléphone, passage), sur une copie jetable de la base (PGlite en mémoire, fausses données).
// Usage : npm run test:carnet   (prérequis, une fois : cd supabase/rejeu && npm ci)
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
const [MEMBRE, CLIENT, RESTO] = [uid(1), uid(2), uid(3)];
await db.exec(`
  insert into auth.users (id, email) values ('${MEMBRE}', 'm@test.invalid'), ('${CLIENT}', 'c@test.invalid');
  insert into menu_categories (nom, ordre) values ('Riz', 1);
  insert into neighborhoods (nom, latitude, longitude) values ('Quartier 1', 9.5, -13.7);
  insert into restaurants (id, nom, categorie_id, quartier_id, publie, accepte_reservation, reservation_capacite_couverts)
    select '${RESTO}', 'RESTO', (select id from menu_categories limit 1), (select id from neighborhoods limit 1), true, false, 10;
  insert into restaurant_memberships (restaurant_id, utilisateur_id, role) values ('${RESTO}', '${MEMBRE}', 'owner');
`);
const un = async (sql) => (await db.query(sql)).rows[0];
const quart = "to_timestamp(floor(extract(epoch from now()) / 900) * 900)";
const demain = "date_trunc('day', now()) + interval '1 day 13 hours'";
const texte = (v) => (v === null ? "null" : `'${v}'`);
const saisir = async ({ origine = "telephone", tel = "+224620000000", n = 2, creneau = demain }) =>
  (await un(`select fn_creer_reservation_saisie('${RESTO}', '${MEMBRE}', '${origine}', 'Mamadou', ${texte(tel)}, ${n}, ${creneau}, null) as r`)).r;
const ligne = (id) => un(`select statut, origine, telephone, client_user_id, traitee_le is not null as traitee, traitee_par from reservations_table where id = '${id}'`);

const appel = await saisir({});
const a = appel.etat === "creee" ? await ligne(appel.id) : null;
verifier("appel : enregistré, confirmé d'office, au nom du membre, même si la réservation en ligne est fermée", a?.statut === "confirmee" && a.origine === "telephone" && a.traitee && a.traitee_par === MEMBRE && a.client_user_id === null, JSON.stringify(appel));
const passage = await saisir({ origine: "passage", tel: null, creneau: quart });
verifier("passage : téléphone facultatif, à l'heure qu'il est", passage.etat === "creee" && (await ligne(passage.id)).telephone === null, JSON.stringify(passage));
let r = await saisir({ tel: null });
verifier("appel sans téléphone : refusé", r.etat === "refus" && r.code === "TELEPHONE", JSON.stringify(r));
r = await saisir({ origine: "en_ligne" });
verifier("la saisie ne peut pas se faire passer pour une demande en ligne", r.etat === "refus" && r.code === "ORIGINE", JSON.stringify(r));
r = await saisir({ creneau: "now() - interval '2 days'" });
verifier("créneau trop ancien : refusé", r.etat === "refus" && r.code === "CRENEAU", JSON.stringify(r));
r = await saisir({ n: 9 });
verifier("les saisies comptent dans la capacité", r.etat === "refus" && r.code === "CAPACITE", JSON.stringify(r));
for (let i = 1; i <= 3; i++) r = await saisir({ creneau: `${demain} + interval '${i} days'` });
verifier("la limite de 3 réservations par compte ne concerne pas les saisies", r.etat === "creee", JSON.stringify(r));

const interdit = async (sql) => { try { await db.exec(sql); return false; } catch { return true; } };
verifier("l'origine est figée", await interdit(`update reservations_table set origine = 'en_ligne' where id = '${appel.id}'`));
verifier("une demande en ligne ne peut pas naître confirmée", await interdit(`insert into reservations_table (restaurant_id, client_user_id, nom_client, telephone, nb_personnes, creneau, statut, traitee_le) values ('${RESTO}', '${CLIENT}', 'Aïssatou', '+224620000000', 2, ${demain}, 'confirmee', now())`));
verifier("une demande en ligne garde son téléphone obligatoire", await interdit(`insert into reservations_table (restaurant_id, client_user_id, nom_client, telephone, nb_personnes, creneau) values ('${RESTO}', '${CLIENT}', 'Aïssatou', null, 2, ${demain})`));
const colonne = await un("select has_column_privilege('authenticated','public.reservations_table','origine','select') as lire, has_table_privilege('authenticated','public.reservations_table','insert') as ecrire");
verifier("un compte connecté lit l'origine et n'insère rien", colonne.lire === true && colonne.ecrire === false, JSON.stringify(colonne));
for (const role of ["anon", "authenticated"]) {
  await db.exec(`set role ${role}`);
  let refuse = false;
  try { await saisir({}); } catch (e) { refuse = /permission denied/.test(e.message); }
  await db.exec("reset role");
  verifier(`${role} ne peut pas appeler la fonction de saisie`, refuse);
}

console.log(`\n${echecs} échec(s)`);
process.exit(echecs === 0 ? 0 : 1);
