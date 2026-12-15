// Fichier clients (lot 5) : vue par restaurant, notes, cloisonnement, effacement, sur une copie jetable de la base (PGlite en mémoire, fausses données).
// Usage : npm run test:fichier-clients   (prérequis, une fois : cd supabase/rejeu && npm ci)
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
const A = "+224620000001";
const B = "+224620000002";
const D = "+224620000004";
await db.exec("set session_replication_role = replica");
const poser = async (resto, tel, nom, statut, jours, plats = []) => {
  const motif = statut === "refusee" ? "'complet'" : "null";
  const id = (await db.query(`insert into reservations_table (restaurant_id, nom_client, telephone, nb_personnes, creneau, statut, motif_refus, traitee_le, cree_le, mis_a_jour_le)
    values ('${resto}', '${nom}', '${tel}', 2, now() - interval '${jours} days', '${statut}', ${motif}, ${statut === "demandee" ? "null" : "now()"}, now() - interval '${jours + 1} days', now() - interval '${jours} days') returning id`)).rows[0].id;
  let position = 0;
  for (const [pnom, q] of plats) await db.exec(`insert into reservation_plats (reservation_id, nom, prix_unitaire_gnf, quantite, position) values ('${id}', '${pnom}', 5000, ${q}, ${position++})`);
  return id;
};
await poser(RESTO, A, "Aminata", "honoree", 10, [["Riz gras", 2], ["Poisson", 1]]);
await poser(RESTO, A, "Aminata D.", "honoree", 20, [["Riz gras", 1]]);
await poser(RESTO, A, "Aminata", "non_honoree", 5);
await poser(RESTO, A, "Aminata", "confirmee", -1);
await poser(RESTO, B, "Boubacar", "refusee", 3);
await poser(RESTO, D, "Dalanda", "annulee_client", 4);
await db.exec(`insert into reservations_table (restaurant_id, nom_client, telephone, nb_personnes, creneau, statut, traitee_le, origine) values ('${RESTO}', 'Client', null, 2, now() - interval '2 days', 'honoree', now(), 'passage')`);
await poser(RESTO2, A, "Aminata chez R2", "honoree", 7, [["Brochettes", 4]]);
await db.exec("set session_replication_role = origin");

const un = async (sql) => (await db.query(sql)).rows[0];
const fichier = async (resto, operateur) => (await un(`select fn_fichier_clients('${resto}', '${operateur}') as r`)).r;
const noter = async (resto, operateur, tel, note) => (await un(`select fn_noter_client('${resto}', '${operateur}', ${tel === null ? "null" : `'${tel}'`}, ${note === null ? "null" : `'${note.replace(/'/g, "''")}'`}) as r`)).r;

const f1 = await fichier(RESTO, MEMBRE);
const clients1 = f1.clients ?? [];
const a1 = clients1.find((c) => c.telephone === A);
verifier("le fichier du restaurant : un seul client (refus, annulation et passage sans numéro écartés)", f1.etat === "ok" && clients1.length === 1 && Boolean(a1), JSON.stringify(f1));
verifier("visites, absences et à venir comptés", a1?.visites === 2 && a1?.absences === 1 && a1?.a_venir === 1, JSON.stringify(a1));
verifier("dernière venue = la plus récente visite honorée", a1 && Math.abs(Date.now() - 10 * 86400000 - Date.parse(a1.derniere_venue)) < 120000, a1?.derniere_venue);
verifier("plats habituels : les plus commandés d'abord, ce restaurant seulement", a1?.plats?.[0]?.nom === "Riz gras" && a1?.plats?.[0]?.quantite === 3 && !a1.plats.some((p) => p.nom === "Brochettes"), JSON.stringify(a1?.plats));
verifier("nom : le plus récent", a1?.nom === "Aminata", a1?.nom);

const f2 = await fichier(RESTO2, (await un(`select '${MEMBRE}'::uuid as u`)).u);
verifier("cloisonnement : un membre de R1 n'ouvre pas le fichier de R2", f2.etat === "refus" && f2.code === "NON_MEMBRE", JSON.stringify(f2));
verifier("cloisonnement : un compte sans rattachement est refusé", (await fichier(RESTO, AUTRE)).code === "NON_MEMBRE");
await db.exec(`insert into restaurant_memberships (restaurant_id, utilisateur_id, role) values ('${RESTO2}', '${AUTRE}', 'owner')`);
const f2b = (await fichier(RESTO2, AUTRE)).clients ?? [];
verifier("cloisonnement : R2 voit le même numéro, mais seulement ses propres visites et ses plats", f2b.length === 1 && f2b[0].visites === 1 && f2b[0].absences === 0 && f2b[0].plats.length === 1 && f2b[0].plats[0].nom === "Brochettes", JSON.stringify(f2b));

