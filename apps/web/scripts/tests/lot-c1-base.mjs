// Lot C1 (décisions du 05/12/2026), joué sur une COPIE jetable de la base (PGlite en mémoire : migrations de supabase/migrations
// rejouées, faux comptes, aucune donnée réelle, aucun accès à la production) :
//   1. code d'établissement : proposé depuis le nom, unique, jamais réutilisé, figé sauf pour le super administrateur ;
//   2. référence globale SF-AAMMJJ-ÉTAB-NNN : posée à l'insertion, figée, rattrapée pour les commandes existantes ;
//   3. commission à 100 pour mille ; 4. date de confirmation du prix et seuil de 7 jours ; 5. zones de livraison.
// Les migrations du lot sont jouées APRÈS des données « déjà en base », pour vérifier aussi le rattrapage.
// Usage : npm run test:lot-c1   (prérequis, une fois : cd supabase/rejeu && npm ci)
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
const PREMIERE_DU_LOT = "20261205180000";
async function jouer(liste) {
  for (const f of liste) {
    try {
      await db.exec(fs.readFileSync(path.join(dossierMigrations, f), "utf8").replace(/create extension if not exists pgcrypto;?/gi, ""));
    } catch (e) {
      console.log(`ECHEC migration ${f} : ${e.message}`);
      process.exit(1);
    }
  }
}
const avant = fichiers.filter((f) => f < PREMIERE_DU_LOT);
const lot = fichiers.filter((f) => f >= PREMIERE_DU_LOT);
await jouer(avant);

// ---------------------------------------------------------------- se connecter « en tant que »
const ID = {
  mk: "00000000-0000-4000-8000-0000000000a1",
  mk_bis: "00000000-0000-4000-8000-0000000000a2",
  taouyah: "00000000-0000-4000-8000-0000000000a3",
  user_resto: "00000000-0000-4000-8000-00000000aaaa",
  admin: "00000000-0000-4000-8000-00000000dddd",
  support: "00000000-0000-4000-8000-00000000eeee",
  operations: "00000000-0000-4000-8000-00000000ffff",
};
async function en_tant_que(qui, fn) {
  const role = qui === null ? "anon" : "authenticated";
  const claims = qui === null ? {} : { sub: qui, role: "authenticated", aal: "aal2" };
  await db.exec(`select set_config('request.jwt.claims', '${JSON.stringify(claims)}', false)`);
  await db.exec(`select set_config('request.jwt.claim.sub', '${qui ?? ""}', false)`);
  await db.exec(`set role ${role}`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
    await db.exec("select set_config('request.jwt.claims', '{}', false), set_config('request.jwt.claim.sub', '', false)");
  }
}
async function ecrire(qui, sql, params = []) {
  return en_tant_que(qui, async () => {
    try {
      const r = await db.query(sql, params);
      return { touchees: r.affectedRows ?? r.rows.length, erreur: null };
    } catch (e) {
      return { touchees: 0, erreur: e.message };
    }
  });
}
async function serveur(sql, params = []) {
  await db.exec("set role service_role");
  try {
    const r = await db.query(sql, params);
    return { touchees: r.affectedRows ?? r.rows.length, erreur: null, rows: r.rows };
  } catch (e) {
    return { touchees: 0, erreur: e.message, rows: [] };
  } finally {
    await db.exec("reset role");
  }
}
const un = async (sql, params = []) => (await db.query(sql, params)).rows[0];

