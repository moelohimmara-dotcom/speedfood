// Statistiques des réservations (lot 6) : calculs, période, démonstrations exclues, cloisonnement, sur une copie jetable de la base (PGlite en mémoire, fausses données).
// Usage : npm run test:statistiques   (prérequis, une fois : cd supabase/rejeu && npm ci)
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
const [MEMBRE, AUTRE, RESTO, RESTO2, RESTO3] = [uid(1), uid(2), uid(3), uid(4), uid(5)];
await db.exec(`
  insert into auth.users (id, email) values ('${MEMBRE}', 'm@test.invalid'), ('${AUTRE}', 'a@test.invalid');
  insert into menu_categories (nom, ordre) values ('Riz', 1);
  insert into neighborhoods (nom, latitude, longitude) values ('Quartier 1', 9.5, -13.7);
  insert into restaurants (id, nom, categorie_id, quartier_id, publie, accepte_reservation, reservation_capacite_couverts, reservation_duree_minutes, donnees_demo)
    select r.id, r.nom, (select id from menu_categories limit 1), (select id from neighborhoods limit 1), true, true, 100, 90, r.demo
    from (values ('${RESTO}'::uuid, 'R1', false), ('${RESTO2}'::uuid, 'R2 demo', true), ('${RESTO3}'::uuid, 'R3 vide', false)) as r(id, nom, demo);
  insert into restaurant_memberships (restaurant_id, utilisateur_id, role) values ('${RESTO}', '${MEMBRE}', 'owner'), ('${RESTO3}', '${MEMBRE}', 'owner'), ('${RESTO2}', '${AUTRE}', 'owner');
`);
await db.exec("set session_replication_role = replica");
const poser = async (resto, statut, jours, n, { plats = [], origine = "en_ligne", anonyme = false, heures = 0 } = {}) => {
  const motif = statut === "refusee" || statut === "annulee_restaurant" ? "'complet'" : "null";
  const quand = heures ? `now() + interval '${heures} hours'` : `now() - interval '${jours} days'`;
  const id = (await db.query(`insert into reservations_table (restaurant_id, nom_client, telephone, nb_personnes, creneau, statut, motif_refus, traitee_le, origine, anonymise_le, cree_le, mis_a_jour_le)
    values ('${resto}', '${anonyme ? "Client" : "Test"}', '${anonyme ? "+224600000000" : "+224620000001"}', ${n}, ${quand}, '${statut}', ${motif}, ${statut === "demandee" ? "null" : "now()"}, '${origine}', ${anonyme ? "now()" : "null"}, now() - interval '50 days', now() - interval '1 days') returning id`)).rows[0].id;
  let position = 0;
  for (const [pnom, q] of plats) await db.exec(`insert into reservation_plats (reservation_id, nom, prix_unitaire_gnf, quantite, position) values ('${id}', '${pnom}', 5000, ${q}, ${position++})`);
};
await poser(RESTO, "honoree", 1, 2, { plats: [["Riz gras", 2], ["Poisson", 1]] });
await poser(RESTO, "honoree", 3, 4, { plats: [["Riz gras", 1]] });
await poser(RESTO, "non_honoree", 2, 3);
await poser(RESTO, "confirmee", 5, 2);
await poser(RESTO, "refusee", 4, 2);
await poser(RESTO, "annulee_client", 6, 2);
await poser(RESTO, "annulee_restaurant", 7, 2);
await poser(RESTO, "demandee", 0, 2, { heures: 1 });
await poser(RESTO, "honoree", 1, 5, { origine: "telephone" });
await poser(RESTO, "honoree", 10, 2, { anonyme: true, plats: [["Riz gras", 5]] });
await poser(RESTO, "honoree", 40, 2);
await poser(RESTO2, "honoree", 1, 2, { plats: [["Brochettes", 9]] });
await db.exec("set session_replication_role = origin");

const un = async (sql) => (await db.query(sql)).rows[0];
const stats = async (resto, operateur, jours = 30) => (await un(`select fn_statistiques_reservations('${resto}', '${operateur}', ${jours}) as r`)).r;

