// Formats de plats et réglages du comparateur (lot C4b) sur une COPIE jetable de la base (PGlite en mémoire, migrations rejouées, aucun accès à la production).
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

// ---------------------------------------------------------------- formats de plats (lot C4b)
// Copie de menu_items avec ses contraintes de vérification, sans NOT NULL ni clés étrangères : on n'éprouve que les règles du format.
await db.exec(`
  create temp table plats (like public.menu_items including constraints including defaults);
  do $$ declare c record; begin
    for c in select column_name from information_schema.columns where table_schema like 'pg_temp%' and table_name = 'plats' and is_nullable = 'NO' loop
      execute format('alter table plats alter column %I drop not null', c.column_name);
    end loop;
  end $$;
`);
async function accepte(format, quantite) {
  try {
    await db.query("insert into plats (format, format_quantite) values ($1, $2)", [format, quantite]);
    return true;
  } catch {
    return false;
  }
}
verifier("sans format ni quantité : accepté", await accepte(null, null));
verifier("demi sans quantité : accepté", await accepte("demi", null));
verifier("pièce sans quantité : accepté", await accepte("piece", null));
verifier("poids 500 g : accepté", await accepte("poids", 500));
verifier("volume 150 cl : accepté", await accepte("volume", 150));
verifier("poids sans quantité : refusé", !(await accepte("poids", null)));
verifier("demi avec quantité : refusé", !(await accepte("demi", 2)));
verifier("quantité sans format : refusée", !(await accepte(null, 500)));
verifier("format inconnu : refusé", !(await accepte("barquette", null)));
verifier("quantité nulle : refusée", !(await accepte("poids", 0)));
verifier("quantité au-delà de 100 000 : refusée", !(await accepte("poids", 100001)));

// ---------------------------------------------------------------- réglages du comparateur
const p = await db.query("select comparateur_min_prix, comparateur_min_adresses, comparateur_ecart_permille from public.parametres_application where id");
verifier("réglages par défaut : 5 prix, 3 adresses, 100 ‰", JSON.stringify(p.rows) === JSON.stringify([{ comparateur_min_prix: 5, comparateur_min_adresses: 3, comparateur_ecart_permille: 100 }]), JSON.stringify(p.rows));
async function reglage(colonne, valeur) {
  try {
    await db.query(`update public.parametres_application set ${colonne} = $1 where id`, [valeur]);
    return true;
  } catch {
    return false;
  }
}
verifier("min_prix 1 : refusé (une médiane d'un seul prix n'en est pas une)", !(await reglage("comparateur_min_prix", 1)));
verifier("min_adresses 1 : refusé", !(await reglage("comparateur_min_adresses", 1)));
verifier("écart 10 ‰ : refusé (trop fin)", !(await reglage("comparateur_ecart_permille", 10)));
verifier("écart 150 ‰ : accepté", await reglage("comparateur_ecart_permille", 150));

// ---------------------------------------------------------------- rejeu idempotent
try {
  await db.exec(fs.readFileSync(path.join(dossierMigrations, "20261205190000_formats_plats.sql"), "utf8"));
  verifier("migration rejouable sans erreur", true);
} catch (e) {
  verifier("migration rejouable sans erreur", false, e.message);
}

console.log(`\n${reussis} contrôles réussis, ${echecs} échec(s)`);
process.exit(echecs ? 1 : 0);