// ---------------------------------------------------------------- données « déjà en base » avant le lot
const CAT = "00000000-0000-4000-8000-0000000000c1";
const QUA = "00000000-0000-4000-8000-0000000000d1";
await db.exec(`
  insert into auth.users (id, email) values
    ('${ID.user_resto}', 'resto@test.invalid'), ('${ID.admin}', 'admin@test.invalid'), ('${ID.support}', 'support@test.invalid'), ('${ID.operations}', 'ops@test.invalid');
  insert into menu_categories (id, nom) values ('${CAT}', 'Cat test');
  insert into neighborhoods (id, nom) values ('${QUA}', 'Quartier test');
  insert into restaurants (id, nom, categorie_id, quartier_id, publie, cree_le, donnees_demo) values
    ('00000000-0000-4000-8000-0000000000b9', 'Chez Mama Kadiatou (démo)', '${CAT}', '${QUA}', true, '2026-01-01T10:00:00Z', true);
  insert into restaurants (id, nom, categorie_id, quartier_id, publie, cree_le) values
    ('${ID.mk}', 'Chez Mama Kadiatou', '${CAT}', '${QUA}', true, '2026-10-01T10:00:00Z'),
    ('${ID.mk_bis}', 'Maquis Mariam Keita', '${CAT}', '${QUA}', true, '2026-10-02T10:00:00Z'),
    ('${ID.taouyah}', 'Le Taouyah', '${CAT}', '${QUA}', true, '2026-10-03T10:00:00Z');
  insert into restaurant_memberships (restaurant_id, utilisateur_id, role) values ('${ID.mk}', '${ID.user_resto}', 'owner');
  insert into system_admin_memberships (utilisateur_id, role) values ('${ID.admin}', 'super_admin'), ('${ID.support}', 'support'), ('${ID.operations}', 'operations');
  alter table restaurants disable trigger trg_restaurants_touch;
  update restaurants set mis_a_jour_le = '2026-10-01T10:00:00Z' where id = '${ID.mk}';
  alter table restaurants enable trigger trg_restaurants_touch;
  -- Une commission déjà réglée dans la console (2 %) et le frais fixe de 1 500 GNF : la décision s'applique quand même.
  update parametres_paiement set commission_speedfood_permille = 20 where id;
  insert into orders (reference, jeton_suivi, restaurant_id, client_nom, client_telephone, mode, sous_total, cree_le) values
    ('SF-OLD01', 'jeton-old-1', '${ID.mk}', 'Client', '620000001', 'retrait', 1000, '2026-12-04T09:00:00Z'),
    ('SF-OLD02', 'jeton-old-2', '${ID.mk}', 'Client', '620000001', 'retrait', 1000, '2026-12-04T10:00:00Z');
  insert into menu_items (id, restaurant_id, nom, prix, mis_a_jour_le) values
    ('00000000-0000-4000-8000-0000000b0001', '${ID.mk}', 'Riz gras', 30000, '2026-11-20T08:00:00Z');
`);
await jouer(lot);
console.log(`${fichiers.length} migrations rejouées (dont ${lot.length} du lot C1 après des données existantes)\n`);