verifier("note : enregistrée", (await noter(RESTO, MEMBRE, A, "Allergique aux arachides")).etat === "notee");
verifier("note : visible dans R1", ((await fichier(RESTO, MEMBRE)).clients[0].note) === "Allergique aux arachides");
verifier("note : invisible dans R2 (aucun partage)", ((await fichier(RESTO2, AUTRE)).clients[0].note ?? null) === null);
verifier("note : un non-membre ne peut pas noter", (await noter(RESTO, AUTRE, A, "x")).code === "NON_MEMBRE");
verifier("note : un numéro sans réservation dans ce restaurant est refusé", (await noter(RESTO, MEMBRE, "+224620000099", "x")).code === "CLIENT");
verifier("note : le numéro d'un autre restaurant seulement est refusé", (await noter(RESTO2, AUTRE, B, "x")).code === "CLIENT");
verifier("note : trop longue refusée", (await noter(RESTO, MEMBRE, A, "x".repeat(301))).code === "NOTE");
verifier("note : numéro mal formé refusé", (await noter(RESTO, MEMBRE, "abc", "x")).code === "CLIENT");
verifier("note : mise à jour remplace", ((await noter(RESTO, MEMBRE, A, "Table calme")).etat === "notee") && (await fichier(RESTO, MEMBRE)).clients[0].note === "Table calme");
verifier("note : une note pour R2 sur le même numéro est indépendante", (await noter(RESTO2, AUTRE, A, "Préfère la terrasse")).etat === "notee" && (await fichier(RESTO, MEMBRE)).clients[0].note === "Table calme");
verifier("note vide = suppression", (await noter(RESTO, MEMBRE, A, "  ")).etat === "notee" && ((await fichier(RESTO, MEMBRE)).clients[0].note ?? null) === null);
await noter(RESTO, MEMBRE, A, "À effacer avec le client");

async function refuse(sql) {
  try {
    await db.exec(sql);
    return false;
  } catch {
    return true;
  }
}
const appeler = async (role, sql) => {
  await db.exec(`set role ${role}`);
  const refus = await refuse(sql);
  await db.exec("reset role");
  return refus;
};
for (const role of ["anon", "authenticated"]) {
  verifier(`${role} : fonctions du fichier clients refusées`, (await appeler(role, `select fn_fichier_clients('${RESTO}', '${MEMBRE}')`)) && (await appeler(role, `select fn_noter_client('${RESTO}', '${MEMBRE}', '${A}', 'x')`)));
  verifier(`${role} : table des notes illisible et non modifiable`, (await appeler(role, "select * from restaurant_clients_notes")) && (await appeler(role, `insert into restaurant_clients_notes (restaurant_id, telephone, note) values ('${RESTO}', '${A}', 'x')`)));
}

// Conservation : quand toutes les réservations d'un numéro sont effacées, sa note l'est aussi ; l'autre restaurant n'est pas touché.
await db.exec("set session_replication_role = replica");
await db.exec(`update reservations_table set creneau = now() - interval '200 days', mis_a_jour_le = now() - interval '200 days', statut = case when statut = 'confirmee' then 'honoree' else statut end, traitee_le = coalesce(traitee_le, now() - interval '200 days') where restaurant_id = '${RESTO}'`);
await db.exec("set session_replication_role = origin");
const passage = (await un("select fn_anonymiser_donnees() as r")).r;
verifier("conservation : les réservations anciennes sont effacées", passage.reservations_anonymisees >= 6, JSON.stringify(passage));
verifier("conservation : le compte rendu compte les notes effacées", passage.notes_clients_effacees === 1, JSON.stringify(passage));
verifier("conservation : le client a disparu du fichier de R1", ((await fichier(RESTO, MEMBRE)).clients ?? []).length === 0);
verifier("conservation : sa note est effacée", Number((await un(`select count(*) as n from restaurant_clients_notes where restaurant_id = '${RESTO}'`)).n) === 0);
verifier("conservation : R2 garde son client et sa note", ((await fichier(RESTO2, AUTRE)).clients ?? [])[0]?.note === "Préfère la terrasse");
verifier("conservation : un second passage ne retraite rien", (await un("select fn_anonymiser_donnees() as r")).r.notes_clients_effacees === 0);

console.log(echecs === 0 ? "\n0 échec(s)" : `\n${echecs} échec(s)`);
process.exit(echecs === 0 ? 0 : 1);
