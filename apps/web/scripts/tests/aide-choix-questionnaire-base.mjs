// Aide au choix en questionnaire : poids et nombre de propositions réglables (lot C5e) sur une COPIE jetable de la base (PGlite en mémoire, migrations rejouées, aucun accès à la production).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const racine = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const { PGlite } = await import(
  pathToFileURL(path.join(racine, "..", "..", "supabase", "rejeu", "node_modules", "@electric-sql", "pglite", "dist", "index.js")).href
).catch(() => {
  console.error("PGlite absent : lancez d'abord  cd supabase/rejeu && npm ci");
  process.exit(1);
});

let echecs = 0;
let reussis = 0;
function verifier(nom, ok, detail = "") {
  if (ok) {
    reussis += 1;
    console.log(`OK    ${nom}`);
  } else {
    echecs += 1;
    console.log(`ECHEC ${nom}${detail ? "\n         " + detail : ""}`);
  }
}

// ---------------------------------------------------------------- base jetable, comme Supabase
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

// ---------------------------------------------------------------- réglages du questionnaire (ligne unique de la console)
const ligne = (await db.query("select poids_prix, poids_distance, poids_note, nb_propositions_questionnaire from public.parametres_aide_choix where id")).rows[0];
verifier("valeurs par défaut : prix 3, distance 2, note 2, 3 propositions", ligne && ligne.poids_prix === 3 && ligne.poids_distance === 2 && ligne.poids_note === 2 && ligne.nb_propositions_questionnaire === 3, JSON.stringify(ligne));

async function refuse(nom, sql) {
  try {
    await db.exec(sql);
    verifier(nom, false, "accepté à tort");
  } catch {
    verifier(nom, true);
  }
}
await refuse("poids hors bornes refusé", "update public.parametres_aide_choix set poids_prix = 11 where id");
await refuse("poids négatif refusé", "update public.parametres_aide_choix set poids_note = -1 where id");
await refuse("tous les poids à zéro refusés", "update public.parametres_aide_choix set poids_prix = 0, poids_distance = 0, poids_note = 0 where id");
await refuse("nombre de propositions hors bornes refusé (0)", "update public.parametres_aide_choix set nb_propositions_questionnaire = 0 where id");
await refuse("nombre de propositions hors bornes refusé (6)", "update public.parametres_aide_choix set nb_propositions_questionnaire = 6 where id");
await db.exec("update public.parametres_aide_choix set poids_prix = 0, poids_distance = 0, poids_note = 4, nb_propositions_questionnaire = 5 where id");
verifier("réglage valide accepté (un seul poids non nul, 5 propositions)", true);

try {
  await db.exec(fs.readFileSync(path.join(dossierMigrations, "20261205220000_aide_choix_questionnaire.sql"), "utf8"));
  const apres = (await db.query("select poids_prix, poids_note, nb_propositions_questionnaire from public.parametres_aide_choix where id")).rows[0];
  verifier("migration rejouable sans effacer le réglage de la console", apres.poids_prix === 0 && apres.poids_note === 4 && apres.nb_propositions_questionnaire === 5, JSON.stringify(apres));
} catch (e) {
  verifier("migration rejouable sans effacer le réglage de la console", false, e.message);
}

const droits = await db.query("select has_table_privilege('anon', 'public.parametres_aide_choix', 'select') as anon");
verifier("réglages toujours fermés aux visiteurs anonymes", !droits.rows[0].anon, JSON.stringify(droits.rows[0]));

console.log(`\n${reussis} contrôles réussis, ${echecs} échec(s)`);
process.exit(echecs ? 1 : 0);