// ---------------------------------------------------------------- 1. code d'établissement
console.log("--- Code d'établissement");
const codeDe = async (id) => (await un("select code_etablissement from restaurants where id = $1", [id])).code_etablissement;
verifier("rattrapage : les vrais établissements d'abord, la démo antidatée ne prend pas MK", (await codeDe("00000000-0000-4000-8000-0000000000b9")) !== "MK", await codeDe("00000000-0000-4000-8000-0000000000b9"));
{
  const m = await un("select mis_a_jour_le from restaurants where id = $1", [ID.mk]);
  verifier("rattrapage : la date de mise à jour des établissements ne bouge pas", new Date(m.mis_a_jour_le).toISOString() === "2026-10-01T10:00:00.000Z", JSON.stringify(m));
}
verifier("rattrapage : Chez Mama Kadiatou = MK (« chez » ignoré)", (await codeDe(ID.mk)) === "MK", await codeDe(ID.mk));
verifier("rattrapage : Maquis Mariam Keita = MK2 (MK pris, « maquis » ignoré)", (await codeDe(ID.mk_bis)) === "MK2", await codeDe(ID.mk_bis));
verifier("rattrapage : Le Taouyah = TA (un seul mot)", (await codeDe(ID.taouyah)) === "TA", await codeDe(ID.taouyah));
{
  const r = await un("select count(*)::int n from codes_etablissement where restaurant_id is not null and retire_le is null");
  verifier("registre : un code actif par établissement", r.n === 4, JSON.stringify(r));
}
const NOUVEAU = "00000000-0000-4000-8000-0000000000a4";
{
  const r = await serveur(`insert into restaurants (id, nom, categorie_id, quartier_id) values ('${NOUVEAU}', 'Bistrot Taouyah', '${CAT}', '${QUA}')`);
  verifier("création : code proposé automatiquement (BT)", r.erreur === null && (await codeDe(NOUVEAU)) === "BT", r.erreur ?? (await codeDe(NOUVEAU)));
  const reg = await un("select restaurant_id from codes_etablissement where code = 'BT'");
  verifier("création : code rattaché à l'établissement dans le registre", reg?.restaurant_id === NOUVEAU, JSON.stringify(reg));
}
{
  const r = await serveur(`insert into restaurants (nom, categorie_id, quartier_id, code_etablissement) values ('Autre', '${CAT}', '${QUA}', 'MK')`);
  verifier("création : un code déjà attribué est refusé", r.erreur !== null && /déjà attribué/.test(r.erreur), r.erreur ?? "accepté");
}
{
  const r = await ecrire(ID.user_resto, `update restaurants set code_etablissement = 'MAMA' where id = '${ID.mk}'`);
  verifier("restaurateur : ne change pas son code", r.erreur !== null && (await codeDe(ID.mk)) === "MK", r.erreur ?? "accepté");
}
{
  const r = await ecrire(ID.support, `update restaurants set code_etablissement = 'MAMA' where id = '${ID.mk}'`);
  verifier("support : ne change pas un code", (await codeDe(ID.mk)) === "MK", r.erreur ?? "accepté");
}
{
  const r = await ecrire(ID.admin, `update restaurants set code_etablissement = 'BTAO' where id = '${NOUVEAU}'`);
  const ancien = await un("select retire_le, restaurant_id from codes_etablissement where code = 'BT'");
  verifier("super admin : change un code, l'ancien est retiré", r.erreur === null && (await codeDe(NOUVEAU)) === "BTAO" && ancien.retire_le !== null, r.erreur ?? JSON.stringify(ancien));
  const retour = await ecrire(ID.admin, `update restaurants set code_etablissement = 'BT' where id = '${NOUVEAU}'`);
  verifier("super admin : un code retiré n'est jamais réattribué, même au même établissement", retour.erreur !== null && (await codeDe(NOUVEAU)) === "BTAO", retour.erreur ?? "accepté");
}
{
  const r = await serveur(`update restaurants set code_etablissement = null where id = '${ID.mk}'`);
  verifier("le code ne s'efface pas", r.erreur !== null, r.erreur ?? "accepté");
}
{
  const r = await serveur(`insert into restaurants (nom, categorie_id, quartier_id, code_etablissement) values ('Minuscules', '${CAT}', '${QUA}', 'abcde')`);
  verifier("forme : plus de 4 caractères refusé", r.erreur !== null, r.erreur ?? "accepté");
}
{
  // Suppression : le code reste réservé.
  const SUPPRIME = "00000000-0000-4000-8000-0000000000a5";
  await serveur(`insert into restaurants (id, nom, categorie_id, quartier_id) values ('${SUPPRIME}', 'Grill Corniche', '${CAT}', '${QUA}')`);
  const code = await codeDe(SUPPRIME);
  const del = await serveur(`delete from restaurants where id = '${SUPPRIME}'`);
  const reg = await un("select retire_le from codes_etablissement where code = $1", [code]);
  const reprise = await serveur(`insert into restaurants (nom, categorie_id, quartier_id, code_etablissement) values ('Grill Corniche 2', '${CAT}', '${QUA}', '${code}')`);
  await serveur(`insert into restaurants (id, nom, categorie_id, quartier_id) values ('00000000-0000-4000-8000-0000000000a6', 'Grill Corniche', '${CAT}', '${QUA}')`);
  const nouveau = await codeDe("00000000-0000-4000-8000-0000000000a6");
  verifier(
    `suppression : le code ${code} est retiré et jamais réutilisé`,
    del.erreur === null && reg?.retire_le !== null && reprise.erreur !== null && nouveau !== code,
    JSON.stringify({ del: del.erreur, reg, reprise: reprise.erreur, nouveau })
  );
}
{
  const r = await ecrire(ID.operations, `update restaurants set code_etablissement = 'OPS' where id = '${ID.mk}'`);
  verifier("opérations : ne change pas un code (refus du déclencheur)", r.erreur !== null && /ne se modifie pas/.test(r.erreur) && (await codeDe(ID.mk)) === "MK", r.erreur ?? `accepté, ${r.touchees} ligne(s)`);
}
{
  const DEMO = "00000000-0000-4000-8000-0000000000b8";
  await serveur(`insert into restaurants (id, nom, categorie_id, quartier_id, donnees_demo) values ('${DEMO}', 'Zébu Zen', '${CAT}', '${QUA}', true)`);
  const code = await codeDe(DEMO);
  await serveur(`delete from restaurants where id = '${DEMO}'`);
  const reg = await un("select count(*)::int n from codes_etablissement where code = $1", [code]);
  const reprise = await serveur(`insert into restaurants (id, nom, categorie_id, quartier_id) values ('00000000-0000-4000-8000-0000000000b7', 'Zébu Zen', '${CAT}', '${QUA}')`);
  verifier(`démonstration : effacée, elle libère son code (${code})`, reg.n === 0 && reprise.erreur === null && (await codeDe("00000000-0000-4000-8000-0000000000b7")) === code, JSON.stringify({ reg, reprise: reprise.erreur }));
}
{
  const r = await serveur(`insert into restaurants (id, nom, categorie_id, quartier_id, code_etablissement) values ('00000000-0000-4000-8000-0000000000b6', 'Espaces', '${CAT}', '${QUA}', ' qw ')`);
  verifier("code fourni avec espaces et minuscules : nettoyé (QW)", r.erreur === null && (await codeDe("00000000-0000-4000-8000-0000000000b6")) === "QW", r.erreur ?? "");
  const oe = await serveur(`insert into restaurants (id, nom, categorie_id, quartier_id) values ('00000000-0000-4000-8000-0000000000b5', 'Œuf Riz', '${CAT}', '${QUA}')`);
  verifier("Œ translittéré : « Œuf Riz » = OR", oe.erreur === null && (await codeDe("00000000-0000-4000-8000-0000000000b5")) === "OR", oe.erreur ?? (await codeDe("00000000-0000-4000-8000-0000000000b5")));
}
{
  const r = await ecrire(null, `select code_etablissement from restaurants where id = '${ID.mk}'`);
  verifier("lecture publique du code (colonne accordée)", r.erreur === null, r.erreur ?? "");
  const reg = await ecrire(ID.user_resto, "select * from codes_etablissement");
  const regAdmin = await en_tant_que(ID.admin, async () => (await db.query("select count(*)::int n from codes_etablissement")).rows[0].n);
  verifier("registre : invisible au restaurateur, lisible par l'équipe", reg.touchees === 0 && regAdmin > 0, JSON.stringify({ reg, regAdmin }));
}

