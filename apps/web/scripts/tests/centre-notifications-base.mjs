// Centre de notifications du client (lot C5b) sur une COPIE jetable de la base (PGlite en mémoire, migrations rejouées, aucun accès à la production).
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

// ---------------------------------------------------------------- règles d'une ligne (copie sans NOT NULL ni clés étrangères)
await db.exec(`
  create temp table notifs (like public.client_notifications including constraints);
  do $$ declare c record; begin
    for c in select column_name from information_schema.columns where table_schema like 'pg_temp%' and table_name = 'notifs' and is_nullable = 'NO' loop
      execute format('alter table notifs alter column %I drop not null', c.column_name);
    end loop;
  end $$;
`);
const C = "00000000-0000-4000-8000-0000000000c1";
const R = "00000000-0000-4000-8000-0000000000a1";
async function accepte(type, order, reservation) {
  try {
    await db.query("insert into notifs (type, order_id, reservation_id) values ($1, $2, $3)", [type, order, reservation]);
    return true;
  } catch {
    return false;
  }
}
verifier("commande acceptée sur une commande : acceptée", await accepte("acceptee", C, null));
verifier("réponse confirmée sur une réservation : acceptée", await accepte("reservation_confirmee", null, R));
verifier("réservation annulée par l'établissement : acceptée", await accepte("reservation_annulee", null, R));
verifier("commande ET réservation : refusée", !(await accepte("acceptee", C, R)));
verifier("type de réservation sur une commande : refusé", !(await accepte("reservation_confirmee", C, null)));
verifier("type de commande sur une réservation : refusé", !(await accepte("prete", null, R)));
verifier("type inconnu : refusé", !(await accepte("promotion", C, null)));
verifier("réservation sans réservation : refusée", !(await accepte("reservation_refusee", null, null)));
verifier("commande sans commande : refusée", !(await accepte("acceptee", null, null)));

const index = await db.query("select indexname from pg_indexes where tablename = 'client_notifications' order by 1");
const noms = index.rows.map((r) => r.indexname);
verifier("index : une réponse par réservation et par type, lecture du centre", noms.includes("client_notifications_une_par_reponse_uq") && noms.includes("client_notifications_centre_idx"), noms.join(", "));
const colonnes = await db.query("select column_name from information_schema.columns where table_schema = 'public' and table_name = 'client_notifications' and column_name in ('vue_le', 'reservation_id') order by 1");
verifier("colonnes vue_le et reservation_id présentes", colonnes.rows.map((r) => r.column_name).join(",") === "reservation_id,vue_le");
const politiques = await db.query("select policyname, cmd, roles::text from pg_policies where tablename = 'client_notifications'");
verifier("lecture : toujours la seule politique du propriétaire (select, authenticated)", politiques.rows.length === 1 && politiques.rows[0].cmd === "SELECT" && politiques.rows[0].roles.includes("authenticated"), JSON.stringify(politiques.rows));

try {
  await db.exec(fs.readFileSync(path.join(dossierMigrations, "20261205200000_centre_notifications.sql"), "utf8"));
  verifier("migration rejouable sans erreur", true);
} catch (e) {
  verifier("migration rejouable sans erreur", false, e.message);
}

console.log(`\n${reussis} contrôles réussis, ${echecs} échec(s)`);
process.exit(echecs ? 1 : 0);
