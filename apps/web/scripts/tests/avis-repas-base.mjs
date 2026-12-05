// Avis : portion et prix conformes (lot C5d) sur une COPIE jetable de la base (PGlite en mémoire, migrations rejouées, aucun accès à la production).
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

// ---------------------------------------------------------------- règles d'un avis (copie sans NOT NULL ni clés étrangères)
await db.exec(`
  create temp table avis_t (like public.avis including constraints);
  do $$ declare c record; begin
    for c in select column_name from information_schema.columns where table_schema like 'pg_temp%' and table_name = 'avis_t' and is_nullable = 'NO' loop
      execute format('alter table avis_t alter column %I drop not null', c.column_name);
    end loop;
  end $$;
`);
async function accepte(auteur, cible, portion, prix) {
  try {
    await db.query("insert into avis_t (auteur, cible, portion_conforme, prix_conforme, livreur_id) values ($1, $2, $3, $4, $5)", [auteur, cible, portion, prix, cible === "livreur" ? "00000000-0000-4000-8000-0000000000b1" : null]);
    return true;
  } catch {
    return false;
  }
}
verifier("client sur établissement, réponses complètes : accepté", await accepte("client", "restaurant", "oui", "non"));
verifier("client sur établissement, « je ne sais pas » : accepté", await accepte("client", "restaurant", "ne_sait_pas", null));
verifier("client sur établissement, sans réponse : accepté", await accepte("client", "restaurant", null, null));
verifier("client sur livreur, sans réponse : accepté", await accepte("client", "livreur", null, null));
verifier("client sur livreur avec réponse : refusé", !(await accepte("client", "livreur", "oui", null)));
verifier("portion inconnue : refusée", !(await accepte("client", "restaurant", "peut_etre", null)));
verifier("prix « je ne sais pas » : refusé", !(await accepte("client", "restaurant", null, "ne_sait_pas")));

const droits = await db.query(
  "select has_column_privilege('authenticated', 'public.avis', 'portion_conforme', 'select') as portion, has_column_privilege('authenticated', 'public.avis', 'prix_conforme', 'select') as prix, has_column_privilege('anon', 'public.avis', 'portion_conforme', 'select') as anon"
);
verifier("réponses lisibles par le serveur seulement (aucun droit pour les comptes connectés ni anonymes)", !droits.rows[0].portion && !droits.rows[0].prix && !droits.rows[0].anon, JSON.stringify(droits.rows[0]));

try {
  await db.exec(fs.readFileSync(path.join(dossierMigrations, "20261205210000_avis_portion_prix.sql"), "utf8"));
  verifier("migration rejouable sans erreur", true);
} catch (e) {
  verifier("migration rejouable sans erreur", false, e.message);
}

console.log(`\n${reussis} contrôles réussis, ${echecs} échec(s)`);
process.exit(echecs ? 1 : 0);