// ---------------------------------------------------------------- 2. référence globale
console.log("--- Référence globale");
{
  const anciennes = (await db.query("select reference, numero_court, reference_globale from orders where reference like 'SF-OLD%' order by cree_le")).rows;
  verifier(
    "rattrapage : commandes existantes SF-261204-MK-001 et -002",
    anciennes.map((o) => o.reference_globale).join(",") === "SF-261204-MK-001,SF-261204-MK-002",
    JSON.stringify(anciennes)
  );
  verifier("rattrapage : l'ancienne référence ne change pas", anciennes.map((o) => o.reference).join(",") === "SF-OLD01,SF-OLD02");
}
{
  const r = await serveur(`insert into orders (reference, jeton_suivi, restaurant_id, client_nom, client_telephone, mode, sous_total, cree_le)
    values ('SF-NEW01', 'jeton-new-1', '${ID.mk_bis}', 'Client', '620000001', 'retrait', 1000, '2026-12-05T11:58:00Z') returning numero_court, reference_globale`);
  verifier("nouvelle commande : SF-261205-MK2-001", r.erreur === null && r.rows[0]?.reference_globale === "SF-261205-MK2-001", r.erreur ?? JSON.stringify(r.rows));
}
{
  const r = await serveur(`insert into orders (reference, jeton_suivi, restaurant_id, client_nom, client_telephone, mode, sous_total, cree_le, reference_globale)
    values ('SF-NEW02', 'jeton-new-2', '${ID.mk_bis}', 'Client', '620000001', 'retrait', 1000, '2026-12-05T12:30:00Z', 'SF-000000-XX-999') returning reference_globale`);
  verifier("nouvelle commande : une référence fournie est ignorée (posée par la base)", r.rows[0]?.reference_globale === "SF-261205-MK2-002", r.erreur ?? JSON.stringify(r.rows));
}
{
  const r = await serveur("update orders set reference_globale = 'SF-261205-MK2-999' where reference = 'SF-NEW01'");
  verifier("référence figée après la création", r.erreur !== null, r.erreur ?? "accepté");
}
{
  const r = await ecrire(ID.user_resto, "select reference_globale from orders");
  verifier("restaurateur : lit la référence de ses commandes (colonne accordée)", r.erreur === null, r.erreur ?? "");
}
{
  const r = await un("select public.fn_format_reference_globale('2026-12-05T10:00:00Z', 'MK', 1234) as ref");
  verifier("au-delà de 999 : pas de troncature (SF-261205-MK-1234)", r.ref === "SF-261205-MK-1234", r.ref);
}