const s = await stats(RESTO, MEMBRE, 30);
verifier("30 jours : 10 réservations (les anonymisées comptent, la plus ancienne non)", s.etat === "ok" && s.reservations?.total === 10, JSON.stringify(s.reservations));
verifier("répartition par état", s.reservations?.en_attente === 1 && s.reservations?.confirmees === 1 && s.reservations?.refusees === 1 && s.reservations?.annulees === 2 && s.reservations?.honorees === 4 && s.reservations?.non_honorees === 1, JSON.stringify(s.reservations));
verifier("couverts : réservés 18, honorés 13, non honorés 3", s.couverts?.reserves === 18 && s.couverts?.honores === 13 && s.couverts?.non_honores === 3, JSON.stringify(s.couverts));
verifier("absences : taux = 1 sur 5 = 20 %", s.taux_absence === 20, String(s.taux_absence));
verifier("confirmation : demandes en ligne seulement (6 confirmées, 1 refusée) = 86 %", s.taux_confirmation === 86, String(s.taux_confirmation));
verifier("origines : 9 en ligne, 1 téléphone, 0 passage", s.origines?.en_ligne === 9 && s.origines?.telephone === 1 && s.origines?.passage === 0, JSON.stringify(s.origines));
verifier("plats précommandés : 9 portions, le plus commandé en tête, sans les plats d'un autre restaurant", s.plats?.portions === 9 && s.plats?.top?.[0]?.nom === "Riz gras" && s.plats?.top?.[0]?.quantite === 8 && !s.plats.top.some((p) => p.nom === "Brochettes"), JSON.stringify(s.plats));
verifier("série : un point par jour de la période, somme = total", s.serie?.length === 30 && s.serie.reduce((a, j) => a + j.reservations, 0) === 10 && s.serie.every((j) => /^\d{4}-\d{2}-\d{2}$/.test(j.jour)), JSON.stringify(s.serie?.slice(0, 2)));
verifier("série : la dernière journée est aujourd'hui", s.serie?.[29]?.jour === (await un("select (now() at time zone 'utc')::date::text as j")).j);
verifier("démonstration : jamais signalée sur un restaurant réel", s.demonstration === false);

verifier("7 jours : 8 réservations", (await stats(RESTO, MEMBRE, 7)).reservations?.total === 8);
verifier("90 jours : 11 réservations", (await stats(RESTO, MEMBRE, 90)).reservations?.total === 11);
verifier("période inconnue refusée", (await stats(RESTO, MEMBRE, 15)).code === "PERIODE");

const vide = await stats(RESTO3, MEMBRE, 30);
verifier("période sans données : zéros, aucun taux inventé, série complète", vide.reservations?.total === 0 && vide.taux_confirmation === null && vide.taux_absence === null && vide.plats?.portions === 0 && vide.serie?.length === 30, JSON.stringify(vide));

const demo = await stats(RESTO2, AUTRE, 30);
verifier("restaurant de démonstration : exclu, aucune donnée comptée", demo.etat === "ok" && demo.demonstration === true && demo.reservations?.total === 0 && demo.plats?.portions === 0, JSON.stringify(demo));

verifier("cloisonnement : un membre de R1 n'ouvre pas les statistiques de R2", (await stats(RESTO2, MEMBRE)).code === "NON_MEMBRE");
verifier("cloisonnement : un compte sans rattachement est refusé", (await stats(RESTO, AUTRE)).code === "NON_MEMBRE");

async function refuse(sql) {
  try {
    await db.exec(sql);
    return false;
  } catch {
    return true;
  }
}
for (const role of ["anon", "authenticated"]) {
  await db.exec(`set role ${role}`);
  const refus = await refuse(`select fn_statistiques_reservations('${RESTO}', '${MEMBRE}', 30)`);
  await db.exec("reset role");
  verifier(`${role} : fonction des statistiques refusée`, refus);
}

console.log(echecs === 0 ? "\n0 échec(s)" : `\n${echecs} échec(s)`);
process.exit(echecs === 0 ? 0 : 1);