// ---------------------------------------------------------------- 3. commission
console.log("--- Commission");
{
  const r = await un("select commission_speedfood_permille, frais_speedfood_commande_gnf from parametres_paiement where id");
  verifier("commission : 2 % réglés avant passent à 100 pour mille (10 %)", r.commission_speedfood_permille === 100, JSON.stringify(r));
  verifier("commission : frais fixe de 1 500 GNF retiré (0)", r.frais_speedfood_commande_gnf === 0, JSON.stringify(r));
  const d = await un("select column_default from information_schema.columns where table_name = 'parametres_paiement' and column_name = 'commission_speedfood_permille'");
  verifier("commission : valeur par défaut 100", d.column_default === "100", JSON.stringify(d));
}

// ---------------------------------------------------------------- 4. prix confirmés, 7 jours
console.log("--- Confirmation des prix");
{
  const r = await un("select prix_confirme_le from menu_items where id = '00000000-0000-4000-8000-0000000b0001'");
  verifier("rattrapage : plat existant confirmé à sa dernière modification", new Date(r.prix_confirme_le).toISOString() === "2026-11-20T08:00:00.000Z", JSON.stringify(r));
  const m = await un("select mis_a_jour_le from menu_items where id = '00000000-0000-4000-8000-0000000b0001'");
  verifier("rattrapage : la date de mise à jour du plat ne bouge pas", new Date(m.mis_a_jour_le).toISOString() === "2026-11-20T08:00:00.000Z", JSON.stringify(m));
  const p = await un("select prix_fraicheur_jours from parametres_application where id");
  verifier("seuil : 7 jours", p.prix_fraicheur_jours === 7, JSON.stringify(p));
  const borne = await serveur("update parametres_application set prix_fraicheur_jours = 0 where id");
  verifier("seuil : 0 jour refusé", borne.erreur !== null, borne.erreur ?? "accepté");
}
{
  const PLAT = "00000000-0000-4000-8000-0000000b0001";
  const avantMaj = (await un("select prix_confirme_le from menu_items where id = $1", [PLAT])).prix_confirme_le;
  await ecrire(ID.user_resto, `update menu_items set prix = 35000 where id = '${PLAT}'`);
  const apres = (await un("select prix_confirme_le from menu_items where id = $1", [PLAT])).prix_confirme_le;
  verifier("restaurateur : changer le prix le confirme maintenant", new Date(apres) > new Date(avantMaj) && Date.now() - new Date(apres).getTime() < 60000, `${avantMaj} -> ${apres}`);
  await ecrire(ID.user_resto, `update menu_items set prix_confirme_le = '2030-01-01T00:00:00Z' where id = '${PLAT}'`);
  const postdate = (await un("select prix_confirme_le from menu_items where id = $1", [PLAT])).prix_confirme_le;
  verifier("restaurateur : reconfirmer pose « maintenant », jamais une date choisie", Date.now() - new Date(postdate).getTime() < 60000 && new Date(postdate).getFullYear() === new Date().getFullYear(), String(postdate));
  await serveur(`update menu_items set prix_confirme_le = '2026-11-01T00:00:00Z' where id = '${PLAT}'`);
  const serv = (await un("select prix_confirme_le from menu_items where id = $1", [PLAT])).prix_confirme_le;
  verifier("serveur (console, démonstration) : peut fournir la date", new Date(serv).toISOString() === "2026-11-01T00:00:00.000Z", String(serv));
  await serveur(`update menu_items set disponible = false where id = '${PLAT}'`);
  const dispo = (await un("select prix_confirme_le from menu_items where id = $1", [PLAT])).prix_confirme_le;
  verifier("changer la disponibilité ne reconfirme pas le prix", new Date(dispo).toISOString() === "2026-11-01T00:00:00.000Z", String(dispo));
  const r = await ecrire(ID.user_resto, `insert into menu_items (restaurant_id, nom, prix, prix_confirme_le) values ('${ID.mk}', 'Fouti', 25000, '2020-01-01T00:00:00Z') returning prix_confirme_le`);
  const fouti = await un("select prix_confirme_le from menu_items where nom = 'Fouti'");
  verifier("restaurateur : un nouveau plat a son prix confirmé maintenant", r.erreur === null && Date.now() - new Date(fouti.prix_confirme_le).getTime() < 60000, r.erreur ?? JSON.stringify(fouti));
}

// ---------------------------------------------------------------- 5. zones de livraison
console.log("--- Zones de livraison");
{
  const r = await un("select tarif_mode, zone1_jusqu_km, zone1_gnf, zone2_jusqu_km, zone2_gnf, zone3_jusqu_km, zone3_gnf, zone4_jusqu_km, zone4_gnf, frais_actifs from parametres_livraison where id");
  verifier(
    "zones : 2 km 10 000, 4 km 15 000, 7 km 20 000, 10 km 25 000 GNF",
    r.tarif_mode === "zones" && Number(r.zone1_jusqu_km) === 2 && r.zone1_gnf === 10000 && Number(r.zone2_jusqu_km) === 4 && r.zone2_gnf === 15000 && Number(r.zone3_jusqu_km) === 7 && r.zone3_gnf === 20000 && Number(r.zone4_jusqu_km) === 10 && r.zone4_gnf === 25000,
    JSON.stringify(r)
  );
  verifier("zones : le calcul des frais reste éteint (aucun changement pour les clients)", r.frais_actifs === false, JSON.stringify(r));
  const desordre = await serveur("update parametres_livraison set zone2_jusqu_km = 1 where id");
  verifier("zones : limites non croissantes refusées", desordre.erreur !== null, desordre.erreur ?? "accepté");
  const desordre4 = await serveur("update parametres_livraison set zone4_jusqu_km = 7 where id");
  verifier("zones : zone 4 pas au-delà de la zone 3 refusée", desordre4.erreur !== null, desordre4.erreur ?? "accepté");
}

// ---------------------------------------------------------------- 6. blocage 24 h des versements
console.log("--- Blocage des versements après un changement de numéro");
{
  const premier = await serveur(`insert into comptes_versement (proprietaire_type, restaurant_id, operateur, numero) values ('restaurant', '${ID.mk}', 'orange_money', '+224620000001') returning id, versable_des, cree_le`);
  verifier("premier compte : versable tout de suite", premier.erreur === null && new Date(premier.rows[0].versable_des) <= new Date(), premier.erreur ?? JSON.stringify(premier.rows));
  await serveur(`update comptes_versement set actif = false where restaurant_id = '${ID.mk}'`);
  const second = await serveur(`insert into comptes_versement (proprietaire_type, restaurant_id, operateur, numero) values ('restaurant', '${ID.mk}', 'mtn_momo', '+224660000001') returning id, versable_des`);
  const heures = second.rows[0] ? (new Date(second.rows[0].versable_des).getTime() - Date.now()) / 3_600_000 : -1;
  verifier("numéro remplacé : versable dans 24 h", second.erreur === null && heures > 23.9 && heures <= 24, second.erreur ?? String(heures));
  const force = await serveur(`update comptes_versement set versable_des = now() - interval '1 hour' where id = '${second.rows[0]?.id}' returning versable_des`);
  verifier("le blocage ne se lève pas en réécrivant la date", force.rows[0] && new Date(force.rows[0].versable_des) > new Date(), force.erreur ?? JSON.stringify(force.rows));
  const p1 = await serveur(`update comptes_versement set numero = '+224620000009' where id = '${premier.rows[0]?.id}' returning versable_des`);
  verifier("numéro modifié directement : bloqué 24 h aussi", p1.rows[0] && new Date(p1.rows[0].versable_des).getTime() - Date.now() > 23.9 * 3_600_000, p1.erreur ?? JSON.stringify(p1.rows));
  await serveur(`update comptes_versement set actif = false where id = '${second.rows[0]?.id}'`);
  await serveur(`update comptes_versement set versable_des = versable_des where id = '${premier.rows[0]?.id}'`);
  const reactive = await serveur(`update comptes_versement set actif = true where id = '${premier.rows[0]?.id}' returning versable_des`);
  verifier("ancien compte réactivé : bloqué 24 h aussi", reactive.rows[0] && new Date(reactive.rows[0].versable_des).getTime() - Date.now() > 23.9 * 3_600_000, reactive.erreur ?? JSON.stringify(reactive.rows));
  await serveur("update parametres_paiement set blocage_changement_compte_heures = 0 where id");
  await serveur(`update comptes_versement set actif = false where restaurant_id = '${ID.mk}'`);
  const zero = await serveur(`insert into comptes_versement (proprietaire_type, restaurant_id, operateur, numero) values ('restaurant', '${ID.mk}', 'orange_money', '+224620000777') returning versable_des`);
  verifier("délai réglé à 0 h dans la console : versable tout de suite", zero.rows[0] && new Date(zero.rows[0].versable_des) <= new Date(), zero.erreur ?? JSON.stringify(zero.rows));
}

console.log(`\n${echecs === 0 ? "LOT C1 VÉRIFIÉ" : "ÉCHECS"} : ${reussis} contrôles réussis, ${echecs} en échec.`);
process.exit(echecs === 0 ? 0 : 1);
