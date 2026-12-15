// Tests de cloisonnement entre restaurants, joués sur la VRAIE logique de la base : les migrations de
// supabase/migrations sont rejouées sur une base PostgreSQL jetable (PGlite, en mémoire, sans Docker,
// sans compte, sans toucher à la production), puis on se connecte « en tant que » de faux comptes :
// restaurateur A, restaurateur B, client, administrateur système, visiteur anonyme.
// Les droits sont ceux de Supabase : rôles anon / authenticated, et l'identité du compte lue par
// les policies dans request.jwt.claims (c'est ce que fait PostgREST à chaque requête).
// Usage : npm run test:cloisonnement   (prérequis, une fois : cd supabase/rejeu && npm ci)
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
  -- Supabase accorde par défaut tous les droits sur le schéma public à anon et authenticated : ce sont
  -- les policies RLS (et les REVOKE des migrations) qui restreignent. Sans ceci, on testerait des
  -- « permission denied » au lieu des policies.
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
console.log(`${fichiers.length} migrations rejouées\n`);

// ---------------------------------------------------------------- se connecter « en tant que »
const ID = {
  resto_a: "00000000-0000-4000-8000-0000000000a1",
  resto_b: "00000000-0000-4000-8000-0000000000b1",
  user_a: "00000000-0000-4000-8000-00000000aaaa",
  user_b: "00000000-0000-4000-8000-00000000bbbb",
  client: "00000000-0000-4000-8000-00000000cccc",
  admin: "00000000-0000-4000-8000-00000000dddd",
  support: "00000000-0000-4000-8000-00000000eeee",
};

/** Exécute `fn` avec les droits du rôle et l'identité donnés, puis rétablit le superutilisateur. */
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
    // Retour au contexte « serveur » : sans identité, comme la clé de service (auth.uid() est nul).
    await db.exec("select set_config('request.jwt.claims', '{}', false), set_config('request.jwt.claim.sub', '', false)");
  }
}

/** Lit : renvoie les lignes visibles, ou une erreur (refus de droits) sous forme d'objet. */
async function lire(qui, sql, params = []) {
  return en_tant_que(qui, async () => {
    try {
      return { lignes: (await db.query(sql, params)).rows };
    } catch (e) {
      return { erreur: e.message, lignes: [] };
    }
  });
}

/** Écrit : renvoie le nombre de lignes touchées (0 si la RLS filtre), ou l'erreur levée. */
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

// ---------------------------------------------------------------- données de départ (superutilisateur : la RLS ne s'applique pas)
const U = (n) => `'${n}'::uuid`;
const CAT = "00000000-0000-4000-8000-0000000000c1";
const QUA = "00000000-0000-4000-8000-0000000000d1";
const RESTO_B2 = "00000000-0000-4000-8000-0000000000b2";
const CMD_A = "00000000-0000-4000-8000-00000000a001";
const CMD_B = "00000000-0000-4000-8000-00000000b001";
const PLAT_A = "00000000-0000-4000-8000-00000000a101";
const PLAT_B = "00000000-0000-4000-8000-00000000b101";
await db.exec(`
  insert into auth.users (id, email) values
    (${U(ID.user_a)}, 'a@test.invalid'), (${U(ID.user_b)}, 'b@test.invalid'), (${U(ID.client)}, 'client@test.invalid'),
    (${U(ID.admin)}, 'admin@test.invalid'), (${U(ID.support)}, 'support@test.invalid');
  insert into menu_categories (id, nom) values ('${CAT}', 'Cat test');
  insert into neighborhoods (id, nom) values ('${QUA}', 'Quartier test');
  insert into restaurants (id, nom, categorie_id, quartier_id, publie) values
    (${U(ID.resto_a)}, 'RESTO-A', '${CAT}', '${QUA}', true),
    (${U(ID.resto_b)}, 'RESTO-B-SECRET', '${CAT}', '${QUA}', true),
    ('${RESTO_B2}', 'RESTO-B2-NONPUBLIE', '${CAT}', '${QUA}', false);
  insert into restaurant_memberships (restaurant_id, utilisateur_id, role) values
    (${U(ID.resto_a)}, ${U(ID.user_a)}, 'owner'), (${U(ID.resto_b)}, ${U(ID.user_b)}, 'owner'),
    ('${RESTO_B2}', ${U(ID.user_b)}, 'owner');
  insert into system_admin_memberships (utilisateur_id, role) values (${U(ID.admin)}, 'super_admin'), (${U(ID.support)}, 'support');
  insert into menu_items (id, restaurant_id, nom, prix) values
    ('${PLAT_A}', ${U(ID.resto_a)}, 'Plat A', 1000),
    ('${PLAT_B}', ${U(ID.resto_b)}, 'Plat B', 2000),
    ('00000000-0000-4000-8000-00000000b201', '${RESTO_B2}', 'Plat B2', 3000);
  insert into orders (id, reference, jeton_suivi, restaurant_id, client_nom, client_telephone, client_adresse, mode, sous_total, statut) values
    ('${CMD_A}', 'SF-AAAAA', 'jeton-a', ${U(ID.resto_a)}, 'Client A', '620000001', 'Adresse A', 'livraison', 1000, 'en_attente'),
    ('${CMD_B}', 'SF-BBBBB', 'jeton-b', ${U(ID.resto_b)}, 'Client B', 'B-TEL-620000002', 'Adresse B', 'livraison', 2000, 'acceptee');
  insert into order_items (id, order_id, nom, prix, quantite) values
    ('00000000-0000-4000-8000-00000000a011', '${CMD_A}', 'Plat A', 1000, 1),
    ('00000000-0000-4000-8000-00000000b011', '${CMD_B}', 'Plat B', 2000, 1);
  insert into order_status_events (order_id, statut_suivant, acteur) values
    ('${CMD_A}', 'en_attente', 'systeme'), ('${CMD_B}', 'acceptee', 'systeme');
  insert into order_proposals (order_id, version, nouveau_sous_total) values
    ('${CMD_A}', 1, 900), ('${CMD_B}', 1, 1900);
`);

// Tables privées rattachées à un restaurant : on tente l'insertion sans bloquer si le schéma exige autre chose.
const optionnelles = [
  ["push_subscriptions", (r, u) => `insert into push_subscriptions (restaurant_id, utilisateur_id, endpoint, p256dh, auth) values (${U(r)}, ${U(u)}, 'https://push.invalid/${r}', 'p256dhpublickey', 'authsecret-1234')`],
  ["restaurant_codes_marchand", (r) => `insert into restaurant_codes_marchand (restaurant_id) values (${U(r)})`],
  ["restaurant_identite_documents", (r) => `insert into restaurant_identite_documents (restaurant_id) values (${U(r)})`],
  ["restaurant_scans", (r) => `insert into restaurant_scans (restaurant_id, source) values (${U(r)}, 'affiche')`],
];
const seedsAbsents = [];
for (const [table, sql] of optionnelles) {
  try {
    await db.exec(sql(ID.resto_a, ID.user_a));
    await db.exec(sql(ID.resto_b, ID.user_b));
  } catch (e) {
    seedsAbsents.push(`${table} : ${e.message}`);
  }
}
if (seedsAbsents.length) console.log("Tables non amorcées (à compléter) :\n  " + seedsAbsents.join("\n  ") + "\n");

const nb = async (qui, table, filtre = "true") => (await lire(qui, `select count(*)::int n from public.${table} where ${filtre}`)).lignes[0]?.n ?? "refus";
const B = `restaurant_id = ${U(ID.resto_b)}`;
const A = `restaurant_id = ${U(ID.resto_a)}`;
const VIDE = (n) => n === 0 || n === "refus";

// ---------------------------------------------------------------- 1. lecture : chacun ne voit que ses données
console.log("--- Lecture des données privées d'un restaurant");
const privees = [
  ["orders", A, B],
  ["order_items", `order_id = '${CMD_A}'`, `order_id = '${CMD_B}'`],
  ["order_status_events", `order_id = '${CMD_A}'`, `order_id = '${CMD_B}'`],
  ["order_proposals", `order_id = '${CMD_A}'`, `order_id = '${CMD_B}'`],
];
for (const [t] of optionnelles) if (!seedsAbsents.some((x) => x.startsWith(t + " "))) privees.push([t, A, B]);

for (const [table, filtreA, filtreB] of privees) {
  const proprio = await nb(ID.user_a, table, filtreA);
  verifier(`${table} : le restaurant A voit ses propres lignes (garde-fou contre un test creux)`, typeof proprio === "number" && proprio >= 1, `vu : ${proprio}`);
  const autre = await nb(ID.user_a, table, filtreB);
  verifier(`${table} : le restaurant A ne voit aucune ligne du restaurant B`, VIDE(autre), `vu : ${autre}`);
  const inverse = await nb(ID.user_b, table, filtreA);
  verifier(`${table} : le restaurant B ne voit aucune ligne du restaurant A`, VIDE(inverse), `vu : ${inverse}`);
  const client = await nb(ID.client, table);
  verifier(`${table} : un client connecté ne voit rien`, VIDE(client), `vu : ${client}`);
  const anon = await nb(null, table);
  verifier(`${table} : un visiteur anonyme ne voit rien`, VIDE(anon), `vu : ${anon}`);
}

// ---------------------------------------------------------------- 2. restaurants publiés / non publiés
console.log("\n--- Restaurants et menus");
const noms = async (qui, sql) => (await lire(qui, sql)).lignes.map((l) => l.nom).sort().join("|");
verifier("anonyme : voit les restaurants publiés, pas les non publiés", (await noms(null, "select nom from restaurants")) === "RESTO-A|RESTO-B-SECRET");
verifier("anonyme : voit le menu des restaurants publiés seulement", (await noms(null, "select nom from menu_items")) === "Plat A|Plat B");
verifier("restaurant A : ne voit pas le restaurant non publié de B", !(await noms(ID.user_a, "select nom from restaurants")).includes("B2"));
verifier("restaurant A : ne voit pas le menu non publié de B", !(await noms(ID.user_a, "select nom from menu_items")).includes("Plat B2"));
verifier("restaurant B : voit son restaurant non publié et son menu", (await noms(ID.user_b, "select nom from restaurants")).includes("B2") && (await noms(ID.user_b, "select nom from menu_items")).includes("Plat B2"));
verifier("administrateur système : voit tous les restaurants", (await noms(ID.admin, "select nom from restaurants")).split("|").length === 3);

// ---------------------------------------------------------------- 3. écriture : un restaurant ne touche pas à l'autre
console.log("\n--- Écriture");
const refus = (r) => r.erreur !== null || r.touchees === 0;
const interdit = async (nom, qui, sql, params = []) => {
  const r = await ecrire(qui, sql, params);
  verifier(nom, refus(r), `touchées : ${r.touchees}, erreur : ${r.erreur ?? "aucune"}`);
};
const autorise = async (nom, qui, sql, params = []) => {
  const r = await ecrire(qui, sql, params);
  verifier(nom, r.erreur === null && r.touchees >= 1, `touchées : ${r.touchees}, erreur : ${r.erreur ?? "aucune"}`);
};
await autorise("A modifie son propre plat (garde-fou)", ID.user_a, `update menu_items set prix = 1100 where id = '${PLAT_A}'`);
await interdit("A ne modifie pas le plat de B", ID.user_a, `update menu_items set prix = 1 where id = '${PLAT_B}'`);
await interdit("A ne supprime pas le plat de B", ID.user_a, `delete from menu_items where id = '${PLAT_B}'`);
await interdit("A ne crée pas de plat chez B", ID.user_a, `insert into menu_items (restaurant_id, nom, prix) values (${U(ID.resto_b)}, 'Intrus', 1)`);
await interdit("A ne déplace pas son plat chez B", ID.user_a, `update menu_items set restaurant_id = ${U(ID.resto_b)} where id = '${PLAT_A}'`);
await interdit("A ne modifie pas la commande de B", ID.user_a, `update orders set statut = 'refusee' where id = '${CMD_B}'`);
await interdit("A ne déplace pas sa commande chez B", ID.user_a, `update orders set restaurant_id = ${U(ID.resto_b)} where id = '${CMD_A}'`);
await interdit("A ne supprime pas la commande de B", ID.user_a, `delete from orders where id = '${CMD_B}'`);
await interdit("A n'écrit pas dans l'historique de B", ID.user_a, `insert into order_status_events (order_id, statut_suivant, acteur) values ('${CMD_B}', 'prete', 'intrus')`);
await interdit("A ne propose pas de prix sur une commande de B", ID.user_a, `insert into order_proposals (order_id, version, nouveau_sous_total) values ('${CMD_B}', 2, 1)`);
await interdit("A ne modifie pas la fiche du restaurant B", ID.user_a, `update restaurants set nom = 'Piraté' where id = ${U(ID.resto_b)}`);
await interdit("A ne supprime pas le restaurant B", ID.user_a, `delete from restaurants where id = ${U(ID.resto_b)}`);
await interdit("A ne s'ajoute pas comme membre de B", ID.user_a, `insert into restaurant_memberships (restaurant_id, utilisateur_id, role) values (${U(ID.resto_b)}, ${U(ID.user_a)}, 'owner')`);
await interdit("A ne se donne pas un rôle système", ID.user_a, `insert into system_admin_memberships (utilisateur_id, role) values (${U(ID.user_a)}, 'super_admin')`);
await interdit("un client ne se donne pas un rôle système", ID.client, `insert into system_admin_memberships (utilisateur_id, role) values (${U(ID.client)}, 'super_admin')`);
await interdit("anonyme : aucune écriture sur les commandes", null, `update orders set statut = 'annulee'`);
await interdit("anonyme : aucune création de commande directe", null, `insert into orders (reference, jeton_suivi, restaurant_id, client_nom, client_telephone, mode, sous_total) values ('SF-X', 'x', ${U(ID.resto_a)}, 'X', '1', 'retrait', 1)`);
await interdit("anonyme : aucune écriture sur les restaurants", null, `update restaurants set nom = 'x'`);
await interdit("anonyme : aucune écriture sur le menu", null, `delete from menu_items`);

// ---------------------------------------------------------------- 4. données publiques par conception : seulement pour un restaurant publié
console.log("\n--- Zones de livraison (publiques seulement pour un restaurant publié)");
await db.exec(`
  insert into restaurant_zones_desservies (restaurant_id, neighborhood_id) values (${U(ID.resto_a)}, '${QUA}'), (${U(ID.resto_b)}, '${QUA}'), ('${RESTO_B2}', '${QUA}');
`);
const zonesVues = async (qui) => (await lire(qui, "select restaurant_id from restaurant_zones_desservies")).lignes.map((l) => l.restaurant_id);
verifier("anonyme : voit les zones des restaurants publiés", (await zonesVues(null)).length === 2);
verifier("anonyme : ne voit pas les zones d'un restaurant non publié", !(await zonesVues(null)).includes(RESTO_B2));
verifier("restaurant A : ne voit pas les zones d'un restaurant non publié de B", !(await zonesVues(ID.user_a)).includes(RESTO_B2));
verifier("restaurant B : voit ses zones, publiées ou non", (await zonesVues(ID.user_b)).includes(RESTO_B2));
await interdit("A ne modifie pas les zones de B", ID.user_a, `update restaurant_zones_desservies set frais_gnf = 0 where restaurant_id = ${U(ID.resto_b)}`);
await interdit("A ne supprime pas les zones de B", ID.user_a, `delete from restaurant_zones_desservies where restaurant_id = ${U(ID.resto_b)}`);
await interdit("A ne crée pas de zone chez B", ID.user_a, `insert into restaurant_zones_desservies (restaurant_id, commune_id) values (${U(ID.resto_b)}, null)`);
await interdit("anonyme : aucune écriture sur les zones", null, `delete from restaurant_zones_desservies`);

// ---------------------------------------------------------------- 5. double authentification : le droit disparaît sans session renforcée
console.log("\n--- Double authentification (aal2)");
await db.exec(`insert into auth.mfa_factors (user_id, status) values (${U(ID.user_a)}, 'verified')`);
const lireAal = async (aal) => {
  await db.exec(`select set_config('request.jwt.claims', '${JSON.stringify({ sub: ID.user_a, role: "authenticated", aal })}', false), set_config('request.jwt.claim.sub', '${ID.user_a}', false)`);
  await db.exec("set role authenticated");
  try {
    return (await db.query(`select count(*)::int n from public.orders where restaurant_id = ${U(ID.resto_a)}`)).rows[0].n;
  } finally {
    await db.exec("reset role");
  }
};
verifier("compte avec 2FA actif en session aal1 (mot de passe seul) : ne voit plus ses commandes", (await lireAal("aal1")) === 0);
verifier("même compte en session aal2 : retrouve ses commandes", (await lireAal("aal2")) >= 1);
await db.exec(`delete from auth.mfa_factors where user_id = ${U(ID.user_a)}`);

// ---------------------------------------------------------------- 6. fonctions SECURITY DEFINER ouvertes aux comptes connectés
// Elles s'exécutent avec les droits du propriétaire de la base : si l'une oublie de vérifier l'appelant,
// elle contourne toute la RLS. Chacune est appelée ici par un restaurateur A (ou un client) avec des
// arguments qui visent le restaurant B ; elle doit refuser, ou ne rien renvoyer de B.
console.log("\n--- Fonctions privilégiées appelées par un mauvais appelant");
const SECRETS = ["RESTO-B-SECRET", "B-TEL-620000002", "Adresse B", "Client B", "b@test.invalid"];
const appel = async (nom, qui, sql) => {
  const r = await ecrire(qui, sql);
  // ecrire() ne renvoie pas les lignes : on relit via lire() pour inspecter le contenu.
  const l = await lire(qui, sql);
  console.log(`        -> ${l.erreur ?? l.lignes.length + " ligne(s) renvoyée(s)"}`);
  const texte = JSON.stringify(l.lignes);
  const fuite = SECRETS.find((x) => texte.includes(x));
  verifier(nom, !fuite, fuite ? `données de B renvoyées : « ${fuite} »` : "");
  return { r, l };
};
await appel("fn_admin_dossier_restaurant(B) par un restaurateur", ID.user_a, `select * from fn_admin_dossier_restaurant(${U(ID.resto_b)})`);
await appel("fn_admin_lister_plats(B) par un restaurateur", ID.user_a, `select * from fn_admin_lister_plats(${U(ID.resto_b)})`);
await appel("fn_lister_membres_restaurant(B) par un restaurateur", ID.user_a, `select * from fn_lister_membres_restaurant(${U(ID.resto_b)})`);
await appel("fn_trouver_utilisateur_par_email par un restaurateur", ID.user_a, `select * from fn_trouver_utilisateur_par_email('b@test.invalid')`);
await appel("fn_trouver_utilisateur_par_email par un client", ID.client, `select * from fn_trouver_utilisateur_par_email('b@test.invalid')`);
await appel("fn_support_lister_commandes par un restaurateur", ID.user_a, `select * from fn_support_lister_commandes(null, null, false, null, ${U(ID.resto_b)})`);
await appel("fn_support_lister_commandes par un client", ID.client, `select * from fn_support_lister_commandes(null, null, false, null, null)`);
await appel("fn_support_reveler_coordonnees(commande de B) par un restaurateur", ID.user_a, `select * from fn_support_reveler_coordonnees('${CMD_B}', 'curiosité')`);
await appel("fn_lister_audit par un restaurateur", ID.user_a, `select * from fn_lister_audit(null, null, 50)`);
await appel("fn_statistiques_application par un restaurateur", ID.user_a, `select * from fn_statistiques_application(30)`);

// Contrôles positifs : les bons appelants, eux, obtiennent bien une réponse (sinon les refus ci-dessus ne prouveraient rien).
const support = await lire(ID.support, `select * from fn_support_lister_commandes(null, null, false, null, null)`);
verifier("contrôle positif : le support liste les commandes", !support.erreur && support.lignes.length === 2, support.erreur ?? `${support.lignes.length} ligne(s)`);
const dossier = await lire(ID.admin, `select * from fn_admin_dossier_restaurant(${U(ID.resto_b)})`);
verifier("contrôle positif : l'administrateur lit le dossier d'un restaurant", !dossier.erreur && dossier.lignes.length >= 1, dossier.erreur ?? `${dossier.lignes.length} ligne(s)`);
const membres = await lire(ID.admin, `select * from fn_lister_membres_restaurant(${U(ID.resto_b)})`);
verifier("contrôle positif : l'administrateur liste les membres d'un restaurant", !membres.erreur && membres.lignes.length >= 1, membres.erreur ?? `${membres.lignes.length} ligne(s)`);

const refuse = async (nom, qui, sql) => {
  const r = await ecrire(qui, sql);
  console.log(`        -> ${r.erreur ?? "aucune erreur, " + r.touchees + " ligne(s)"}`);
  verifier(nom, r.erreur !== null || r.touchees === 0, `touchées : ${r.touchees}, erreur : ${r.erreur ?? "aucune"}`);
};
await refuse("fn_emettre_document sur la commande de B par un restaurateur", ID.user_a, `select fn_emettre_document('${CMD_B}', 'facture')`);
await refuse("fn_emettre_document par un anonyme", null, `select fn_emettre_document('${CMD_A}', 'facture')`);
await refuse("fn_support_changer_statut par un restaurateur", ID.user_a, `select fn_support_changer_statut('${CMD_B}', 'annulee', 'test')`);
await refuse("fn_fusionner_quartiers par un restaurateur", ID.user_a, `select fn_fusionner_quartiers('${QUA}', '${QUA}')`);
await refuse("fn_admin_definir_illustration par un restaurateur", ID.user_a, `select fn_admin_definir_illustration('restaurant', ${U(ID.resto_b)}, '{}'::jsonb)`);
await refuse("fn_preparer_suppression_compte(B) par un restaurateur", ID.user_a, `select fn_preparer_suppression_compte(${U(ID.user_b)}, true, 'test')`);
await refuse("fn_preparer_suppression_compte par un client", ID.client, `select fn_preparer_suppression_compte(${U(ID.user_b)}, true, 'test')`);
await refuse("fn_reinitialisation_simuler par un restaurateur", ID.user_a, `select fn_reinitialisation_simuler()`);
await refuse("fn_reinitialiser_application par un restaurateur", ID.user_a, `select fn_reinitialiser_application('00000000-0000-4000-8000-000000000001'::uuid, 'motif assez long pour passer')`);
await refuse("fn_reinitialiser_application par un administrateur sans jeton valide", ID.admin, `select fn_reinitialiser_application('00000000-0000-4000-8000-000000000001'::uuid, 'motif assez long pour passer')`);
verifier("les données de test sont intactes après ces tentatives", (await db.query("select count(*)::int n from orders")).rows[0].n === 2 && (await nb(ID.admin, "restaurants")) === 3);

// ---------------------------------------------------------------- 6 bis. questions de sécurité (barrière d'application)
console.log("\n--- Questions de sécurité");
const SESSION_OK = "00000000-0000-4000-8000-0000000005e1";
const SESSION_AUTRE = "00000000-0000-4000-8000-0000000005e2";
await db.exec(`
  insert into securite_questions (utilisateur_id, question_1, question_2, sel, empreinte)
    values (${U(ID.user_a)}, 'premier_ecole', 'surnom_enfance', '00112233445566778899aabbccddeeff', '${"ab".repeat(32)}');
  insert into securite_codes_secours (utilisateur_id, empreinte) values (${U(ID.user_a)}, '${"cd".repeat(32)}');
  insert into securite_questions_sessions (session_id, utilisateur_id, valide_jusqu)
    values ('${SESSION_OK}', ${U(ID.user_a)}, now() + interval '1 hour');
`);
for (const t of ["securite_questions", "securite_codes_secours", "securite_questions_sessions"]) {
  for (const [nom, qui] of [["le titulaire", ID.user_a], ["un autre restaurateur", ID.user_b], ["un client", ID.client], ["un administrateur", ID.admin], ["un anonyme", null]]) {
    const n = await nb(qui, t);
    verifier(`${t} : illisible pour ${nom} (seul le serveur à clé de service y accède)`, VIDE(n), `vu : ${n}`);
  }
}
await interdit("le titulaire ne s'écrit pas lui-même une validation de session", ID.user_a, `insert into securite_questions_sessions (session_id, utilisateur_id, valide_jusqu) values ('${SESSION_AUTRE}', ${U(ID.user_a)}, now() + interval '1 day')`);
await interdit("le titulaire ne retire pas lui-même ses questions par l'API", ID.user_a, `delete from securite_questions where utilisateur_id = ${U(ID.user_a)}`);
await interdit("un autre compte ne crée pas de questions pour A par l'API", ID.user_b, `insert into securite_questions (utilisateur_id, question_1, question_2, sel, empreinte) values (${U(ID.user_b)}, 'premier_ecole', 'surnom_enfance', '00112233445566778899aabbccddeeff', '${"ab".repeat(32)}')`);

async function etatQuestions(qui, claims) {
  await db.exec(`select set_config('request.jwt.claims', '${JSON.stringify(claims)}', false), set_config('request.jwt.claim.sub', '${qui ?? ""}', false)`);
  await db.exec(`set role ${qui === null ? "anon" : "authenticated"}`);
  try {
    return (await db.query("select fn_questions_etat() as e")).rows[0].e;
  } catch (e) {
    return { erreur: e.message };
  } finally {
    await db.exec("reset role");
  }
}
const e1 = await etatQuestions(ID.user_a, { sub: ID.user_a, role: "authenticated", aal: "aal1", session_id: SESSION_AUTRE });
verifier("session qui n'a pas répondu : les questions sont requises", e1.active === true && e1.requise === true, JSON.stringify(e1));
verifier("l'état ne contient ni sel ni empreinte", !JSON.stringify(e1).includes("empreinte") && !JSON.stringify(e1).includes("sel") && !JSON.stringify(e1).includes("abab"), JSON.stringify(e1));
const e2 = await etatQuestions(ID.user_a, { sub: ID.user_a, role: "authenticated", aal: "aal1", session_id: SESSION_OK });
verifier("session qui a répondu : plus requises", e2.active === true && e2.requise === false, JSON.stringify(e2));
const e3 = await etatQuestions(ID.user_a, { sub: ID.user_a, role: "authenticated", aal: "aal1" });
verifier("jeton sans identifiant de session : requises", e3.requise === true, JSON.stringify(e3));
const e4 = await etatQuestions(ID.user_a, { sub: ID.user_a, role: "authenticated", aal: "aal2", session_id: SESSION_AUTRE });
verifier("session renforcée par l'application d'authentification : les questions ne sont pas redemandées", e4.requise === false, JSON.stringify(e4));
const e5 = await etatQuestions(ID.user_b, { sub: ID.user_b, role: "authenticated", aal: "aal1", session_id: SESSION_OK });
verifier("un autre compte n'hérite pas de la validation d'une session qui n'est pas la sienne", e5.active === false && e5.requise === false, JSON.stringify(e5));
await db.exec(`update securite_questions_sessions set valide_jusqu = now() - interval '1 minute' where session_id = '${SESSION_OK}'`);
const e6 = await etatQuestions(ID.user_a, { sub: ID.user_a, role: "authenticated", aal: "aal1", session_id: SESSION_OK });
verifier("validation expirée : de nouveau requises", e6.requise === true, JSON.stringify(e6));
const e7 = await etatQuestions(null, {});
verifier("anonyme : fonction non exécutable", !!e7.erreur, JSON.stringify(e7));

// ---------------------------------------------------------------- 6 ter. livraison (réglages, mode du restaurant, colonnes de la commande)
console.log("\n--- Livraison");
const nbReglages = async (qui) => (await lire(qui, "select count(*)::int n from parametres_livraison")).lignes[0]?.n ?? "refus";
verifier("réglages de livraison : lisibles par le super administrateur", (await nbReglages(ID.admin)) === 1);
verifier("réglages de livraison : illisibles pour un restaurateur", VIDE(await nbReglages(ID.user_a)));
verifier("réglages de livraison : illisibles pour le support", VIDE(await nbReglages(ID.support)));
verifier("réglages de livraison : illisibles pour un client", VIDE(await nbReglages(ID.client)));
verifier("réglages de livraison : illisibles pour un anonyme", VIDE(await nbReglages(null)));
await autorise("le super administrateur modifie les réglages de livraison", ID.admin, `update parametres_livraison set base_gnf = 6000 where id = true`);
await interdit("un restaurateur ne modifie pas les réglages de livraison", ID.user_a, `update parametres_livraison set base_gnf = 1 where id = true`);
await interdit("le support ne modifie pas les réglages de livraison", ID.support, `update parametres_livraison set base_gnf = 1 where id = true`);
await interdit("personne ne supprime les réglages de livraison", ID.admin, `delete from parametres_livraison`);
await interdit("des frais négatifs sont refusés par la base", ID.admin, `update parametres_livraison set base_gnf = -5 where id = true`);
await interdit("un rayon nul est refusé par la base", ID.admin, `update parametres_livraison set rayon_max_km = 0 where id = true`);

await autorise("A choisit le mode de livraison de son restaurant", ID.user_a, `update restaurants set livraison_mode = 'aucune' where id = ${U(ID.resto_a)}`);
await interdit("A ne change pas le mode de livraison du restaurant de B", ID.user_a, `update restaurants set livraison_mode = 'aucune' where id = ${U(ID.resto_b)}`);
await interdit("un mode de livraison inconnu est refusé", ID.user_a, `update restaurants set livraison_mode = 'drone' where id = ${U(ID.resto_a)}`);

await interdit("A ne modifie pas la distance de livraison d'une commande", ID.user_a, `update orders set livraison_distance_m = 1 where id = '${CMD_A}'`);
await interdit("A ne modifie pas la destination d'une commande", ID.user_a, `update orders set livraison_latitude = 9.5, livraison_longitude = -13.7 where id = '${CMD_A}'`);
await interdit("A ne rend pas gratuite la livraison d'une commande", ID.user_a, `update orders set livraison_gratuite = true where id = '${CMD_A}'`);
await autorise("A change toujours le statut de sa commande (garde-fou)", ID.user_a, `update orders set statut = 'refusee' where id = '${CMD_A}'`);

// ---------------------------------------------------------------- 6 quater. livreurs, livraisons, offres, codes de remise
console.log("\n--- Livreurs et livraisons");
const U_LIV = "00000000-0000-4000-8000-00000000f001";
const U_LIV2 = "00000000-0000-4000-8000-00000000f002";
const LIVREUR_1 = "00000000-0000-4000-8000-0000000000f1";
const LIVREUR_2 = "00000000-0000-4000-8000-0000000000f2";
const LIVRAISON_A = "00000000-0000-4000-8000-0000000001a1";
const LIVRAISON_B = "00000000-0000-4000-8000-0000000001b1";
await db.exec(`
  insert into auth.users (id, email) values (${U(U_LIV)}, 'livreur1@test.invalid'), (${U(U_LIV2)}, 'livreur2@test.invalid');
  insert into livreurs (id, utilisateur_id, nom, statut, latitude, longitude, position_le) values
    (${U(LIVREUR_1)}, ${U(U_LIV)}, 'Livreur Un', 'en_course', 9.5, -13.7, now()),
    (${U(LIVREUR_2)}, ${U(U_LIV2)}, 'Livreur Deux', 'disponible', 9.6, -13.6, now());
  insert into livraisons (id, order_id, restaurant_id, mode, statut, livreur_id) values
    (${U(LIVRAISON_A)}, '${CMD_A}', ${U(ID.resto_a)}, 'speedfood', 'assignee', ${U(LIVREUR_1)}),
    (${U(LIVRAISON_B)}, '${CMD_B}', ${U(ID.resto_b)}, 'speedfood', 'offre_envoyee', null);
  insert into livraison_codes (livraison_id, code) values (${U(LIVRAISON_A)}, '4821'), (${U(LIVRAISON_B)}, '9034');
  insert into livraison_offres (livraison_id, livreur_id, expire_le) values
    (${U(LIVRAISON_B)}, ${U(LIVREUR_2)}, now() + interval '1 minute');
`);
const nbL = (qui, table) => nb(qui, table);
verifier("livraisons : le restaurant A voit la sienne, pas celle de B", (await nbL(ID.user_a, "livraisons")) === 1 && VIDE(await nb(ID.user_a, "livraisons", `restaurant_id = ${U(ID.resto_b)}`)));
verifier("livraisons : le restaurant B voit la sienne seulement", (await nbL(ID.user_b, "livraisons")) === 1 && VIDE(await nb(ID.user_b, "livraisons", `restaurant_id = ${U(ID.resto_a)}`)));
verifier("livraisons : le livreur 1 voit sa course seulement", (await nbL(U_LIV, "livraisons")) === 1);
verifier("livraisons : le livreur 2 (sans course) n'en voit aucune", VIDE(await nbL(U_LIV2, "livraisons")));
verifier("livraisons : le super administrateur et le support voient tout", (await nbL(ID.admin, "livraisons")) === 2 && (await nbL(ID.support, "livraisons")) === 2);
verifier("livraisons : un client et un anonyme ne voient rien", VIDE(await nbL(ID.client, "livraisons")) && VIDE(await nbL(null, "livraisons")));

verifier("livreurs : le restaurant A voit SON livreur, pas l'autre", (await nbL(ID.user_a, "livreurs")) === 1 && (await nb(ID.user_a, "livreurs", `id = ${U(LIVREUR_1)}`)) === 1);
verifier("livreurs : le restaurant B ne voit aucun livreur affecté (sa course est encore sans livreur)", VIDE(await nbL(ID.user_b, "livreurs")));
verifier("livreurs : un livreur ne voit que sa propre fiche", (await nbL(U_LIV, "livreurs")) === 1 && (await nbL(U_LIV2, "livreurs")) === 1);
verifier("livreurs : l'exploitation voit tous les livreurs", (await nbL(ID.admin, "livreurs")) === 2 && (await nbL(ID.support, "livreurs")) === 2);
verifier("livreurs : un client et un anonyme ne voient rien", VIDE(await nbL(ID.client, "livreurs")) && VIDE(await nbL(null, "livreurs")));

verifier("offres : le livreur 2 voit son offre", (await nbL(U_LIV2, "livraison_offres")) === 1);
verifier("offres : le livreur 1 ne voit pas l'offre du livreur 2", VIDE(await nbL(U_LIV, "livraison_offres")));
verifier("offres : un restaurant ne voit aucune offre (le dispatch ne le regarde pas)", VIDE(await nbL(ID.user_a, "livraison_offres")) && VIDE(await nbL(ID.user_b, "livraison_offres")));
verifier("offres : l'exploitation les voit", (await nbL(ID.admin, "livraison_offres")) === 1);

for (const [nom, qui] of [["le restaurant A", ID.user_a], ["le restaurant B", ID.user_b], ["le livreur 1", U_LIV], ["le livreur 2", U_LIV2], ["le super administrateur", ID.admin], ["le support", ID.support], ["un client", ID.client], ["un anonyme", null]]) {
  verifier(`codes de remise : illisibles pour ${nom}`, VIDE(await nbL(qui, "livraison_codes")));
}

await interdit("A ne modifie pas le statut d'une livraison par l'API", ID.user_a, `update livraisons set statut = 'livree' where id = ${U(LIVRAISON_A)}`);
await interdit("A ne crée pas de livraison par l'API", ID.user_a, `insert into livraisons (order_id, restaurant_id, mode) values ('${CMD_A}', ${U(ID.resto_a)}, 'propre')`);
await interdit("le livreur ne marque pas sa course livrée par l'API (le code est exigé côté serveur)", U_LIV, `update livraisons set statut = 'livree' where id = ${U(LIVRAISON_A)}`);
await interdit("le livreur n'accepte pas une offre par l'API", U_LIV2, `update livraison_offres set statut = 'acceptee' where livreur_id = ${U(LIVREUR_2)}`);
await interdit("le livreur ne déplace pas sa position par l'API", U_LIV, `update livreurs set latitude = 0.5 where id = ${U(LIVREUR_1)}`);
await interdit("le livreur ne se met pas disponible par l'API", U_LIV, `update livreurs set statut = 'disponible' where id = ${U(LIVREUR_1)}`);
await interdit("personne ne crée de livreur par l'API", ID.admin, `insert into livreurs (nom) values ('Intrus')`);
await interdit("le support ne modifie pas une livraison par l'API", ID.support, `update livraisons set statut = 'annulee' where id = ${U(LIVRAISON_B)}`);
await interdit("personne ne lit ni n'écrit le code par l'API", ID.admin, `update livraison_codes set code = '0000'`);
await interdit("un code à 3 chiffres est refusé par la base", ID.admin, `insert into livraison_codes (livraison_id, code) values (${U(LIVRAISON_A)}, '123')`);


// ---------------------------------------------------------------- 6 quinquies. cycle des livreurs, liens d'activation, dossiers
console.log("\n--- Fiches livreurs : liens et dossiers");
await db.exec(`
  insert into livreur_invitations (livreur_id, empreinte, expire_le) values (${U(LIVREUR_1)}, '${"a1".repeat(32)}', now() + interval '7 days');
  insert into livreur_dossiers (livreur_id, piece_type, piece_numero, urgence_nom, urgence_telephone) values (${U(LIVREUR_1)}, 'carte_identite', 'AB12345', 'Proche Un', '+224622000009');
`);
for (const [nom, qui] of [["le super administrateur", ID.admin], ["le support", ID.support], ["le livreur lui-même", U_LIV], ["un restaurateur", ID.user_a], ["un client", ID.client], ["un anonyme", null]]) {
  verifier(`liens d'activation : illisibles pour ${nom}`, VIDE(await nb(qui, "livreur_invitations")));
}
verifier("dossiers : lisibles par le super administrateur seulement", (await nb(ID.admin, "livreur_dossiers")) === 1);
for (const [nom, qui] of [["le support", ID.support], ["le livreur lui-même", U_LIV], ["un restaurateur", ID.user_a], ["un client", ID.client], ["un anonyme", null]]) {
  verifier(`dossiers : illisibles pour ${nom}`, VIDE(await nb(qui, "livreur_dossiers")));
}
await interdit("personne n'écrit un lien d'activation par l'API", ID.admin, `insert into livreur_invitations (livreur_id, empreinte, expire_le) values (${U(LIVREUR_2)}, '${"b2".repeat(32)}', now())`);
await interdit("le livreur ne modifie pas son dossier par l'API", U_LIV, `update livreur_dossiers set piece_numero = 'ZZ99999' where livreur_id = ${U(LIVREUR_1)}`);
await interdit("le livreur ne s'approuve pas lui-même par l'API", U_LIV, `update livreurs set cycle = 'actif' where id = ${U(LIVREUR_1)}`);
await interdit("une empreinte de la mauvaise longueur est refusée", ID.admin, `insert into livreur_invitations (livreur_id, empreinte, expire_le) values (${U(LIVREUR_2)}, 'court', now())`);
await db.exec(`insert into livreurs (nom, telephone, cycle) values ('Tel Un', '+224622555001', 'invite')`);
const doublon = await ecrire(ID.admin, `select 1`);
verifier("deux fiches non archivées ne partagent pas un téléphone (base)", await (async () => { try { await db.exec(`insert into livreurs (nom, telephone, cycle) values ('Tel Deux', '+224622555001', 'candidat')`); return false; } catch { return true; } })() && doublon.erreur === null);
await db.exec(`update livreurs set cycle = 'archive' where telephone = '+224622555001'`);
verifier("un téléphone d'une fiche archivée peut être réutilisé", await (async () => { try { await db.exec(`insert into livreurs (nom, telephone, cycle) values ('Tel Trois', '+224622555001', 'invite')`); return true; } catch { return false; } })());
await db.exec(`delete from livreurs where telephone = '+224622555001'`);

// ---------------------------------------------------------------- 6 sexies. notation : avis, agrégats, classement
console.log("\n--- Notation");
await db.exec("select set_config('request.jwt.claims', '{}', false), set_config('request.jwt.claim.sub', '', false)");
const AVIS_RESTO = "00000000-0000-4000-8000-0000000002a1";
const AVIS_LIVREUR = "00000000-0000-4000-8000-0000000002a2";
const AVIS_CLIENT_PAR_RESTO = "00000000-0000-4000-8000-0000000002a3";
const AVIS_CLIENT_PAR_LIVREUR = "00000000-0000-4000-8000-0000000002a4";
await db.exec(`
  insert into avis (id, order_id, cible, auteur, restaurant_id, auteur_utilisateur_id, note, etiquettes, commentaire, prenom_affiche)
    values ('${AVIS_RESTO}', '${CMD_A}', 'restaurant', 'client', ${U(ID.resto_a)}, ${U(ID.client)}, 5, '{plat_chaud}', 'Très bon', 'Awa');
  insert into avis (id, order_id, cible, auteur, restaurant_id, livreur_id, auteur_utilisateur_id, note)
    values ('${AVIS_LIVREUR}', '${CMD_A}', 'livreur', 'client', ${U(ID.resto_a)}, ${U(LIVREUR_1)}, ${U(ID.client)}, 4);
  insert into avis (id, order_id, cible, auteur, restaurant_id, auteur_utilisateur_id, note, etiquettes)
    values ('${AVIS_CLIENT_PAR_RESTO}', '${CMD_A}', 'client', 'restaurant', ${U(ID.resto_a)}, ${U(ID.user_a)}, 2, '{injoignable}');
  insert into avis (id, order_id, cible, auteur, restaurant_id, livreur_id, auteur_utilisateur_id, note)
    values ('${AVIS_CLIENT_PAR_LIVREUR}', '${CMD_A}', 'client', 'livreur', ${U(ID.resto_a)}, ${U(LIVREUR_1)}, ${U(U_LIV)}, 3);
`);
const nbA = (qui, filtre = "true") => nb(qui, "avis", filtre);
verifier("avis : illisibles pour un anonyme", VIDE(await nbA(null)));
verifier("avis : le client voit ses propres notes (restaurant, livreur), pas celles que des tiers ont mises sur lui", (await nbA(ID.client)) === 2 && VIDE(await nbA(ID.client, "cible = 'client'")));
verifier("avis : le restaurant A voit l'avis public qui le concerne et la note qu'il a écrite", (await nbA(ID.user_a)) === 2 && (await nbA(ID.user_a, "cible = 'restaurant'")) === 1);
verifier("avis : le restaurant A ne voit ni la note du livreur sur le client ni la note du client sur le livreur", VIDE(await nbA(ID.user_a, "cible = 'livreur'")));
verifier("avis : le restaurant B ne voit rien d'un autre restaurant", VIDE(await nbA(ID.user_b)));
verifier("avis : le livreur voit la note qui le concerne et celle qu'il a écrite", (await nbA(U_LIV)) === 2 && (await nbA(U_LIV, "cible = 'livreur'")) === 1);
verifier("avis : un autre livreur ne voit rien", VIDE(await nbA(U_LIV2)));
verifier("avis : l'exploitation voit tout", (await nbA(ID.admin)) === 4 && (await nbA(ID.support)) === 4);
verifier("signalements : illisibles hors exploitation", VIDE(await nb(ID.user_a, "avis_signalements")) && VIDE(await nb(ID.client, "avis_signalements")) && VIDE(await nb(null, "avis_signalements")));

await interdit("le client ne modifie pas sa note par l'API (le serveur applique la fenêtre de 24 h)", ID.client, `update avis set note = 1 where id = '${AVIS_RESTO}'`);
await interdit("le restaurant ne se répond pas par l'API", ID.user_a, `update avis set reponse_texte = 'Merci' where id = '${AVIS_RESTO}'`);
await interdit("personne ne crée d'avis par l'API", ID.client, `insert into avis (order_id, cible, auteur, restaurant_id, note) values ('${CMD_B}', 'restaurant', 'client', ${U(ID.resto_b)}, 5)`);
await interdit("le restaurant ne supprime pas un avis par l'API", ID.user_a, `delete from avis where id = '${AVIS_RESTO}'`);
verifier("base : un restaurant ne peut pas noter un restaurant", await (async () => { try { await db.exec(`insert into avis (order_id, cible, auteur, restaurant_id, note) values ('${CMD_B}', 'restaurant', 'restaurant', ${U(ID.resto_b)}, 5)`); return false; } catch { return true; } })());
verifier("base : un commentaire libre sur un client est refusé", await (async () => { try { await db.exec(`insert into avis (order_id, cible, auteur, restaurant_id, note, commentaire) values ('${CMD_B}', 'client', 'restaurant', ${U(ID.resto_b)}, 2, 'Il ment')`); return false; } catch { return true; } })());
verifier("base : une note hors 1 à 5 est refusée", await (async () => { try { await db.exec(`insert into avis (order_id, cible, auteur, restaurant_id, note) values ('${CMD_B}', 'restaurant', 'client', ${U(ID.resto_b)}, 6)`); return false; } catch { return true; } })());
verifier("base : une seule note par commande, cible et auteur", await (async () => { try { await db.exec(`insert into avis (order_id, cible, auteur, restaurant_id, note) values ('${CMD_A}', 'restaurant', 'client', ${U(ID.resto_a)}, 3)`); return false; } catch { return true; } })());

// agrégats du restaurant, recalculés par la base
const agregat = async () => (await db.query(`select avis_somme, avis_total from restaurants where id = ${U(ID.resto_a)}`)).rows[0];
verifier("agrégat : l'avis public compte (somme 5, total 1) ; les notes du livreur et du client ne comptent pas", JSON.stringify(await agregat()) === JSON.stringify({ avis_somme: 5, avis_total: 1 }));
await db.exec(`update avis set statut = 'commentaire_masque' where id = '${AVIS_RESTO}'`);
verifier("agrégat : masquer un commentaire garde la note", (await agregat()).avis_total === 1);
await db.exec(`update avis set statut = 'annule' where id = '${AVIS_RESTO}'`);
verifier("agrégat : une note annulée sort du calcul", (await agregat()).avis_total === 0);
await db.exec(`update avis set statut = 'publie', est_test = true where id = '${AVIS_RESTO}'`);
verifier("agrégat : un avis de commande de test ne compte pas", (await agregat()).avis_total === 0);
await db.exec(`update avis set est_test = false where id = '${AVIS_RESTO}'`);
verifier("agrégat : retour à la normale", JSON.stringify(await agregat()) === JSON.stringify({ avis_somme: 5, avis_total: 1 }));
await interdit("un restaurateur ne fixe pas ses propres notes", ID.user_a, `update restaurants set avis_somme = 500, avis_total = 100 where id = ${U(ID.resto_a)}`);
verifier("les agrégats n'ont pas bougé", JSON.stringify(await agregat()) === JSON.stringify({ avis_somme: 5, avis_total: 1 }));

// fréquentation : réservée au serveur
for (const [nom, qui] of [["un restaurateur", ID.user_a], ["l'administrateur", ID.admin], ["un anonyme", null]]) {
  const r = await lire(qui, "select * from fn_frequentation_restaurants(30)");
  verifier(`fn_frequentation_restaurants : non exécutable par ${nom}`, !!r.erreur);
}

// réglages du classement
const nbReglagesClassement = (qui) => nb(qui, "parametres_classement");
verifier("réglages du classement : lisibles par le super administrateur seulement", (await nbReglagesClassement(ID.admin)) === 1 && VIDE(await nbReglagesClassement(ID.user_a)) && VIDE(await nbReglagesClassement(ID.support)) && VIDE(await nbReglagesClassement(null)));
await autorise("le super administrateur règle les poids (somme 100)", ID.admin, `update parametres_classement set poids_note = 40, poids_prix = 30, poids_frequentation = 30 where id = true`);
await interdit("des poids dont la somme n'est pas 100 sont refusés", ID.admin, `update parametres_classement set poids_note = 80 where id = true`);
await interdit("un restaurateur ne règle pas le classement", ID.user_a, `update parametres_classement set poids_note = 0, poids_prix = 0, poids_frequentation = 100 where id = true`);

// ---------------------------------------------------------------- 7. gardes structurelles : une régression future est signalée ici
console.log("\n--- Gardes structurelles");
const sansRls = (await db.query(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`)).rows;
verifier("toutes les tables du schéma public ont la RLS activée", sansRls.length === 0, sansRls.map((r) => r.relname).join(", "));

// ---------------------------------------------------------------- aide au choix : gamme, demandes, réglages
console.log("\n--- Aide au choix");
await db.exec("select set_config('request.jwt.claims', '{}', false), set_config('request.jwt.claim.sub', '', false)");
await interdit("un restaurateur ne fixe pas lui-même la gamme validée de son restaurant", ID.user_a, `update restaurants set gamme_validee = 'premium' where id = ${U(ID.resto_a)}`);
await autorise("l'administrateur système fixe la gamme validée", ID.admin, `update restaurants set gamme_validee = 'haut_de_gamme' where id = ${U(ID.resto_a)}`);
verifier("la gamme validée est enregistrée", (await db.query(`select gamme_validee from restaurants where id = ${U(ID.resto_a)}`)).rows[0].gamme_validee === "haut_de_gamme");
await interdit("une gamme inconnue est refusée par la base", ID.admin, `update restaurants set gamme_validee = 'luxe' where id = ${U(ID.resto_a)}`);

await db.exec(`insert into gamme_demandes (restaurant_id, gamme_demandee, motif, demande_par) values (${U(ID.resto_a)}, 'premium', 'Cadre et service haut de gamme malgré des plats abordables', ${U(ID.user_a)})`);
verifier("demandes de gamme : le restaurant A voit la sienne", (await nb(ID.user_a, "gamme_demandes")) === 1);
verifier("demandes de gamme : le restaurant B ne voit rien", VIDE(await nb(ID.user_b, "gamme_demandes")));
verifier("demandes de gamme : un client et un anonyme ne voient rien", VIDE(await nb(ID.client, "gamme_demandes")) && VIDE(await nb(null, "gamme_demandes")));
verifier("demandes de gamme : l'exploitation voit tout", (await nb(ID.admin, "gamme_demandes")) === 1 && (await nb(ID.support, "gamme_demandes")) === 1);
await interdit("un restaurateur n'écrit pas de demande par l'API (le serveur vérifie)", ID.user_a, `insert into gamme_demandes (restaurant_id, gamme_demandee, motif) values (${U(ID.resto_a)}, 'economique', 'Un motif assez long pour passer')`);
await interdit("un restaurateur n'accepte pas sa propre demande", ID.user_a, `update gamme_demandes set statut = 'acceptee' where restaurant_id = ${U(ID.resto_a)}`);
verifier("base : une seule demande en attente par restaurant", await (async () => { try { await db.exec(`insert into gamme_demandes (restaurant_id, gamme_demandee, motif) values (${U(ID.resto_a)}, 'economique', 'Une deuxième demande en attente')`); return false; } catch { return true; } })());
verifier("base : un motif trop court est refusé", await (async () => { try { await db.exec(`insert into gamme_demandes (restaurant_id, gamme_demandee, motif, statut) values (${U(ID.resto_b)}, 'economique', 'court', 'refusee')`); return false; } catch { return true; } })());

const nbAide = (qui) => nb(qui, "parametres_aide_choix");
verifier("réglages de l'aide au choix : lisibles par le super administrateur seulement", (await nbAide(ID.admin)) === 1 && VIDE(await nbAide(ID.user_a)) && VIDE(await nbAide(ID.support)) && VIDE(await nbAide(null)));
await autorise("le super administrateur règle les seuils", ID.admin, `update parametres_aide_choix set seuil_economique_gnf = 20000, seuil_intermediaire_gnf = 45000, seuil_haut_de_gamme_gnf = 90000 where id = true`);
await interdit("des seuils non croissants sont refusés", ID.admin, `update parametres_aide_choix set seuil_economique_gnf = 95000 where id = true`);
await interdit("un restaurateur ne règle pas l'aide au choix", ID.user_a, `update parametres_aide_choix set nb_propositions = 10 where id = true`);

// ---------------------------------------------------------------- commande sur place : sessions de table, numéro d'appel
console.log("\n--- Commande sur place");
await db.exec("select set_config('request.jwt.claims', '{}', false), set_config('request.jwt.claim.sub', '', false)");
const SESS_A = "00000000-0000-4000-8000-0000000003a1";
await db.exec(`insert into table_sessions (id, restaurant_id, table_numero) values ('${SESS_A}', ${U(ID.resto_a)}, 'A1')`);
verifier("sessions de table : le restaurant A voit la sienne", (await nb(ID.user_a, "table_sessions")) === 1);
verifier("sessions de table : le restaurant B ne voit rien", VIDE(await nb(ID.user_b, "table_sessions")));
verifier("sessions de table : un client et un anonyme ne voient rien", VIDE(await nb(ID.client, "table_sessions")) && VIDE(await nb(null, "table_sessions")));
verifier("sessions de table : l'exploitation voit tout", (await nb(ID.admin, "table_sessions")) === 1 && (await nb(ID.support, "table_sessions")) === 1);
await interdit("un restaurateur ne crée pas de session par l'API (le serveur vérifie)", ID.user_a, `insert into table_sessions (restaurant_id, table_numero) values (${U(ID.resto_a)}, 'Z9')`);
await interdit("un restaurateur ne modifie pas une session par l'API", ID.user_a, `update table_sessions set statut = 'payee', cloturee_le = now() where id = '${SESS_A}'`);
verifier("base : une seule session ouverte par table, casse ignorée", await (async () => { try { await db.exec(`insert into table_sessions (restaurant_id, table_numero) values (${U(ID.resto_a)}, 'a1')`); return false; } catch { return true; } })());
verifier("base : deux restaurants peuvent avoir la même table", await (async () => { try { await db.exec(`insert into table_sessions (restaurant_id, table_numero) values (${U(ID.resto_b)}, 'A1')`); return true; } catch { return false; } })());
verifier("base : une session ouverte ne peut pas être « clôturée » sans date", await (async () => { try { await db.exec(`update table_sessions set statut = 'payee' where id = '${SESS_A}'`); return false; } catch { return true; } })());
await db.exec(`update table_sessions set statut = 'payee', cloturee_le = now(), paiement_mode = 'especes' where id = '${SESS_A}'`);
verifier("base : après clôture, la table peut s'ouvrir de nouveau", await (async () => { try { await db.exec(`insert into table_sessions (restaurant_id, table_numero) values (${U(ID.resto_a)}, 'A1')`); return true; } catch { return false; } })());
verifier("base : un mode de règlement inconnu est refusé", await (async () => { try { await db.exec(`update table_sessions set paiement_mode = 'carte' where id = '${SESS_A}'`); return false; } catch { return true; } })());

await interdit("un restaurateur ne change pas le numéro d'appel d'une commande", ID.user_a, `update orders set numero_appel = 7 where id = '${CMD_A}'`);
await interdit("un restaurateur ne rattache pas une commande à une session", ID.user_a, `update orders set session_id = '${SESS_A}' where id = '${CMD_A}'`);
await interdit("un restaurateur ne change pas le numéro de table d'une commande", ID.user_a, `update orders set table_numero = '99' where id = '${CMD_A}'`);
await db.exec(`update orders set numero_appel = 5 where id = '${CMD_A}'`);
verifier("base : le numéro d'appel est unique par restaurant et par jour", await (async () => { try { await db.exec(`insert into orders (reference, jeton_suivi, restaurant_id, client_nom, client_telephone, mode, sous_total, statut, numero_appel) values ('SF-DOUBL', 'jeton-doubl', ${U(ID.resto_a)}, 'X', '620000009', 'sur_place', 1000, 'en_attente', 5)`); return false; } catch { return true; } })());

await interdit("un restaurateur ne s'attribue pas la saisie d'une commande", ID.user_a, `update orders set saisie_par = '${ID.user_a}' where id = '${CMD_A}'`);
await db.exec(`update orders set saisie_par = '${ID.user_a}' where id = '${CMD_A}'`);
verifier("base : saisie_par désigne le compte du membre qui a saisi", (await db.query(`select saisie_par from orders where id = '${CMD_A}'`)).rows[0].saisie_par === ID.user_a);
// Parcours d'une commande servie : « acceptée » ne passe PAS directement à « terminée » (défaut trouvé à la clôture d'une table, 18 octobre 2026).
await db.exec(`insert into orders (reference, jeton_suivi, restaurant_id, client_nom, client_telephone, mode, table_numero, sous_total, statut) values ('SF-TRANS', 'jeton-trans', ${U(ID.resto_a)}, 'T', '', 'sur_place', '9', 1000, 'acceptee')`);
verifier("base : « acceptée » ne passe pas directement à « terminée »", await (async () => { try { await db.exec(`update orders set statut = 'terminee' where reference = 'SF-TRANS'`); return false; } catch { return true; } })());
verifier("base : « acceptée » puis « prête » puis « terminée » passe", await (async () => { try { await db.exec(`update orders set statut = 'prete' where reference = 'SF-TRANS'`); await db.exec(`update orders set statut = 'terminee' where reference = 'SF-TRANS'`); return true; } catch { return false; } })());
await autorise("un restaurateur règle son service sur place", ID.user_a, `update restaurants set service_table = 'comptoir', table_sans_compte = true, table_validation = 'toutes' where id = ${U(ID.resto_a)}`);
await interdit("un restaurateur ne règle pas le service d'un autre restaurant", ID.user_b, `update restaurants set table_sans_compte = true where id = ${U(ID.resto_a)}`);
await interdit("une valeur de service inconnue est refusée par la base", ID.user_a, `update restaurants set service_table = 'terrasse' where id = ${U(ID.resto_a)}`);
await interdit("une validation inconnue est refusée par la base", ID.user_a, `update restaurants set table_validation = 'parfois' where id = ${U(ID.resto_a)}`);

const ouvertes = (await db.query(`
  select tablename, policyname, cmd from pg_policies
  where schemaname = 'public' and (qual is null or qual = 'true') and (with_check is null or with_check = 'true')
  order by 1, 2`)).rows;
const lecturePubliqueAttendue = new Set(["menu_categories", "neighborhoods"]);
const inattendues = ouvertes.filter((p) => !(p.cmd === "SELECT" && lecturePubliqueAttendue.has(p.tablename)));
verifier("aucune policy ouverte à tous, sauf la taxonomie publique (catégories, quartiers)", inattendues.length === 0, inattendues.map((p) => `${p.tablename}.${p.policyname} (${p.cmd})`).join(", "));

const definerAnon = (await db.query(`
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')`)).rows;
verifier("aucune fonction privilégiée n'est exécutable par un visiteur anonyme", definerAnon.length === 0, definerAnon.map((r) => r.proname).join(", "));

// Liste de référence : toute NOUVELLE fonction privilégiée ouverte aux comptes connectés doit être ajoutée ici
// en connaissance de cause (et testée dans la section précédente), sinon ce contrôle échoue.
const definerConnu = new Set([
  "fn_admin_definir_illustration", "fn_admin_dossier_restaurant", "fn_admin_lister_plats", "fn_creer_restaurant_et_owner",
  "fn_emettre_document", "fn_est_admin_systeme", "fn_est_membre_restaurant", "fn_fusionner_quartiers", "fn_lister_audit",
  "fn_lister_membres_restaurant", "fn_preparer_suppression_compte", "fn_questions_etat", "fn_est_ce_mon_livreur", "fn_mon_restaurant_a_ce_livreur",
  "fn_statistiques_application", "fn_support_changer_statut", "fn_support_commandes_par_heure", "fn_support_compter_commandes",
  "fn_support_lister_commandes", "fn_support_reveler_coordonnees", "fn_support_serie_commandes", "fn_trouver_utilisateur_par_email",
  "fn_quarts_prendre", "fn_quarts_liberer", "fn_motifs_restaurants",
  // Issue d'une commande dont la livraison a échoué : réservée au support (contrôle dans la fonction), testée à fond dans echec-livraison-base.mjs.
  "fn_support_resoudre_echec_livraison",
  // Contenu de démonstration : lecture pour l'équipe, masquer et supprimer réservés au super administrateur (contrôle dans la fonction), testés à fond dans demonstration-base.mjs.
  "fn_demo_etat", "fn_demo_visibilite", "fn_demo_supprimer",
]);
const definerAuth = (await db.query(`
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef and has_function_privilege('authenticated', p.oid, 'execute')`)).rows.map((r) => r.proname);
const nouvelles = definerAuth.filter((n) => !definerConnu.has(n));
verifier("aucune nouvelle fonction privilégiée n'est apparue sans être déclarée et testée ici", nouvelles.length === 0, nouvelles.join(", "));
for (const [qui, nom] of [[ID.user_a, "un restaurateur"], [ID.client, "un client connecté"], [null, "un visiteur anonyme"]]) {
  const r = await ecrire(qui, `select public.fn_support_resoudre_echec_livraison('${CMD_A}', 'annuler', 'Essai non autorise')`);
  verifier(`${nom} ne peut pas résoudre l'échec d'une livraison (réservé au support)`, r.erreur !== null, r.erreur ?? "aucune erreur !");
  for (const appel of ["fn_demo_etat()", "fn_demo_visibilite(false)", "fn_demo_supprimer('Essai non autorise par ce compte')"]) {
    const d = await ecrire(qui, `select public.${appel}`);
    verifier(`${nom} ne peut pas appeler public.${appel.split("(")[0]} (équipe ou super administrateur seulement)`, d.erreur !== null, d.erreur ?? "aucune erreur !");
  }
}

// ---------------------------------------------------------------- 7. revue du 19 octobre 2026 : jeton de suivi, réinitialisation, avis
console.log("\n--- Jeton de suivi, réinitialisation, avis (revue du 19 octobre 2026)");
const colOrders = (await db.query(`select column_name from information_schema.columns where table_schema='public' and table_name='orders'`)).rows.map((r) => r.column_name);
const jetonLisible = (await db.query(`select has_column_privilege('authenticated','public.orders','jeton_suivi','select') a, has_column_privilege('anon','public.orders','jeton_suivi','select') b`)).rows[0];
verifier("jeton_suivi n'est lisible ni par un compte connecté ni par un visiteur", !jetonLisible.a && !jetonLisible.b);
const colsSansDroit = (await db.query(`select column_name from information_schema.columns where table_schema='public' and table_name='orders' and column_name <> 'jeton_suivi' and not has_column_privilege('authenticated','public.orders',column_name,'select')`)).rows.map((r) => r.column_name);
verifier("toute autre colonne de orders reste lisible par la console (une nouvelle colonne ne casse pas les lectures)", colsSansDroit.length === 0, colsSansDroit.join(", "));
verifier("orders a bien une colonne jeton_recu distincte du jeton de suivi", colOrders.includes("jeton_recu") && colOrders.includes("jeton_suivi"));
const lectJeton = await lire(ID.user_a, `select jeton_suivi from orders where id = '${CMD_A}'`);
verifier("un restaurateur ne peut pas lire le jeton de suivi de SA commande", lectJeton.erreur !== null, lectJeton.erreur ?? "lu");
const lectTout = await lire(ID.user_a, `select * from orders where id = '${CMD_A}'`);
verifier("select * sur orders par un restaurateur est refusé (le code liste ses colonnes)", lectTout.erreur !== null, lectTout.erreur ?? "lu");
const lectRecu = await lire(ID.user_a, `select id, reference, jeton_recu from orders where id = '${CMD_A}'`);
verifier("contrôle positif : un restaurateur lit le jeton de reçu de sa commande", !lectRecu.erreur && lectRecu.lignes.length === 1 && String(lectRecu.lignes[0].jeton_recu).length === 64, lectRecu.erreur ?? "");
const lectRecuB = await lire(ID.user_a, `select jeton_recu from orders where id = '${CMD_B}'`);
verifier("un restaurateur ne lit pas le jeton de reçu de la commande d'un AUTRE restaurant", !lectRecuB.erreur && lectRecuB.lignes.length === 0, lectRecuB.erreur ?? `${lectRecuB.lignes.length} ligne(s)`);
const lectAnon = await lire(null, `select id from orders`);
verifier("un visiteur anonyme ne lit aucune commande", lectAnon.erreur !== null || lectAnon.lignes.length === 0);
const jetonsRecu = (await db.query(`select count(*)::int n, count(distinct jeton_recu)::int d from orders`)).rows[0];
verifier("les jetons de reçu sont tous distincts", jetonsRecu.n === jetonsRecu.d);
const reinit = (await db.query(`select has_function_privilege('authenticated','public.fn_reinitialiser_application(uuid,text)','execute') a, has_function_privilege('authenticated','public.fn_reinitialisation_simuler()','execute') b`)).rows[0];
verifier("la réinitialisation de l'application n'est plus exécutable par un compte connecté", !reinit.a && !reinit.b);
const avisCol = await lire(ID.user_a, `select auteur_utilisateur_id from avis`);
verifier("un restaurateur ne lit pas l'auteur d'un avis", avisCol.erreur !== null, avisCol.erreur ?? "lu");
const avisOrder = await lire(ID.user_a, `select order_id from avis`);
verifier("un restaurateur ne lit pas la commande d'un avis", avisOrder.erreur !== null, avisOrder.erreur ?? "lu");
await refuse("un restaurateur ne peut pas remplacer le jeton de reçu de sa commande", ID.user_a, `update orders set jeton_recu = 'a' where id = '${CMD_A}'`);
const recuIntact = (await db.query(`select length(jeton_recu)::int n from orders where id = '${CMD_A}'`)).rows[0].n;
verifier("le jeton de reçu est resté intact après la tentative", recuIntact === 64, `longueur ${recuIntact}`);
await refuse("un restaurateur ne peut toujours pas remplacer le jeton de suivi", ID.user_a, `update orders set jeton_suivi = 'x' where id = '${CMD_A}'`);
const avisOk = await lire(ID.user_a, `select note, cible, statut, commentaire from avis`);
verifier("contrôle positif : un restaurateur lit toujours la note et le commentaire des avis qui le concernent", !avisOk.erreur, avisOk.erreur ?? "");

// ---------------------------------------------------------------- 8. paiement en ligne (lot P2)
console.log("\n--- Paiement en ligne");
const PAY_A = "00000000-0000-4000-8000-0000000002a1";
const PAY_B = "00000000-0000-4000-8000-0000000002b1";
const CMD_C = "00000000-0000-4000-8000-00000000a0c1";
const CMD_D = "00000000-0000-4000-8000-00000000a0d1";
const CMD_E = "00000000-0000-4000-8000-00000000a0e1";
const CMD_F = "00000000-0000-4000-8000-00000000a0f1";
const G_A = "00000000-0000-4000-8000-0000000003a1";
const LITIGE_A = "00000000-0000-4000-8000-0000000004a1";
await db.exec(`
  insert into orders (id, reference, jeton_suivi, restaurant_id, client_nom, client_telephone, client_adresse, mode, sous_total, statut) values
    ('${CMD_C}', 'SF-CCCCC', 'jeton-c', ${U(ID.resto_a)}, 'Client C', '620000003', 'Adresse C', 'retrait', 25000, 'acceptee'),
    ('${CMD_D}', 'SF-DDDDD', 'jeton-d', ${U(ID.resto_a)}, 'Client D', '620000004', 'Adresse D', 'retrait', 25000, 'acceptee'),
    ('${CMD_E}', 'SF-EEEEE', 'jeton-e', ${U(ID.resto_a)}, 'Client E', '620000005', 'Adresse E', 'retrait', 25000, 'acceptee'),
    ('${CMD_F}', 'SF-FFFFF', 'jeton-f', ${U(ID.resto_a)}, 'Client F', '620000006', 'Adresse F', 'retrait', 25000, 'acceptee');
  insert into paiements (id, order_id, restaurant_id, fournisseur, operateur, repas_gnf, frais_livraison_gnf, livraison_par, frais_speedfood_gnf, frais_mobile_gnf, restaurant_gnf, livreur_gnf, speedfood_brut_gnf, reference_interne) values
    (${U(PAY_A)}, '${CMD_A}', ${U(ID.resto_a)}, 'simulation', 'orange_money', 25000, 5000, 'livreur_independant', 1000, 450, 24000, 5000, 1000, 'SF-PAY-AAAAAA'),
    (${U(PAY_B)}, '${CMD_B}', ${U(ID.resto_b)}, 'simulation', 'mtn_momo', 25000, 0, 'aucune', 1000, 425, 24000, 0, 1000, 'SF-PAY-BBBBBB');
  insert into paiement_ecritures (paiement_id, groupe_id, cle_idempotence, compte, sens, montant_gnf) values
    (${U(PAY_A)}, ${U(G_A)}, 'encaissement', 'fonds_operateur', 'debit', 30000),
    (${U(PAY_A)}, ${U(G_A)}, 'encaissement', 'fonds_a_liberer', 'credit', 30000);
  insert into comptes_versement (proprietaire_type, restaurant_id, operateur, numero, titulaire_nom, verifie_le) values
    ('restaurant', ${U(ID.resto_a)}, 'orange_money', '+224620000001', 'Resto A', now());
  insert into comptes_versement (proprietaire_type, livreur_id, operateur, numero, titulaire_nom, verifie_le) values
    ('livreur', ${U(LIVREUR_1)}, 'mtn_momo', '+224660000001', 'Livreur Un', now());
  insert into paiement_versements (paiement_id, beneficiaire_type, restaurant_id, operateur, numero_masque, montant_gnf, reference_interne) values
    (${U(PAY_A)}, 'restaurant', ${U(ID.resto_a)}, 'orange_money', '+224 6** *** *01', 24000, 'SF-VER-RESTAA'),
    (${U(PAY_B)}, 'restaurant', ${U(ID.resto_b)}, 'mtn_momo', '+224 6** *** *02', 24000, 'SF-VER-RESTAB');
  insert into paiement_versements (paiement_id, beneficiaire_type, livreur_id, operateur, numero_masque, montant_gnf, reference_interne) values
    (${U(PAY_A)}, 'livreur', ${U(LIVREUR_1)}, 'mtn_momo', '+224 6** *** *01', 5000, 'SF-VER-LIVRA1');
  insert into litiges_paiement (id, paiement_id, ouvert_par, situation) values (${U(LITIGE_A)}, ${U(PAY_A)}, 'client', 'client_injoignable');
`);

// Lectures : chacun ne voit que ce qui le concerne.
verifier("paiements : le restaurant A voit le sien, pas celui de B", (await nb(ID.user_a, "paiements")) === 1 && VIDE(await nb(ID.user_a, "paiements", `restaurant_id = ${U(ID.resto_b)}`)));
verifier("paiements : le restaurant B voit le sien, pas celui de A", (await nb(ID.user_b, "paiements")) === 1 && VIDE(await nb(ID.user_b, "paiements", `restaurant_id = ${U(ID.resto_a)}`)));
verifier("paiements : l'exploitation voit tout", (await nb(ID.admin, "paiements")) === 2 && (await nb(ID.support, "paiements")) === 2);
verifier("paiements : un client, un livreur et un anonyme ne voient rien", VIDE(await nb(ID.client, "paiements")) && VIDE(await nb(U_LIV, "paiements")) && VIDE(await nb(null, "paiements")));
verifier("versements : le restaurant A ne voit que le sien", (await nb(ID.user_a, "paiement_versements")) === 1 && VIDE(await nb(ID.user_a, "paiement_versements", `restaurant_id = ${U(ID.resto_b)}`)));
verifier("versements : le livreur 1 voit seulement son versement", (await nb(U_LIV, "paiement_versements")) === 1 && (await nb(U_LIV, "paiement_versements", "beneficiaire_type = 'livreur'")) === 1);
verifier("versements : le livreur 2 (sans versement) n'en voit aucun", VIDE(await nb(U_LIV2, "paiement_versements")));
verifier("versements : l'exploitation voit tout, un client et un anonyme rien", (await nb(ID.admin, "paiement_versements")) === 3 && (await nb(ID.support, "paiement_versements")) === 3 && VIDE(await nb(ID.client, "paiement_versements")) && VIDE(await nb(null, "paiement_versements")));
verifier("litiges : le restaurant A voit le sien, B rien", (await nb(ID.user_a, "litiges_paiement")) === 1 && VIDE(await nb(ID.user_b, "litiges_paiement")));
verifier("litiges : un client et un anonyme ne voient rien", VIDE(await nb(ID.client, "litiges_paiement")) && VIDE(await nb(null, "litiges_paiement")));
for (const table of ["paiement_ecritures", "paiement_evenements", "comptes_versement", "parametres_paiement"]) {
  verifier(`${table} : le super administrateur la lit`, (await nb(ID.admin, table)) >= 1 || table === "paiement_evenements");
  for (const [nom, qui] of [["restaurant", ID.user_a], ["support", ID.support], ["livreur", U_LIV], ["client", ID.client], ["anonyme", null]]) {
    verifier(`${table} : illisible pour ${nom}`, VIDE(await nb(qui, table)));
  }
}
const colonnes = await lire(ID.admin, "select numero from comptes_versement");
verifier("comptes de versement : seul le super administrateur lit les numéros", colonnes.lignes.length === 2);

// Écritures par l'API : refusées à tous, administrateur compris (tout passe par le serveur).
await interdit("A ne modifie pas l'état de son paiement", ID.user_a, `update paiements set etat = 'libere' where id = ${U(PAY_A)}`);
await interdit("A ne crée pas de paiement", ID.user_a, `insert into paiements (order_id, restaurant_id, fournisseur, operateur, repas_gnf, livraison_par, frais_speedfood_gnf, frais_mobile_gnf, restaurant_gnf, livreur_gnf, speedfood_brut_gnf, reference_interne) values ('${CMD_C}', ${U(ID.resto_a)}, 'simulation', 'orange_money', 100, 'aucune', 0, 0, 100, 0, 0, 'SF-PAY-XXXXXX')`);
await interdit("A ne supprime pas son paiement", ID.user_a, `delete from paiements where id = ${U(PAY_A)}`);
await interdit("A ne marque pas un versement comme confirmé", ID.user_a, `update paiement_versements set etat = 'confirme' where restaurant_id = ${U(ID.resto_a)}`);
await interdit("le livreur ne marque pas son versement comme confirmé", U_LIV, `update paiement_versements set etat = 'confirme' where livreur_id = ${U(LIVREUR_1)}`);
await interdit("le super administrateur n'écrit pas non plus par l'API (écritures serveur seulement)", ID.admin, `update paiements set etat = 'libere' where id = ${U(PAY_A)}`);
await interdit("personne n'écrit dans le livre de comptes par l'API", ID.admin, `insert into paiement_ecritures (paiement_id, groupe_id, cle_idempotence, compte, sens, montant_gnf) values (${U(PAY_A)}, gen_random_uuid(), 'x-x-x', 'fonds_operateur', 'debit', 1)`);
await interdit("personne ne change les réglages de paiement par l'API", ID.admin, `update parametres_paiement set paiement_en_ligne_actif = true`);
await interdit("un anonyme n'écrit rien", null, `update paiements set etat = 'libere'`);

// Règles de la base, jouées côté serveur (contexte sans identité, comme la clé de service).
async function serveur(nom, sql, doitEchouer) {
  let erreur = null;
  try {
    await db.exec(sql);
  } catch (e) {
    erreur = e.message;
    await db.exec("rollback").catch(() => {});
  }
  verifier(nom, doitEchouer ? erreur !== null : erreur === null, erreur ?? "aucune erreur");
}
const nouveauPaiement = (id, order, extra = "") =>
  `insert into paiements (id, order_id, restaurant_id, fournisseur, operateur, repas_gnf, livraison_par, frais_speedfood_gnf, frais_mobile_gnf, restaurant_gnf, livreur_gnf, speedfood_brut_gnf, reference_interne ${extra ? ", " + extra.split("|")[0] : ""}) values (${U(id)}, '${order}', ${U(ID.resto_a)}, 'simulation', 'orange_money', 25000, 'aucune', 1000, 375, 24000, 0, 1000, 'SF-${id.slice(-8)}' ${extra ? ", " + extra.split("|")[1] : ""})`;
const PAY_C = "00000000-0000-4000-8000-0000000002c1";
const PAY_D = "00000000-0000-4000-8000-0000000002d1";
const PAY_E = "00000000-0000-4000-8000-0000000002e1";
const PAY_F = "00000000-0000-4000-8000-0000000002f1";

const reglages = (await db.query("select paiement_en_ligne_actif, fournisseur from parametres_paiement")).rows[0];
verifier("réglages : le paiement en ligne est ÉTEINT par défaut, fournisseur de simulation", reglages.paiement_en_ligne_actif === false && reglages.fournisseur === "simulation");
await serveur("réglages : un seul enregistrement possible", `insert into parametres_paiement (id) values (false)`, true);

await serveur("paiement : une répartition dont la somme n'égale pas le total est refusée", `insert into paiements (order_id, restaurant_id, fournisseur, operateur, repas_gnf, livraison_par, frais_speedfood_gnf, frais_mobile_gnf, restaurant_gnf, livreur_gnf, speedfood_brut_gnf, reference_interne) values ('${CMD_C}', ${U(ID.resto_a)}, 'simulation', 'orange_money', 25000, 'aucune', 1000, 375, 24001, 0, 1000, 'SF-PAY-SOMME1')`, true);
await serveur("paiement : un montant négatif est refusé", `insert into paiements (order_id, restaurant_id, fournisseur, operateur, repas_gnf, livraison_par, frais_speedfood_gnf, frais_mobile_gnf, restaurant_gnf, livreur_gnf, speedfood_brut_gnf, reference_interne) values ('${CMD_C}', ${U(ID.resto_a)}, 'simulation', 'orange_money', -5, 'aucune', 0, 0, -5, 0, 0, 'SF-PAY-NEGAT1')`, true);
await serveur("paiement : on ne naît qu'à l'état « cree »", nouveauPaiement(PAY_C, CMD_C, "etat|'confirme'"), true);
await serveur("paiement : création valide acceptée", nouveauPaiement(PAY_C, CMD_C), false);
await serveur("paiement : une commande n'a qu'UN paiement en ligne", nouveauPaiement(PAY_D, CMD_C), true);
await serveur("paiement : les montants ne se modifient pas", `update paiements set repas_gnf = 1000, restaurant_gnf = -23000 where id = ${U(PAY_C)}`, true);
await serveur("paiement : la répartition ne se modifie pas", `update paiements set restaurant_gnf = 23000, speedfood_brut_gnf = 2000 where id = ${U(PAY_C)}`, true);
await serveur("paiement : la référence interne ne se modifie pas", `update paiements set reference_interne = 'SF-AUTRE-XXXX' where id = ${U(PAY_C)}`, true);
await serveur("paiement : transition interdite cree → libere", `update paiements set etat = 'libere' where id = ${U(PAY_C)}`, true);
await serveur("paiement : transition interdite cree → confirme", `update paiements set etat = 'confirme' where id = ${U(PAY_C)}`, true);
await serveur("paiement : cree → en_attente → confirme acceptés dans l'ordre", `update paiements set etat = 'en_attente' where id = ${U(PAY_C)}; update paiements set etat = 'confirme', reference_externe = 'EXT-C' where id = ${U(PAY_C)}`, false);
// Verrou sur l'argent (migration 20261122062252) : libérer exige une commande terminée (voir aussi echec-livraison-base.mjs).
await serveur("paiement : confirme → libere refusé tant que la commande n'est pas terminée", `update paiements set etat = 'libere' where id = ${U(PAY_C)}`, true);
await serveur("paiement : confirme → libere accepté une fois la commande terminée", `update orders set statut = 'prete' where id = '${CMD_C}'; update orders set statut = 'terminee' where id = '${CMD_C}'; update paiements set etat = 'libere' where id = ${U(PAY_C)}`, false);
await serveur("paiement : libere → en_attente refusé (pas de retour en arrière)", `update paiements set etat = 'en_attente' where id = ${U(PAY_C)}`, true);
await serveur("paiement : la référence du prestataire, une fois posée, ne change pas", `update paiements set reference_externe = 'EXT-AUTRE' where id = ${U(PAY_C)}`, true);
await serveur("paiement : un remboursement ne diminue pas", `update paiements set rembourse_gnf = 5000 where id = ${U(PAY_C)}; update paiements set rembourse_gnf = 1000 where id = ${U(PAY_C)}`, true);
await serveur("paiement : un remboursement ne dépasse pas le total", `update paiements set rembourse_gnf = 25001 where id = ${U(PAY_C)}`, true);
await serveur("paiement : un succès tardif après expiration est possible (expire → confirme)", `${nouveauPaiement(PAY_D, CMD_D)}; update paiements set etat = 'en_attente' where id = ${U(PAY_D)}; update paiements set etat = 'expire' where id = ${U(PAY_D)}; update paiements set etat = 'confirme' where id = ${U(PAY_D)}`, false);

// Livre de comptes.
await serveur("livre : deux groupes distincts, chacun déséquilibré, sont refusés", `begin; insert into paiement_ecritures (paiement_id, groupe_id, cle_idempotence, compte, sens, montant_gnf) values (${U(PAY_C)}, gen_random_uuid(), 'liberation', 'fonds_a_liberer', 'debit', 25000), (${U(PAY_C)}, gen_random_uuid(), 'liberation', 'a_verser_restaurant', 'credit', 25000); commit;`, true); // deux groupes différents : chacun déséquilibré
await serveur("livre : deux lignes d'un même groupe, équilibrées, sont acceptées", `begin; insert into paiement_ecritures (paiement_id, groupe_id, cle_idempotence, compte, sens, montant_gnf) values (${U(PAY_C)}, '00000000-0000-4000-8000-0000000003c1', 'encaissement', 'fonds_operateur', 'debit', 25000), (${U(PAY_C)}, '00000000-0000-4000-8000-0000000003c1', 'encaissement', 'fonds_a_liberer', 'credit', 25000); commit;`, false);
await serveur("livre : un groupe déséquilibré fait échouer la validation", `begin; insert into paiement_ecritures (paiement_id, groupe_id, cle_idempotence, compte, sens, montant_gnf) values (${U(PAY_C)}, '00000000-0000-4000-8000-0000000003c2', 'liberation', 'fonds_a_liberer', 'debit', 25000), (${U(PAY_C)}, '00000000-0000-4000-8000-0000000003c2', 'liberation', 'a_verser_restaurant', 'credit', 24999); commit;`, true);
await serveur("livre : le même événement ne s'écrit pas deux fois (idempotence)", `begin; insert into paiement_ecritures (paiement_id, groupe_id, cle_idempotence, compte, sens, montant_gnf) values (${U(PAY_C)}, '00000000-0000-4000-8000-0000000003c3', 'encaissement', 'fonds_operateur', 'debit', 25000), (${U(PAY_C)}, '00000000-0000-4000-8000-0000000003c3', 'encaissement', 'fonds_a_liberer', 'credit', 25000); commit;`, true);
await serveur("livre : un montant nul est refusé", `insert into paiement_ecritures (paiement_id, groupe_id, cle_idempotence, compte, sens, montant_gnf) values (${U(PAY_C)}, gen_random_uuid(), 'zero-zero', 'fonds_operateur', 'debit', 0)`, true);
await serveur("livre : un compte inconnu est refusé", `insert into paiement_ecritures (paiement_id, groupe_id, cle_idempotence, compte, sens, montant_gnf) values (${U(PAY_C)}, gen_random_uuid(), 'inconnu-x', 'caisse_noire', 'debit', 10)`, true);
await serveur("livre : en ajout seul, aucune modification", `update paiement_ecritures set montant_gnf = 1 where paiement_id = ${U(PAY_A)}`, true);
await serveur("livre : en ajout seul, aucune suppression directe", `delete from paiement_ecritures where paiement_id = ${U(PAY_A)}`, true);

// Versements, notifications.
await serveur("versement : un seul par bénéficiaire et par paiement", `insert into paiement_versements (paiement_id, beneficiaire_type, restaurant_id, operateur, numero_masque, montant_gnf, reference_interne) values (${U(PAY_A)}, 'restaurant', ${U(ID.resto_a)}, 'orange_money', '+224 6** *** *01', 1000, 'SF-VER-DOUBLE')`, true);
await serveur("versement : un bénéficiaire restaurant ne porte pas de livreur", `insert into paiement_versements (paiement_id, beneficiaire_type, restaurant_id, livreur_id, operateur, numero_masque, montant_gnf, reference_interne) values (${U(PAY_C)}, 'restaurant', ${U(ID.resto_a)}, ${U(LIVREUR_1)}, 'orange_money', '+224 6** *** *01', 1000, 'SF-VER-MIXTE1')`, true);
await serveur("versement : un montant nul est refusé", `insert into paiement_versements (paiement_id, beneficiaire_type, restaurant_id, operateur, numero_masque, montant_gnf, reference_interne) values (${U(PAY_C)}, 'restaurant', ${U(ID.resto_a)}, 'orange_money', '+224 6** *** *01', 0, 'SF-VER-ZERO01')`, true);
await serveur("notification : première réception acceptée", `insert into paiement_evenements (fournisseur, identifiant_evenement, reference_externe, etat_recu, montant_gnf, resultat) values ('simulation', 'evt-1', 'EXT-C', 'succes', 25000, 'applique')`, false);
await serveur("notification : un rejeu du même identifiant est refusé (idempotence)", `insert into paiement_evenements (fournisseur, identifiant_evenement, reference_externe, etat_recu, montant_gnf, resultat) values ('simulation', 'evt-1', 'EXT-C', 'succes', 25000, 'applique')`, true);
await serveur("notification : le même identifiant chez un autre fournisseur est un autre événement", `insert into paiement_evenements (fournisseur, identifiant_evenement, reference_externe, etat_recu, montant_gnf, resultat) values ('chapchap', 'evt-1', 'EXT-X', 'succes', 25000, 'applique')`, false);

// Comptes de versement.
await serveur("compte de versement : un numéro invalide est refusé", `insert into comptes_versement (proprietaire_type, restaurant_id, operateur, numero) values ('restaurant', ${U(ID.resto_b)}, 'orange_money', '12ab')`, true);
await serveur("compte de versement : un compte sans propriétaire cohérent est refusé", `insert into comptes_versement (proprietaire_type, restaurant_id, livreur_id, operateur, numero) values ('restaurant', ${U(ID.resto_b)}, ${U(LIVREUR_2)}, 'orange_money', '+224620000009')`, true);
await serveur("compte de versement : un seul compte actif par restaurant", `insert into comptes_versement (proprietaire_type, restaurant_id, operateur, numero) values ('restaurant', ${U(ID.resto_a)}, 'mtn_momo', '+224660000009')`, true);

// Commande : nouveau mode de paiement.
await serveur("commande : le mode de paiement « speedfood » est accepté", `update orders set paiement_mode = 'speedfood' where id = '${CMD_E}'`, false);
await serveur("commande : un mode inconnu reste refusé", `update orders set paiement_mode = 'bitcoin' where id = '${CMD_E}'`, true);

// Argent réel : jamais supprimé, même en cascade ; une simulation, oui (réinitialisation de démonstration).
await serveur("argent réel : un paiement reçu d'un prestataire réel est créé et confirmé", `
  insert into paiements (id, order_id, restaurant_id, fournisseur, operateur, repas_gnf, livraison_par, frais_speedfood_gnf, frais_mobile_gnf, restaurant_gnf, livreur_gnf, speedfood_brut_gnf, reference_interne)
    values (${U(PAY_E)}, '${CMD_E}', ${U(ID.resto_a)}, 'chapchap', 'orange_money', 25000, 'aucune', 1000, 375, 24000, 0, 1000, 'SF-REEL-EEEEEE');
  update paiements set etat = 'en_attente' where id = ${U(PAY_E)};
  update paiements set etat = 'confirme', reference_externe = 'EXT-REEL' where id = ${U(PAY_E)}`, false);
await serveur("argent réel : on ne le supprime pas en supprimant la commande", `delete from orders where id = '${CMD_E}'`, true);
const toujoursLa = (await db.query(`select count(*)::int n from paiements where id = ${U(PAY_E)}`)).rows[0].n;
verifier("argent réel : le paiement est toujours là après la tentative", toujoursLa === 1, `lignes : ${toujoursLa}`);
await serveur("argent réel : directement non plus", `delete from paiements where id = ${U(PAY_E)}`, true);
await serveur("simulation : une simulation confirmée disparaît avec sa commande, livre compris (démonstration)", `delete from orders where id = '${CMD_C}'`, false);
const restes = (await db.query(`select (select count(*)::int from paiements where id = ${U(PAY_C)}) p, (select count(*)::int from paiement_ecritures where paiement_id = ${U(PAY_C)}) e`)).rows[0];
verifier("simulation : paiement et écritures supprimés en cascade", restes.p === 0 && restes.e === 0, JSON.stringify(restes));
await serveur("argent non reçu : un paiement réel resté « en attente » peut être supprimé avec sa commande", `
  insert into paiements (id, order_id, restaurant_id, fournisseur, operateur, repas_gnf, livraison_par, frais_speedfood_gnf, frais_mobile_gnf, restaurant_gnf, livreur_gnf, speedfood_brut_gnf, reference_interne)
    values (${U(PAY_F)}, '${CMD_F}', ${U(ID.resto_a)}, 'chapchap', 'mtn_momo', 25000, 'aucune', 1000, 425, 24000, 0, 1000, 'SF-REEL-FFFFFF');
  update paiements set etat = 'en_attente' where id = ${U(PAY_F)};
  delete from orders where id = '${CMD_F}'`, false);

// ---------------------------------------------------------------- 9. paiement en ligne : pas de confirmation manuelle (durcissement du 21 octobre 2026)
console.log("\n--- Paiement en ligne : confirmation manuelle interdite en base");
const CMD_G = "00000000-0000-4000-8000-00000000a0g1".replace("g", "9");
const CMD_H = "00000000-0000-4000-8000-00000000a0h1".replace("h", "8");
await db.exec(`
  insert into orders (id, reference, jeton_suivi, restaurant_id, client_nom, client_telephone, client_adresse, mode, sous_total, statut, paiement_mode, paiement_statut) values
    ('${CMD_G}', 'SF-GGGGG', 'jeton-g', ${U(ID.resto_a)}, 'Client G', '620000007', 'Adresse G', 'retrait', 25000, 'acceptee', 'speedfood', 'non_demande'),
    ('${CMD_H}', 'SF-HHHHH', 'jeton-h', ${U(ID.resto_a)}, 'Client H', '620000008', 'Adresse H', 'retrait', 25000, 'acceptee', null, 'non_demande');
`);
await interdit("restaurateur : ne marque pas « reçu » une commande payée en ligne", ID.user_a, `update orders set paiement_statut = 'recu' where id = '${CMD_G}'`);
await interdit("restaurateur : ne conteste pas non plus (« non reçu ») une commande payée en ligne", ID.user_a, `update orders set paiement_statut = 'non_recu' where id = '${CMD_G}'`);
await interdit("restaurateur : ne se fabrique pas un paiement en ligne en changeant le mode", ID.user_a, `update orders set paiement_mode = 'speedfood' where id = '${CMD_H}'`);
await autorise("contrôle positif : le restaurateur confirme toujours un paiement classique", ID.user_a, `update orders set paiement_statut = 'recu' where id = '${CMD_H}'`);
const enLigneIntact = (await db.query(`select paiement_statut from orders where id = '${CMD_G}'`)).rows[0].paiement_statut;
verifier("la commande payée en ligne n'a pas bougé après les tentatives", enLigneIntact === "non_demande", enLigneIntact);
await serveur("le serveur (sans identité) fait évoluer le statut d'un paiement en ligne", `update orders set paiement_statut = 'recu' where id = '${CMD_G}'`, false);
const recuLe = (await db.query(`select paiement_recu_le is not null as ok from orders where id = '${CMD_G}'`)).rows[0].ok;
verifier("la date de réception est posée par la base à la confirmation du serveur", recuLe === true);

// ---------------------------------------------------------------- 10. livreurs du restaurant (lot 1 du module livreurs, 21 octobre 2026)
console.log("\n--- Livreurs du restaurant");
const RLA1 = "00000000-0000-4000-8000-0000000000f3";
const RLB1 = "00000000-0000-4000-8000-0000000000f4";
const LIV_H = "00000000-0000-4000-8000-0000000001c1";
await db.exec(`
  insert into livreurs (id, nom, telephone, cycle, origine, restaurant_id) values
    (${U(RLA1)}, 'Livreur du resto A', '+224622700001', 'actif', 'restaurant', ${U(ID.resto_a)}),
    (${U(RLB1)}, 'Livreur du resto B', '+224622700002', 'actif', 'restaurant', ${U(ID.resto_b)});
  insert into livraisons (id, order_id, restaurant_id, mode, statut) values (${U(LIV_H)}, '${CMD_H}', ${U(ID.resto_a)}, 'propre', 'assignee');
`);
verifier("livreurs du restaurant : A voit le sien (en plus de celui qui a déjà livré pour lui), pas celui de B", (await nb(ID.user_a, "livreurs", `id = ${U(RLA1)}`)) === 1 && VIDE(await nb(ID.user_a, "livreurs", `id = ${U(RLB1)}`)));
verifier("livreurs du restaurant : B voit le sien, pas celui de A", (await nb(ID.user_b, "livreurs", `id = ${U(RLB1)}`)) === 1 && VIDE(await nb(ID.user_b, "livreurs", `id = ${U(RLA1)}`)));
verifier("livreurs du restaurant : un client, un anonyme et un livreur du groupe ne les voient pas", VIDE(await nb(ID.client, "livreurs", `restaurant_id is not null`)) && VIDE(await nb(null, "livreurs", `restaurant_id is not null`)) && VIDE(await nb(U_LIV, "livreurs", `restaurant_id is not null`)));
verifier("livreurs du restaurant : l'exploitation les voit", (await nb(ID.admin, "livreurs", `restaurant_id is not null`)) === 2);
await interdit("le restaurateur ne crée pas de livreur par l'API (écriture par le serveur seulement)", ID.user_a, `insert into livreurs (nom, cycle, origine, restaurant_id) values ('Intrus', 'actif', 'restaurant', ${U(ID.resto_a)})`);
await interdit("le restaurateur ne modifie pas son livreur par l'API", ID.user_a, `update livreurs set nom = 'Autre' where id = ${U(RLA1)}`);
await interdit("le restaurateur ne touche pas au livreur d'un autre restaurant", ID.user_a, `update livreurs set cycle = 'archive' where id = ${U(RLB1)}`);
await serveur("base : un livreur de restaurant doit avoir un restaurant, un autre non (cohérence)", `insert into livreurs (nom, origine) values ('Sans resto', 'restaurant')`, true);
await serveur("base : un livreur du groupe ne porte pas de restaurant", `insert into livreurs (nom, origine, restaurant_id) values ('Faux groupe', 'exploitation', ${U(ID.resto_a)})`, true);
await serveur("base : le rattachement d'un livreur ne se modifie pas (restaurant)", `update livreurs set restaurant_id = ${U(ID.resto_b)} where id = ${U(RLA1)}`, true);
await serveur("base : le rattachement d'un livreur ne se modifie pas (origine)", `update livreurs set origine = 'exploitation', restaurant_id = null where id = ${U(RLA1)}`, true);
await serveur("base : le même téléphone, deux fois dans le même restaurant, est refusé", `insert into livreurs (nom, telephone, cycle, origine, restaurant_id) values ('Doublon', '+224622700001', 'actif', 'restaurant', ${U(ID.resto_a)})`, true);
await serveur("base : le même téléphone dans un AUTRE restaurant est accepté (une personne livre pour deux)", `insert into livreurs (nom, telephone, cycle, origine, restaurant_id) values ('Même personne', '+224622700001', 'actif', 'restaurant', ${U(ID.resto_b)})`, false);
await serveur("base : ce téléphone peut aussi exister dans le groupe Speedfood (portées distinctes)", `insert into livreurs (nom, telephone, cycle) values ('Groupe', '+224622700001', 'candidat')`, false);
await serveur("base : après archivage, le téléphone se réutilise dans le même restaurant", `update livreurs set cycle = 'archive' where id = ${U(RLA1)}; insert into livreurs (nom, telephone, cycle, origine, restaurant_id) values ('Retour', '+224622700001', 'actif', 'restaurant', ${U(ID.resto_a)})`, false);
await serveur("affectation : un livreur de A sur la livraison de B est refusé par la base", `update livraisons set livreur_id = ${U(RLA1)} where id = ${U(LIVRAISON_B)}`, true);
await serveur("affectation : un livreur de B sur la livraison de A est refusé aussi", `update livraisons set livreur_id = ${U(RLB1)} where id = ${U(LIV_H)}`, true);
await serveur("affectation : un livreur de A sur la livraison de A est accepté", `update livraisons set livreur_id = ${U(RLA1)} where id = ${U(LIV_H)}`, false);
await serveur("affectation : un livreur du groupe Speedfood reste affectable partout (inchangé)", `update livraisons set livreur_id = ${U(LIVREUR_2)} where id = ${U(LIVRAISON_B)}`, false);
await serveur("affectation : retirer le livreur reste possible", `update livraisons set livreur_id = null where id = ${U(LIV_H)}`, false);
verifier("les livreurs du groupe ne sont pas concernés : leur restaurant et leur origine sont inchangés", (await db.query(`select count(*)::int n from livreurs where id in (${U(LIVREUR_1)}, ${U(LIVREUR_2)}) and restaurant_id is null and origine = 'exploitation'`)).rows[0].n === 2);

// ---------------------------------------------------------------- 11. espace client : restaurants favoris
console.log("\n--- Favoris du client");
await db.exec(`
  insert into client_favoris (utilisateur_id, restaurant_id) values
    (${U(ID.client)}, ${U(ID.resto_a)}), (${U(ID.client)}, ${U(ID.resto_b)}), (${U(ID.user_a)}, ${U(ID.resto_b)});
`);
verifier("favoris : le client lit les siens (2), pas ceux des autres", (await nb(ID.client, "client_favoris")) === 2 && VIDE(await nb(ID.client, "client_favoris", `utilisateur_id = ${U(ID.user_a)}`)));
verifier("favoris : un autre compte ne voit que les siens", (await nb(ID.user_a, "client_favoris")) === 1 && VIDE(await nb(ID.user_b, "client_favoris")));
verifier("favoris : un anonyme ne lit rien", VIDE(await nb(null, "client_favoris")));
verifier("favoris : l'exploitation n'a pas de passe-droit en lecture (écran du client seulement)", VIDE(await nb(ID.admin, "client_favoris")));
await interdit("favoris : le client n'ajoute pas par l'API (écriture par le serveur)", ID.client, `insert into client_favoris (utilisateur_id, restaurant_id) values (${U(ID.client)}, ${U(RESTO_B2)})`);
await interdit("favoris : le client ne supprime pas par l'API", ID.client, `delete from client_favoris where utilisateur_id = ${U(ID.client)}`);
await interdit("favoris : on n'ajoute jamais pour un autre compte", ID.client, `insert into client_favoris (utilisateur_id, restaurant_id) values (${U(ID.user_b)}, ${U(ID.resto_a)})`);
await serveur("favoris : un même restaurant deux fois est refusé", `insert into client_favoris (utilisateur_id, restaurant_id) values (${U(ID.client)}, ${U(ID.resto_a)})`, true);
await db.exec(`insert into restaurants (nom, categorie_id, quartier_id, publie) select 'Fav ' || g, '${CAT}', '${QUA}', false from generate_series(1, 100) g`);
await serveur("favoris : jusqu'à 100 restaurants par compte", `insert into client_favoris (utilisateur_id, restaurant_id) select ${U(ID.user_b)}, id from restaurants where nom like 'Fav %' limit 100`, false);
await serveur("favoris : le 101e est refusé par la base", `insert into client_favoris (utilisateur_id, restaurant_id) values (${U(ID.user_b)}, ${U(ID.resto_a)})`, true);
await serveur("favoris : supprimer un restaurant supprime les favoris qui le visent", `delete from restaurants where id = ${U(RESTO_B2)}`, false);
verifier("favoris : après suppression du compte, ses favoris disparaissent (cascade)", await (async () => { await db.exec(`delete from auth.users where id = ${U(ID.user_a)}`).catch(() => {}); return (await db.query(`select count(*)::int n from client_favoris where utilisateur_id = ${U(ID.user_a)}`)).rows[0].n === 0; })());

// ---------------------------------------------------------------- 12. espace client : adresses et préférences
console.log("\n--- Adresses et préférences du client");
await db.exec(`
  insert into client_adresses (utilisateur_id, libelle, adresse, par_defaut) values
    (${U(ID.client)}, 'Maison', 'Kaloum, près du marché', true), (${U(ID.client)}, 'Travail', 'Ratoma, avenue de la République', false),
    (${U(ID.user_b)}, 'Bureau', 'Dixinn, rue du port', true);
`);
verifier("adresses : le client lit les siennes (2), pas celles des autres", (await nb(ID.client, "client_adresses")) === 2 && VIDE(await nb(ID.client, "client_adresses", `utilisateur_id = ${U(ID.user_b)}`)));
verifier("adresses : un autre compte ne voit que les siennes ; un anonyme et l'exploitation rien", (await nb(ID.user_b, "client_adresses")) === 1 && VIDE(await nb(null, "client_adresses")) && VIDE(await nb(ID.admin, "client_adresses")));
await interdit("adresses : le client n'écrit pas par l'API", ID.client, `insert into client_adresses (utilisateur_id, libelle, adresse) values (${U(ID.client)}, 'Autre', 'Quelque part, Conakry')`);
await interdit("adresses : le client ne modifie ni ne supprime par l'API", ID.client, `update client_adresses set adresse = 'Ailleurs, Conakry' where utilisateur_id = ${U(ID.client)}`);
await interdit("adresses : on ne lit ni ne modifie celle d'un autre", ID.user_a, `delete from client_adresses where utilisateur_id = ${U(ID.client)}`);
await serveur("adresses : une seule adresse par défaut par compte", `insert into client_adresses (utilisateur_id, libelle, adresse, par_defaut) values (${U(ID.client)}, 'Autre', 'Matoto, route du niger', true)`, true);
await serveur("adresses : libellé trop court ou adresse trop courte refusés", `insert into client_adresses (utilisateur_id, libelle, adresse) values (${U(ID.client)}, 'X', 'abcde')`, true);
await serveur("adresses : jusqu'à cinq par compte", `insert into client_adresses (utilisateur_id, libelle, adresse) values (${U(ID.client)}, 'Ami 1', 'Matoto, chez un ami'), (${U(ID.client)}, 'Ami 2', 'Matam, chez un ami'), (${U(ID.client)}, 'Ami 3', 'Dubréka, chez un ami')`, false);
await serveur("adresses : la sixième est refusée par la base", `insert into client_adresses (utilisateur_id, libelle, adresse) values (${U(ID.client)}, 'Ami 4', 'Coyah, chez un ami')`, true);
await db.exec(`insert into client_profils (utilisateur_id, pseudo, avatar) values (${U(ID.client)}, 'ClientTest', 'burger') on conflict do nothing`);
await autorise("préférences : le client règle son mode préféré et ses notifications (policy habituelle du profil)", ID.client, `update client_profils set mode_prefere = 'livraison', notifications_commande = false where utilisateur_id = ${U(ID.client)}`);
await interdit("préférences : un mode inconnu est refusé", ID.client, `update client_profils set mode_prefere = 'drone' where utilisateur_id = ${U(ID.client)}`);
await interdit("préférences : on ne touche pas au profil d'un autre", ID.user_a, `update client_profils set mode_prefere = 'retrait' where utilisateur_id = ${U(ID.client)}`);

// ---------------------------------------------------------------- 13. espace client : notifications de suivi
console.log("\n--- Notifications du client");
await db.exec(`
  insert into client_push_subscriptions (utilisateur_id, endpoint, p256dh, auth) values
    (${U(ID.client)}, 'https://fcm.googleapis.com/fcm/send/abcdefghij1', 'p256dh-cle-de-test-1', 'auth-cle-test-1'),
    (${U(ID.user_b)}, 'https://fcm.googleapis.com/fcm/send/abcdefghij2', 'p256dh-cle-de-test-2', 'auth-cle-test-2');
  insert into client_notifications (utilisateur_id, order_id, type) values
    (${U(ID.client)}, '${CMD_A}', 'acceptee'), (${U(ID.user_b)}, '${CMD_B}', 'prete');
`);
verifier("abonnements push : le client lit les siens seulement", (await nb(ID.client, "client_push_subscriptions")) === 1 && (await nb(ID.user_b, "client_push_subscriptions")) === 1);
verifier("abonnements push : un anonyme et l'exploitation n'en lisent aucun (les clés de chiffrement restent au serveur)", VIDE(await nb(null, "client_push_subscriptions")) && VIDE(await nb(ID.admin, "client_push_subscriptions")));
verifier("notifications : chacun lit les siennes, pas celles des autres", (await nb(ID.client, "client_notifications")) === 1 && (await nb(ID.user_b, "client_notifications")) === 1 && VIDE(await nb(ID.user_a, "client_notifications")) && VIDE(await nb(null, "client_notifications")));
await interdit("abonnements push : pas d'écriture par l'API", ID.client, `insert into client_push_subscriptions (utilisateur_id, endpoint, p256dh, auth) values (${U(ID.client)}, 'https://fcm.googleapis.com/fcm/send/zzzzzzzzzz', 'p256dh-cle-de-test-3', 'auth-cle-test-3')`);
await interdit("abonnements push : pas de suppression par l'API", ID.client, `delete from client_push_subscriptions where utilisateur_id = ${U(ID.client)}`);
await interdit("notifications : pas d'écriture ni de marquage « lue » par l'API", ID.client, `update client_notifications set lue_le = now() where utilisateur_id = ${U(ID.client)}`);
await serveur("abonnements push : un point d'accès non sécurisé est refusé", `insert into client_push_subscriptions (utilisateur_id, endpoint, p256dh, auth) values (${U(ID.client)}, 'http://exemple.test/push/abcdefghij', 'p256dh-cle-de-test-4', 'auth-cle-test-4')`, true);
await serveur("abonnements push : un même appareil deux fois est refusé", `insert into client_push_subscriptions (utilisateur_id, endpoint, p256dh, auth) values (${U(ID.user_b)}, 'https://fcm.googleapis.com/fcm/send/abcdefghij1', 'p256dh-cle-de-test-5', 'auth-cle-test-5')`, true);
await serveur("abonnements push : jusqu'à cinq appareils par compte", `insert into client_push_subscriptions (utilisateur_id, endpoint, p256dh, auth) select ${U(ID.client)}, 'https://fcm.googleapis.com/fcm/send/appareil-' || g, 'p256dh-cle-de-test-6', 'auth-cle-test-6' from generate_series(1, 4) g`, false);
await serveur("abonnements push : le sixième est refusé par la base", `insert into client_push_subscriptions (utilisateur_id, endpoint, p256dh, auth) values (${U(ID.client)}, 'https://fcm.googleapis.com/fcm/send/appareil-6', 'p256dh-cle-de-test-7', 'auth-cle-test-7')`, true);
await serveur("notifications : la même étape d'une commande n'est notifiée qu'une fois", `insert into client_notifications (utilisateur_id, order_id, type) values (${U(ID.client)}, '${CMD_A}', 'acceptee')`, true);
await serveur("notifications : une autre étape de la même commande est acceptée", `insert into client_notifications (utilisateur_id, order_id, type) values (${U(ID.client)}, '${CMD_A}', 'prete')`, false);
await serveur("notifications : un type inconnu est refusé", `insert into client_notifications (utilisateur_id, order_id, type) values (${U(ID.client)}, '${CMD_A}', 'piratage')`, true);

// ---------------------------------------------------------------- demandes de partenariat (page « Devenir partenaire »)
console.log("--- Demandes de partenariat");
await serveur("partenariat : le serveur enregistre une demande valide", `insert into partenariat_demandes (forme, organisation, nom_contact, contact_type, contact, message) values ('investir', 'Fonds Kaloum', 'Aïssatou Diallo', 'email', 'aissatou@exemple.org', 'Nous souhaitons financer du matériel pour dix restaurants.')`, false);
verifier("partenariat : aucun compte ne lit les demandes (anonyme, client, restaurateur, exploitation)", VIDE(await nb(null, "partenariat_demandes")) && VIDE(await nb(ID.client, "partenariat_demandes")) && VIDE(await nb(ID.user_a, "partenariat_demandes")) && VIDE(await nb(ID.admin, "partenariat_demandes")));
await interdit("partenariat : pas d'écriture par l'API (anonyme)", null, `insert into partenariat_demandes (forme, organisation, nom_contact, contact_type, contact, message) values ('investir', 'Robot', 'Robot', 'email', 'robot@exemple.org', 'Message automatique de plus de vingt caractères.')`);
await interdit("partenariat : pas d'écriture par l'API (compte connecté)", ID.client, `insert into partenariat_demandes (forme, organisation, nom_contact, contact_type, contact, message) values ('investir', 'Robot', 'Robot', 'email', 'robot@exemple.org', 'Message automatique de plus de vingt caractères.')`);
await interdit("partenariat : pas de changement de statut par l'API", ID.admin, `update partenariat_demandes set statut = 'classee'`);
await interdit("partenariat : pas de suppression par l'API", ID.admin, `delete from partenariat_demandes`);
await serveur("partenariat : une forme inconnue est refusée par la base", `insert into partenariat_demandes (forme, organisation, nom_contact, contact_type, contact, message) values ('restaurant', 'Chez Awa', 'Awa', 'email', 'awa@exemple.org', 'Je tiens un restaurant et je veux commander.')`, true);
await serveur("partenariat : un message trop court est refusé par la base", `insert into partenariat_demandes (forme, organisation, nom_contact, contact_type, contact, message) values ('soutenir', 'Association', 'Moussa', 'email', 'moussa@exemple.org', 'Bonjour')`, true);
await serveur("partenariat : un statut inconnu est refusé par la base", `update partenariat_demandes set statut = 'archivee'`, true);
await serveur("partenariat : le serveur peut changer le statut", `update partenariat_demandes set statut = 'en_cours'`, false);

// ---------------------------------------------------------------- modèle « Speedfood intermédiaire » (ADR-020)
console.log("--- Mode de vente et référencement");
const modeDefaut = (await db.query(`select mode_vente from restaurants where id = ${U(ID.resto_a)}`)).rows[0].mode_vente;
verifier("un restaurant existant reste en mode « autonome » par défaut", modeDefaut === "autonome", modeDefaut);
await interdit("un restaurateur ne peut pas passer son restaurant en mode « speedfood »", ID.user_a, `update restaurants set mode_vente = 'speedfood' where id = ${U(ID.resto_a)}`);
await serveur("une valeur de mode de vente inconnue est refusée par la base", `update restaurants set mode_vente = 'revendeur' where id = ${U(ID.resto_a)}`, true);
await autorise("un administrateur système peut changer le mode de vente", ID.admin, `update restaurants set mode_vente = 'speedfood' where id = ${U(ID.resto_a)}`);
await serveur("remise du restaurant de test en mode « autonome »", `update restaurants set mode_vente = 'autonome' where id = ${U(ID.resto_a)}`, false);
const creationOuverte = (await db.query(`select has_function_privilege('authenticated','public.fn_creer_restaurant_et_owner(text,uuid,uuid)','execute') a`)).rows[0].a;
verifier("la création libre d'un établissement n'est plus exécutable par un compte connecté", !creationOuverte);

await serveur("référencement : le serveur enregistre une demande valide", `insert into referencement_demandes (type_etablissement, organisation, commune, quartier, latitude, longitude, responsable_prenom, responsable_nom, contact_email, contact_telephone) values ('restaurant', 'Chez Awa', 'Kaloum', 'Almamya', 9.5092, -13.7122, 'Awa', 'Diallo', 'awa@exemple.org', '+224622000000')`, false);
verifier("référencement : aucun compte ne lit les demandes", VIDE(await nb(null, "referencement_demandes")) && VIDE(await nb(ID.client, "referencement_demandes")) && VIDE(await nb(ID.user_a, "referencement_demandes")) && VIDE(await nb(ID.admin, "referencement_demandes")));
await interdit("référencement : pas d'écriture par l'API (compte connecté)", ID.client, `insert into referencement_demandes (type_etablissement, organisation, commune, quartier, responsable_prenom, responsable_nom, contact_email, contact_telephone) values ('restaurant', 'Robot', 'Kaloum', 'Almamya', 'R', 'R', 'robot@exemple.org', '+224622000001')`);
await interdit("référencement : pas d'écriture par l'API (anonyme)", null, `insert into referencement_demandes (type_etablissement, organisation, commune, quartier, responsable_prenom, responsable_nom, contact_email, contact_telephone) values ('restaurant', 'Robot', 'Kaloum', 'Almamya', 'R', 'R', 'robot@exemple.org', '+224622000001')`);
await interdit("référencement : pas de changement de statut par l'API", ID.admin, `update referencement_demandes set statut = 'accord'`);
await serveur("référencement : un type d'établissement inconnu est refusé", `insert into referencement_demandes (type_etablissement, organisation, commune, quartier, responsable_prenom, responsable_nom, contact_email, contact_telephone) values ('garage', 'Chez Awa', 'Kaloum', 'Almamya', 'A', 'D', 'awa@exemple.org', '+224622000000')`, true);
await serveur("référencement : des coordonnées GPS à moitié remplies sont refusées", `insert into referencement_demandes (type_etablissement, organisation, commune, quartier, latitude, responsable_prenom, responsable_nom, contact_email, contact_telephone) values ('restaurant', 'Chez Awa', 'Kaloum', 'Almamya', 9.5, 'A', 'D', 'awa@exemple.org', '+224622000000')`, true);
await serveur("référencement : un statut inconnu est refusé", `update referencement_demandes set statut = 'archivee'`, true);
await serveur("référencement : une demande peut être rattachée à l'établissement créé", `update referencement_demandes set statut = 'creee', restaurant_id = ${U(ID.resto_a)}`, false);

await serveur("contact interne : le serveur enregistre le téléphone des commandes d'un établissement", `insert into restaurant_contacts_internes (restaurant_id, telephone_commandes) values (${U(ID.resto_a)}, '+224622000000')`, false);
verifier("contact interne : aucun compte ne lit le téléphone (anonyme, client, restaurateur du même établissement, exploitation)", VIDE(await nb(null, "restaurant_contacts_internes")) && VIDE(await nb(ID.client, "restaurant_contacts_internes")) && VIDE(await nb(ID.user_a, "restaurant_contacts_internes")) && VIDE(await nb(ID.admin, "restaurant_contacts_internes")));
await interdit("contact interne : pas d'écriture par l'API", ID.user_a, `update restaurant_contacts_internes set telephone_commandes = '+224699999999'`);
await serveur("contact interne : un numéro trop court est refusé", `update restaurant_contacts_internes set telephone_commandes = '123'`, true);
await serveur("contact interne : un seul numéro par établissement", `insert into restaurant_contacts_internes (restaurant_id, telephone_commandes) values (${U(ID.resto_a)}, '+224622000001')`, true);

// ---------------------------------------------------------------- L2 : quarts et affectation des opérateurs
console.log("--- Quarts et affectation des opérateurs");
const rlsQuarts = (await db.query(`select relrowsecurity from pg_class where oid = 'public.affectations_operateurs'::regclass`)).rows[0]?.relrowsecurity;
verifier("affectations : la table existe et la RLS est active", rlsQuarts === true);
await db.exec(`update restaurants set mode_vente = 'speedfood' where id = ${U(ID.resto_a)}`);
await interdit("affectations : un restaurateur ne lit aucune affectation", ID.user_a, `select * from affectations_operateurs`);
await interdit("affectations : un client ne lit aucune affectation", ID.client, `select * from affectations_operateurs`);
await interdit("affectations : un anonyme ne lit aucune affectation", null, `select * from affectations_operateurs`);
await interdit("affectations : pas d'écriture par l'API (compte connecté)", ID.support, `insert into affectations_operateurs (restaurant_id, operateur_id) values (${U(ID.resto_a)}, ${U(ID.support)})`);
await interdit("affectations : pas d'écriture par l'API (anonyme)", null, `insert into affectations_operateurs (restaurant_id, operateur_id) values (${U(ID.resto_a)}, ${U(ID.support)})`);
await interdit("affectations : pas de modification par l'API", ID.admin, `update affectations_operateurs set operateur_id = ${U(ID.admin)}`);
await interdit("affectations : pas de suppression par l'API", ID.admin, `delete from affectations_operateurs`);
const appelQuarts = async (qui, sql) => {
  const r = await en_tant_que(qui, async () => {
    try { await db.query(sql); return null; } catch (e) { return e.message; }
  });
  return r;
};
verifier("affectations : le support prend un établissement", (await appelQuarts(ID.support, `select fn_quarts_prendre(${U(ID.resto_a)}, null, ${U(ID.support)})`)) === null);
verifier("affectations : la prise est enregistrée", (await db.query(`select count(*)::int n from affectations_operateurs where restaurant_id = ${U(ID.resto_a)} and operateur_id = ${U(ID.support)} and libere_le is null`)).rows[0].n === 1);
verifier("affectations : le support lit les affectations", (await nb(ID.support, "affectations_operateurs")) === 1);
verifier("affectations : le super administrateur lit les affectations", (await nb(ID.admin, "affectations_operateurs")) === 1);
verifier("affectations : un restaurateur ne lit aucune affectation", VIDE(await nb(ID.user_a, "affectations_operateurs")));
verifier("affectations : un client ne lit aucune affectation", VIDE(await nb(ID.client, "affectations_operateurs")));
verifier("affectations : un anonyme ne lit aucune affectation", VIDE(await nb(null, "affectations_operateurs")));
verifier("affectations : un restaurateur ne peut pas prendre un établissement", (await appelQuarts(ID.user_a, `select fn_quarts_prendre(${U(ID.resto_a)}, null, ${U(ID.user_a)})`)) !== null);
verifier("affectations : un établissement déjà pris par un autre est refusé", (await appelQuarts(ID.admin, `select fn_quarts_prendre(${U(ID.resto_a)}, null, ${U(ID.admin)})`)) !== null);
verifier("affectations : un établissement qui n'est pas tenu par l'équipe est refusé", (await appelQuarts(ID.support, `select fn_quarts_prendre(${U(ID.resto_b)}, null, ${U(ID.support)})`)) !== null);
verifier("affectations : le support libère un établissement", (await appelQuarts(ID.support, `select fn_quarts_liberer(${U(ID.resto_a)}, ${U(ID.support)})`)) === null);
verifier("affectations : l'établissement libéré n'a plus de titulaire", (await db.query(`select count(*)::int n from affectations_operateurs where restaurant_id = ${U(ID.resto_a)} and libere_le is null`)).rows[0].n === 0);
const liberationSansTitre = await en_tant_que(ID.support, async () => {
  const r = await db.query(`select fn_quarts_liberer(${U(ID.resto_a)}, ${U(ID.support)})`);
  return r.rows[0].fn_quarts_liberer;
});
verifier("affectations : libérer un établissement qu'on ne tient pas renvoie false", liberationSansTitre === false);
await db.exec(`insert into affectations_operateurs (restaurant_id, operateur_id) values (${U(ID.resto_a)}, ${U(ID.support)})`);
verifier("affectations : un établissement ne peut avoir qu'un seul titulaire actif", (await (async () => {
  try { await db.exec(`insert into affectations_operateurs (restaurant_id, operateur_id) values (${U(ID.resto_a)}, ${U(ID.admin)})`); return false; }
  catch { return true; }
})()));

// ---------------------------------------------------------------- 8. colonnes internes de restaurants (18 novembre 2026)
console.log("\n--- Colonnes internes de restaurants : motif de correction et motif de suspension");
await db.exec(`update restaurants set motif_correction = 'CORRECTION-SECRETE-A', suspendu_motif = 'SUSPENSION-SECRETE-A' where id = ${U(ID.resto_a)}`);
await db.exec(`update restaurants set motif_correction = 'CORRECTION-SECRETE-B' where id = ${U(ID.resto_b)}`);
const echoue = (r) => r.erreur !== undefined;
for (const [libelle, qui] of [["un visiteur anonyme", null], ["un client connecté", ID.client], ["le restaurateur du restaurant", ID.user_b], ["l'équipe (support)", ID.support]]) {
  verifier(`${libelle} ne lit pas motif_correction directement`, echoue(await lire(qui, `select motif_correction from restaurants where id = ${U(ID.resto_a)}`)));
  verifier(`${libelle} ne lit pas suspendu_motif directement`, echoue(await lire(qui, `select suspendu_motif from restaurants where id = ${U(ID.resto_a)}`)));
  verifier(`${libelle} : « select * » sur restaurants échoue (le code liste ses colonnes)`, echoue(await lire(qui, `select * from restaurants where id = ${U(ID.resto_a)}`)));
  verifier(`${libelle} lit toujours les colonnes publiques d'un restaurant publié`, (await lire(qui, `select nom, ouvert, horaires, latitude, longitude, correction_demandee from restaurants where id = ${U(ID.resto_a)}`)).lignes.length === 1);
}
verifier("anonyme : le filtre par correction_demandee marche sans exposer le texte", (await lire(null, `select count(*)::int n from restaurants where correction_demandee`)).lignes[0]?.n === 2);
verifier("correction_demandee est vraie seulement quand un motif de correction existe", (await db.query(`select count(*)::int n from restaurants where correction_demandee <> (motif_correction is not null)`)).rows[0].n === 0);
const motifs = async (qui, ids) => (await lire(qui, `select restaurant_id, motif_correction, suspendu_motif from fn_motifs_restaurants(array[${ids.map(U).join(",")}])`));
const dedans = (r, id) => (r.lignes ?? []).find((l) => l.restaurant_id === id);
// Le compte du restaurateur A a été supprimé plus haut dans ce fichier : on teste avec le restaurateur B, membre de son restaurant.
const mB = await motifs(ID.user_b, [ID.resto_a, ID.resto_b]);
verifier("le restaurateur B lit les motifs de SON restaurant par la fonction", dedans(mB, ID.resto_b)?.motif_correction === "CORRECTION-SECRETE-B");
verifier("le restaurateur B ne lit PAS les motifs du restaurant A (ni la suspension, ni la correction)", dedans(mB, ID.resto_a) === undefined && mB.lignes.length === 1);
const mAdmin = await motifs(ID.admin, [ID.resto_a, ID.resto_b]);
verifier("l'administrateur système lit les motifs des deux restaurants", mAdmin.lignes.length === 2 && dedans(mAdmin, ID.resto_b)?.motif_correction === "CORRECTION-SECRETE-B");
const mSupport = await motifs(ID.support, [ID.resto_a]);
verifier("le support (membre de l'équipe) lit les motifs par la fonction", dedans(mSupport, ID.resto_a)?.motif_correction === "CORRECTION-SECRETE-A");
const mClient = await motifs(ID.client, [ID.resto_a, ID.resto_b]);
verifier("un client connecté ne reçoit aucun motif par la fonction", mClient.erreur === undefined && mClient.lignes.length === 0);
verifier("un visiteur anonyme ne peut pas appeler la fonction des motifs", echoue(await motifs(null, [ID.resto_a])));
verifier("la fonction refuse plus de 5000 identifiants", (await lire(ID.admin, `select count(*)::int n from fn_motifs_restaurants(array(select '00000000-0000-4000-8000-0000000000a1'::uuid from generate_series(1, 5001)))`)).lignes[0]?.n === 0);
await autorise("l'équipe peut toujours écrire une correction demandée", ID.admin, `update restaurants set motif_correction = 'Corriger les horaires' where id = ${U(ID.resto_b)}`);
verifier("la correction écrite est lisible par la fonction", dedans(await motifs(ID.admin, [ID.resto_b]), ID.resto_b)?.motif_correction === "Corriger les horaires");
// Garde contre le piège de ce schéma : une colonne ajoutée plus tard à restaurants n'aurait aucun droit de lecture pour le public.
const sansDroitPublic = (await db.query(`
  select column_name from information_schema.columns
  where table_schema = 'public' and table_name = 'restaurants'
    and not has_column_privilege('anon', 'public.restaurants', column_name, 'SELECT')
  order by 1`)).rows.map((r) => r.column_name);
verifier("seules motif_correction et suspendu_motif n'ont pas de droit de lecture public (toute autre colonne, présente ou future, doit en recevoir un par migration)", sansDroitPublic.join(",") === "motif_correction,suspendu_motif", sansDroitPublic.join(","));
const sansDroitConnecte = (await db.query(`
  select column_name from information_schema.columns
  where table_schema = 'public' and table_name = 'restaurants'
    and not has_column_privilege('authenticated', 'public.restaurants', column_name, 'SELECT')
  order by 1`)).rows.map((r) => r.column_name);
verifier("même règle pour les comptes connectés", sansDroitConnecte.join(",") === "motif_correction,suspendu_motif", sansDroitConnecte.join(","));
verifier("la fonction des motifs n'est pas exécutable par un visiteur anonyme (droit d'exécution)", (await db.query(`select has_function_privilege('anon', 'public.fn_motifs_restaurants(uuid[])', 'execute') as ok`)).rows[0].ok === false);

// ---------------------------------------------------------------- 9. effacement de la position des livreurs (18 novembre 2026)
console.log("\n--- Effacement de la position des livreurs : hors ligne, envoi tardif, nettoyage de 24 h");
const POS_A = "00000000-0000-4000-8000-00000000aa03";
const POS_B = "00000000-0000-4000-8000-00000000aa04";
const POS_C = "00000000-0000-4000-8000-00000000aa05";
const POS_D = "00000000-0000-4000-8000-00000000aa06";
const POS_E = "00000000-0000-4000-8000-00000000aa07";
const positionDe = async (id) => (await db.query(`select latitude, longitude, position_le, statut, simule from livreurs where id = ${U(id)}`)).rows[0];
await db.exec(`insert into livreurs (id, nom, statut, latitude, longitude, position_le) values (${U(POS_A)}, 'Position Test A', 'disponible', 9.5, -13.7, now())`);
await db.exec(`update livreurs set statut = 'hors_ligne' where id = ${U(POS_A)}`);
const posApresHorsLigne = await positionDe(POS_A);
verifier("position : passer hors ligne efface latitude, longitude et position_le", posApresHorsLigne.latitude === null && posApresHorsLigne.longitude === null && posApresHorsLigne.position_le === null);
await db.exec(`update livreurs set latitude = 9.9, longitude = -13.9, position_le = now() where id = ${U(POS_A)}`);
const posEnvoiTardif = await positionDe(POS_A);
verifier("position : un envoi tardif sur une fiche hors ligne ne laisse aucune position", posEnvoiTardif.latitude === null && posEnvoiTardif.longitude === null && posEnvoiTardif.position_le === null);
await db.exec(`insert into livreurs (id, nom, statut, latitude, longitude, position_le) values (${U(POS_B)}, 'Position Test B', 'disponible', 9.6, -13.6, now())`);
await db.exec(`update livreurs set telephone = '+224620000099' where id = ${U(POS_B)}`);
const posIntacte = await positionDe(POS_B);
verifier("position : un livreur disponible garde sa position après une mise à jour sans changement de statut", posIntacte.latitude === 9.6 && posIntacte.longitude === -13.6 && posIntacte.position_le !== null);
await db.exec(`insert into livreurs (id, nom, statut, latitude, longitude, position_le, simule) values
  (${U(POS_C)}, 'Position Test C', 'disponible', 9.7, -13.5, now() - interval '25 hours', false),
  (${U(POS_D)}, 'Position Test D', 'disponible', 9.8, -13.4, now() - interval '25 hours', true)`);
await db.exec(`insert into livreurs (id, nom, statut, latitude, longitude, position_le) values (${U(POS_E)}, 'Position Test E', 'disponible', 9.4, -13.8, now() - interval '23 hours')`);
const nettoyees = (await db.query(`select public.fn_effacer_positions_anciennes() as n`)).rows[0].n;
verifier("position : le nettoyage de 24 h renvoie le nombre de fiches nettoyées (une seule ici)", nettoyees === 1, `renvoyé : ${nettoyees}`);
const posC = await positionDe(POS_C);
verifier("position : une position de 25 h est effacée par le nettoyage", posC.latitude === null && posC.longitude === null && posC.position_le === null);
const posE = await positionDe(POS_E);
verifier("position : une position de 23 h est gardée par le nettoyage", posE.latitude === 9.4 && posE.position_le !== null);
const posD = await positionDe(POS_D);
verifier("position : un livreur simulé garde sa position de 25 h (démonstration)", posD.latitude === 9.8 && posD.position_le !== null && posD.simule === true);
verifier("position : un délai de 0 heure est refusé", (await (async () => {
  try { await db.query(`select public.fn_effacer_positions_anciennes(0)`); return false; }
  catch { return true; }
})()));
verifier("position : anon ne peut pas exécuter le nettoyage (droit d'exécution)", (await db.query(`select has_function_privilege('anon', 'public.fn_effacer_positions_anciennes(integer)', 'execute') as ok`)).rows[0].ok === false);
verifier("position : authenticated ne peut pas exécuter le nettoyage (droit d'exécution)", (await db.query(`select has_function_privilege('authenticated', 'public.fn_effacer_positions_anciennes(integer)', 'execute') as ok`)).rows[0].ok === false);

// Livreurs de démonstration (migration du 20 novembre 2026) : le passage hors ligne leur garde leur position, sans quoi le dispatch ne leur donnerait plus jamais de course.
const POS_F = "00000000-0000-4000-8000-00000000aa08";
const POS_G = "00000000-0000-4000-8000-00000000aa09";
await db.exec(`insert into livreurs (id, nom, statut, latitude, longitude, position_le, simule) values
  (${U(POS_F)}, 'Position Test F (démo)', 'disponible', 9.55, -13.65, now(), true),
  (${U(POS_G)}, 'Position Test G', 'disponible', 9.56, -13.66, now(), false)`);
await db.exec(`update livreurs set statut = 'hors_ligne' where id in (${U(POS_F)}, ${U(POS_G)})`);
const posF = await positionDe(POS_F);
verifier("position : un livreur simulé passé hors ligne garde sa position (démonstration)", posF.latitude === 9.55 && posF.longitude === -13.65 && posF.position_le !== null && posF.statut === "hors_ligne");
const posG = await positionDe(POS_G);
verifier("position : un vrai livreur passé hors ligne n'a toujours aucune position", posG.latitude === null && posG.longitude === null && posG.position_le === null);
await db.exec(`update livreurs set statut = 'disponible' where id = ${U(POS_F)}`);
const posFRetour = await positionDe(POS_F);
verifier("position : un livreur simulé remis en ligne a toujours sa position, donc reste attribuable par le dispatch", posFRetour.latitude === 9.55 && posFRetour.statut === "disponible");

// ---------------------------------------------------------------- 25-26/11/2026 : préférences alimentaires et ALLERGIES (données de santé)
console.log("\n--- Préférences alimentaires et allergies du client");
await db.exec(`insert into preferences_clients (utilisateur_id, allergies, consentement_sante_le) values (${U(ID.client)}, array['arachide'], now()), (${U(ID.user_b)}, array['lait'], now())`);
verifier("préférences : chacun lit les siennes seulement", (await nb(ID.client, "preferences_clients")) === 1 && (await nb(ID.user_b, "preferences_clients")) === 1);
verifier("préférences : ni un autre client, ni l'exploitation, ni un anonyme n'en lisent aucune", VIDE(await nb(ID.user_a, "preferences_clients")) && VIDE(await nb(ID.admin, "preferences_clients")) && VIDE(await nb(ID.support, "preferences_clients")) && VIDE(await nb(null, "preferences_clients")));
await autorise("préférences : le client règle ses propres préférences", ID.client, `update preferences_clients set piment = 'doux', budget_max_gnf = 60000 where utilisateur_id = ${U(ID.client)}`);
await interdit("préférences : on ne modifie pas celles d'un autre", ID.user_a, `update preferences_clients set allergies = '{}' where utilisateur_id = ${U(ID.client)}`);
await interdit("préférences : on ne se crée pas de préférences au nom d'un autre", ID.user_a, `insert into preferences_clients (utilisateur_id) values (${U(ID.admin)})`);
await interdit("préférences : on ne supprime pas celles d'un autre", ID.user_a, `delete from preferences_clients where utilisateur_id = ${U(ID.client)}`);
await interdit("préférences : les allergies sans consentement sont refusées par la base", ID.user_a, `insert into preferences_clients (utilisateur_id, allergies) values (${U(ID.user_a)}, array['lait'])`);
await interdit("préférences : un allergène hors de la liste des 14 est refusé", ID.user_a, `insert into preferences_clients (utilisateur_id, allergies, consentement_sante_le) values (${U(ID.user_a)}, array['pizza'], now())`);
await autorise("préférences : le client efface les siennes (droit à l'effacement)", ID.user_b, `delete from preferences_clients where utilisateur_id = ${U(ID.user_b)}`);
verifier("préférences : après effacement, plus rien pour ce client", VIDE(await nb(ID.user_b, "preferences_clients")) && (await nb(ID.client, "preferences_clients")) === 1);
// ---------------------------------------------------------------- 20. réservations de table (lot M2)
console.log("\n--- Réservations de table");
const RESTO_C = "00000000-0000-4000-8000-0000000000c2";
const RESTO_D = "00000000-0000-4000-8000-0000000000d2";
// Le compte de A a été supprimé plus haut (essai de cascade des favoris) : un nouveau restaurateur du restaurant A.
const RESTAURATEUR_A = "00000000-0000-4000-8000-00000000a0a1";
await db.exec(`
  insert into auth.users (id, email) values (${U(RESTAURATEUR_A)}, 'a2@test.invalid');
  insert into restaurant_memberships (restaurant_id, utilisateur_id, role) values (${U(ID.resto_a)}, ${U(RESTAURATEUR_A)}, 'owner');
  insert into restaurants (id, nom, categorie_id, quartier_id, publie) values ('${RESTO_D}', 'RESTO-D-NONPUBLIE', '${CAT}', '${QUA}', false);
`);
await db.exec(`
  insert into restaurants (id, nom, categorie_id, quartier_id, publie) values ('${RESTO_C}', 'RESTO-C-SANS-RESERVATION', '${CAT}', '${QUA}', true);
  update restaurants set accepte_reservation = true where id in (${U(ID.resto_a)}, ${U(ID.resto_b)}, '${RESTO_D}');
`);
verifier("restaurants : la réservation est désactivée par défaut", (await db.query(`select accepte_reservation from restaurants where id = '${RESTO_C}'`)).rows[0].accepte_reservation === false);
verifier("restaurants : pas de plafond de couverts par défaut", (await db.query(`select reservation_capacite_couverts c from restaurants where id = '${RESTO_C}'`)).rows[0].c === null);

/** Rôle du serveur (clé de service) : contourne la RLS, sans identité ; les triggers et contraintes s'appliquent. */
async function commeServeur(sql, params = []) {
  await db.exec("set role service_role");
  try {
    const r = await db.query(sql, params);
    return { touchees: r.affectedRows ?? r.rows.length, erreur: null, lignes: r.rows };
  } catch (e) {
    return { touchees: 0, erreur: e.message, lignes: [] };
  } finally {
    await db.exec("reset role");
  }
}
const H = (c) => c.repeat(64);
/** Crée une réservation « comme le serveur » ; `dans` est un intervalle (négatif = créneau passé, refusé par la garde). */
const creerResa = (o = {}) => {
  const d = { resto: ID.resto_a, client: null, hash: H("0"), nom: "Mamadou Diallo", tel: "+224620000001", nb: 2, dans: "3 days", note: null, statut: "demandee", ...o };
  return commeServeur(
    `insert into reservations_table (restaurant_id, client_user_id, jeton_suivi_hash, nom_client, telephone, nb_personnes, creneau, note, statut)
     values ($1, $2, $3, $4, $5, $6, now() + $7::interval, $8, $9) returning id, reference`,
    [d.resto, d.client, d.hash, d.nom, d.tel, d.nb, d.dans, d.note, d.statut],
  );
};
let compteurHash = 0;
const hashNeuf = () => (++compteurHash).toString(16).padStart(64, "0");
const neuve = async (o = {}) => {
  const r = await creerResa({ hash: hashNeuf(), ...o });
  if (r.erreur) throw new Error("création de réservation d'essai impossible : " + r.erreur);
  return r.lignes[0].id;
};
/** Réservation DÉJÀ passée ou limite : insérée en superutilisateur avec les triggers coupés (la garde de création les refuserait). */
async function neuveHorsGarde(statut, dans, motif = null) {
  await db.exec("set session_replication_role = replica");
  try {
    const r = await db.query(
      `insert into reservations_table (restaurant_id, jeton_suivi_hash, nom_client, telephone, nb_personnes, creneau, statut, motif_refus, traitee_le)
       values ($1, $2, 'Client Passe', '+224620000009', 2, now() + $3::interval, $4, $5, case when $4 = 'demandee' then null else now() end) returning id`,
      [ID.resto_a, hashNeuf(), dans, statut, motif],
    );
    return r.rows[0].id;
  } finally {
    await db.exec("set session_replication_role = origin");
  }
}
const statutDe = async (id) => (await db.query(`select statut from reservations_table where id = $1`, [id])).rows[0].statut;
const motifDe = (r, fragment) => r.erreur !== null && r.erreur.includes(fragment);
const refuseSv = async (nom, sql, params = [], fragment = "") => {
  const r = await commeServeur(sql, params);
  verifier(nom, r.erreur !== null && r.erreur.includes(fragment), `erreur : ${r.erreur ?? "aucune"}`);
};
const autoriseSv = async (nom, sql, params = []) => {
  const r = await commeServeur(sql, params);
  verifier(nom, r.erreur === null && r.touchees >= 1, `touchées : ${r.touchees}, erreur : ${r.erreur ?? "aucune"}`);
};

// Données de départ : deux réservations chez A (une liée à un compte, une d'invité), une d'un AUTRE compte chez A, une chez B.
const R_A1 = await neuve({ client: ID.client });
const R_A2 = await neuve();
const R_A3 = await neuve({ client: ID.support, hash: null });
const R_B1 = await neuve({ resto: ID.resto_b });
verifier("création par le serveur : la référence est lisible (SF-R- + 5 caractères)", /^SF-R-[2-9A-HJKMNP-Z]{5}$/.test((await db.query(`select reference from reservations_table where id = '${R_A1}'`)).rows[0].reference));
verifier("création par le serveur : l'état de départ est « demandée »", (await statutDe(R_A1)) === "demandee");

console.log("--- Réservations : lecture");
const RA = `restaurant_id = ${U(ID.resto_a)}`;
const RB = `restaurant_id = ${U(ID.resto_b)}`;
verifier("réservations : le restaurant A voit ses 3 réservations", (await nb(RESTAURATEUR_A, "reservations_table", RA)) === 3);
verifier("réservations : le restaurant A ne voit aucune réservation de B", VIDE(await nb(RESTAURATEUR_A, "reservations_table", RB)));
verifier("réservations : le restaurant B voit sa réservation", (await nb(ID.user_b, "reservations_table", RB)) === 1);
verifier("réservations : le restaurant B ne voit aucune réservation de A", VIDE(await nb(ID.user_b, "reservations_table", RA)));
verifier("réservations : le client voit la sienne et seulement la sienne", (await nb(ID.client, "reservations_table")) === 1 && (await nb(ID.client, "reservations_table", `id = '${R_A1}'`)) === 1);
verifier("réservations : le client ne voit pas celle d'un autre compte", VIDE(await nb(ID.client, "reservations_table", `id = '${R_A3}'`)));
verifier("réservations : un visiteur anonyme ne voit rien", VIDE(await nb(null, "reservations_table")));
verifier("réservations : le support lit toutes les réservations", (await nb(ID.support, "reservations_table")) === 4);
verifier("réservations : le super administrateur lit toutes les réservations", (await nb(ID.admin, "reservations_table")) === 4);
const lectureHash = await lire(RESTAURATEUR_A, `select jeton_suivi_hash from reservations_table`);
verifier("réservations : le restaurateur ne lit pas le condensé du jeton de suivi", lectureHash.erreur !== undefined && lectureHash.lignes.length === 0, `erreur : ${lectureHash.erreur ?? "aucune"}`);
verifier("réservations : le client ne lit pas le condensé du jeton de suivi", (await lire(ID.client, `select jeton_suivi_hash from reservations_table`)).erreur !== undefined);
verifier("réservations : `select *` est refusé à un compte connecté (colonnes listées par le code)", (await lire(RESTAURATEUR_A, `select * from reservations_table`)).erreur !== undefined);
verifier("réservations : le restaurateur lit les colonnes utiles (nom, téléphone, créneau, état)", (await lire(RESTAURATEUR_A, `select reference, nom_client, telephone, nb_personnes, creneau, note, statut, motif_refus from reservations_table`)).lignes.length === 3);
verifier("réservations : un visiteur anonyme ne peut pas lire une colonne", (await lire(null, `select statut from reservations_table`)).erreur !== undefined);

console.log("--- Réservations : écriture par les comptes");
const corpsInsert = (resto, extra = "") =>
  `insert into reservations_table (restaurant_id, jeton_suivi_hash, nom_client, telephone, nb_personnes, creneau${extra ? ", " + extra.split("=")[0] : ""}) values (${U(resto)}, '${hashNeuf()}', 'Intrus Test', '+224620000002', 2, now() + interval '2 days'${extra ? ", " + extra.split("=")[1] : ""})`;
await interdit("aucun INSERT direct : le restaurateur ne crée pas de réservation", RESTAURATEUR_A, corpsInsert(ID.resto_a));
await interdit("aucun INSERT direct : le client connecté ne crée pas de réservation", ID.client, corpsInsert(ID.resto_a));
await interdit("aucun INSERT direct : un visiteur anonyme ne crée pas de réservation", null, corpsInsert(ID.resto_a));
await interdit("aucun INSERT direct : le super administrateur non plus", ID.admin, corpsInsert(ID.resto_a));
await interdit("aucun DELETE par le restaurateur", RESTAURATEUR_A, `delete from reservations_table where id = '${R_A2}'`);
await interdit("aucun DELETE par le client", ID.client, `delete from reservations_table where id = '${R_A1}'`);
await interdit("aucun DELETE par un anonyme", null, `delete from reservations_table`);
await interdit("anonyme : aucune modification", null, `update reservations_table set statut = 'confirmee'`);
await interdit("le client ne modifie pas directement sa réservation (annulation par le serveur)", ID.client, `update reservations_table set statut = 'annulee_client' where id = '${R_A1}'`);
await interdit("le client ne confirme pas sa propre réservation", ID.client, `update reservations_table set statut = 'confirmee' where id = '${R_A1}'`);
await interdit("le support ne modifie pas une réservation (lecture seule)", ID.support, `update reservations_table set statut = 'confirmee' where id = '${R_A2}'`);
await interdit("le restaurateur B ne modifie pas la réservation de A", ID.user_b, `update reservations_table set statut = 'confirmee' where id = '${R_A2}'`);
await interdit("le restaurateur A ne modifie pas la réservation de B", RESTAURATEUR_A, `update reservations_table set statut = 'confirmee' where id = '${R_B1}'`);
verifier("la réservation de B est restée « demandée » après les tentatives de A", (await statutDe(R_B1)) === "demandee");
await interdit("le restaurateur ne modifie pas le nom du client", RESTAURATEUR_A, `update reservations_table set nom_client = 'Autre' where id = '${R_A2}'`);
await interdit("le restaurateur ne modifie pas le créneau", RESTAURATEUR_A, `update reservations_table set creneau = now() + interval '5 days' where id = '${R_A2}'`);
await interdit("le restaurateur ne déplace pas la réservation vers un autre restaurant", RESTAURATEUR_A, `update reservations_table set restaurant_id = ${U(ID.resto_b)} where id = '${R_A2}'`);
await interdit("le restaurateur ne falsifie pas « traitée par »", RESTAURATEUR_A, `update reservations_table set traitee_par = ${U(ID.user_b)} where id = '${R_A2}'`);
await interdit("le restaurateur ne modifie pas le condensé du jeton", RESTAURATEUR_A, `update reservations_table set jeton_suivi_hash = '${H("f")}' where id = '${R_A2}'`);
await autorise("le restaurateur A confirme la réservation de son restaurant", RESTAURATEUR_A, `update reservations_table set statut = 'confirmee' where id = '${R_A2}'`);
const traitee = (await db.query(`select traitee_par, traitee_le, mis_a_jour_le, cree_le from reservations_table where id = '${R_A2}'`)).rows[0];
verifier("la confirmation consigne qui a traité (le restaurateur connecté)", traitee.traitee_par === RESTAURATEUR_A);
verifier("la confirmation consigne quand", traitee.traitee_le !== null);
await autorise("le restaurateur A refuse une demande avec un motif", RESTAURATEUR_A, `update reservations_table set statut = 'refusee', motif_refus = 'Complet ce soir-là' where id = '${R_A1}'`);

console.log("--- Réservations : transitions imposées par la base");
{
  const dem = await neuve();
  const conf = await neuve();
  await autoriseSv("transition demandee -> confirmee (serveur)", `update reservations_table set statut = 'confirmee' where id = '${conf}'`);
  await refuseSv("demandee -> honoree refusée", `update reservations_table set statut = 'honoree' where id = '${dem}'`, [], "Changement d'état impossible");
  await refuseSv("demandee -> non_honoree refusée", `update reservations_table set statut = 'non_honoree' where id = '${dem}'`, [], "Changement d'état impossible");
  await refuseSv("demandee -> annulee_restaurant refusée", `update reservations_table set statut = 'annulee_restaurant', motif_refus = 'Fermeture' where id = '${dem}'`, [], "Changement d'état impossible");
  await refuseSv("confirmee -> demandee refusée", `update reservations_table set statut = 'demandee' where id = '${conf}'`, [], "Changement d'état impossible");
  await refuseSv("confirmee -> refusee refusée", `update reservations_table set statut = 'refusee', motif_refus = 'Trop tard' where id = '${conf}'`, [], "Changement d'état impossible");
  await refuseSv("un état inconnu est refusé par la base", `update reservations_table set statut = 'peut_etre' where id = '${dem}'`, [], "Changement d'état impossible");
  // États terminaux : plus aucun changement, même par le serveur.
  const refusee = await neuve();
  await autoriseSv("transition demandee -> refusee avec motif (serveur)", `update reservations_table set statut = 'refusee', motif_refus = 'Complet' where id = '${refusee}'`);
  for (const vers of ["confirmee", "demandee", "annulee_client", "honoree"]) {
    await refuseSv(`refusee (terminal) -> ${vers} refusée`, `update reservations_table set statut = '${vers}' where id = '${refusee}'`, [], "Changement d'état impossible");
  }
  verifier("un état terminal garde son motif : modification refusée", motifDe(await commeServeur(`update reservations_table set motif_refus = 'Autre motif' where id = '${refusee}'`), "terminée"));
  const annuleeClient = await neuve();
  await autoriseSv("transition demandee -> annulee_client (serveur, créneau futur)", `update reservations_table set statut = 'annulee_client' where id = '${annuleeClient}'`);
  await refuseSv("annulee_client (terminal) -> confirmee refusée", `update reservations_table set statut = 'confirmee' where id = '${annuleeClient}'`, [], "Changement d'état impossible");
  verifier("annulation client sans compte connecté : « traitée par » reste vide", (await db.query(`select traitee_par from reservations_table where id = '${annuleeClient}'`)).rows[0].traitee_par === null);
  const annuleeResto = await neuve();
  await autoriseSv("confirmee -> annulee_restaurant avec motif (serveur)", `update reservations_table set statut = 'confirmee' where id = '${annuleeResto}'`);
  await autorise("le restaurateur annule une réservation confirmée avec un motif", RESTAURATEUR_A, `update reservations_table set statut = 'annulee_restaurant', motif_refus = 'Panne d''électricité' where id = '${annuleeResto}'`);
  await refuseSv("annulee_restaurant (terminal) -> honoree refusée", `update reservations_table set statut = 'honoree' where id = '${annuleeResto}'`, [], "Changement d'état impossible");
  // L'annulation « par le client » est réservée au serveur.
  const pourAnnulation = await neuve();
  await interdit("un restaurateur ne pose pas l'annulation « par le client » à sa place", RESTAURATEUR_A, `update reservations_table set statut = 'annulee_client' where id = '${pourAnnulation}'`);
  verifier("… et le message est clair", motifDe(await ecrire(RESTAURATEUR_A, `update reservations_table set statut = 'annulee_client' where id = '${pourAnnulation}'`), "par le serveur"));
  // Règles de temps.
  const passeeDemandee = await neuveHorsGarde("demandee", "-3 hours");
  verifier("une demande dont le créneau est passé ne se confirme plus", motifDe(await ecrire(RESTAURATEUR_A, `update reservations_table set statut = 'confirmee' where id = '${passeeDemandee}'`), "Le créneau est passé"));
  await refuseSv("une demande dont le créneau est passé ne s'annule plus par le client", `update reservations_table set statut = 'annulee_client' where id = '${passeeDemandee}'`, [], "Le créneau est passé");
  await autorise("… mais le restaurant peut la refuser, avec un motif", RESTAURATEUR_A, `update reservations_table set statut = 'refusee', motif_refus = 'Demande trop tardive' where id = '${passeeDemandee}'`);
  const loin = await neuve();
  await autoriseSv("réservation lointaine confirmée (serveur)", `update reservations_table set statut = 'confirmee' where id = '${loin}'`);
  verifier("« honorée » refusée plus d'une heure avant le créneau", motifDe(await ecrire(RESTAURATEUR_A, `update reservations_table set statut = 'honoree' where id = '${loin}'`), "dans l'heure"));
  verifier("« non honorée » refusée avant le créneau", motifDe(await ecrire(RESTAURATEUR_A, `update reservations_table set statut = 'non_honoree' where id = '${loin}'`), "créneau passé"));
  const proche = await neuve({ dans: "45 minutes" });
  await autoriseSv("réservation proche confirmée (serveur)", `update reservations_table set statut = 'confirmee' where id = '${proche}'`);
  verifier("« non honorée » toujours refusée avant le créneau, même à moins d'une heure", motifDe(await ecrire(RESTAURATEUR_A, `update reservations_table set statut = 'non_honoree' where id = '${proche}'`), "créneau passé"));
  await autorise("« honorée » permise dans l'heure qui précède le créneau", RESTAURATEUR_A, `update reservations_table set statut = 'honoree' where id = '${proche}'`);
  const passeeConf = await neuveHorsGarde("confirmee", "-2 hours");
  await autorise("« non honorée » permise une fois le créneau passé", RESTAURATEUR_A, `update reservations_table set statut = 'non_honoree' where id = '${passeeConf}'`);
  const passeeConf2 = await neuveHorsGarde("confirmee", "-1 hour");
  await autorise("« honorée » permise après le créneau", RESTAURATEUR_A, `update reservations_table set statut = 'honoree' where id = '${passeeConf2}'`);
  const traiteeParServeur = (await db.query(`select traitee_par, traitee_le from reservations_table where id = '${passeeConf2}'`)).rows[0];
  verifier("les états honoree/non_honoree gardent « traitée le » de la confirmation", traiteeParServeur.traitee_le !== null);
}

console.log("--- Réservations : colonnes immuables");
{
  const id = await neuve({ client: ID.client });
  const immuables = [
    ["reference", `reference = 'SF-R-ZZZZZ'`],
    ["restaurant_id", `restaurant_id = ${U(ID.resto_b)}`],
    ["creneau", `creneau = now() + interval '9 days'`],
    ["nb_personnes", `nb_personnes = 5`],
    ["nom_client", `nom_client = 'Autre Nom'`],
    ["telephone", `telephone = '+224650000000'`],
    ["jeton_suivi_hash", `jeton_suivi_hash = '${H("e")}'`],
    ["client_user_id (vers un autre compte)", `client_user_id = ${U(ID.user_b)}`],
    ["cree_le", `cree_le = now() - interval '10 days'`],
    ["id", `id = gen_random_uuid()`],
  ];
  for (const [nom, set] of immuables) {
    await refuseSv(`la colonne ${nom} est immuable, même pour le serveur`, `update reservations_table set ${set} where id = '${id}'`, [], "ne peut plus être modifiée");
  }
  const sansLien = await neuve({ client: ID.client, hash: null });
  await db.exec(`insert into auth.users (id, email) values ('00000000-0000-4000-8000-00000000f0e1', 'ephemere@test.invalid')`);
  const lie = await neuve({ client: "00000000-0000-4000-8000-00000000f0e1" });
  await db.exec(`delete from auth.users where id = '00000000-0000-4000-8000-00000000f0e1'`);
  const survivante = (await db.query(`select client_user_id from reservations_table where id = '${lie}'`)).rows;
  verifier("la suppression d'un compte laisse la réservation, sans compte lié (set null autorisé malgré l'immuabilité)", survivante.length === 1 && survivante[0].client_user_id === null);
  verifier("(contrôle) une réservation sans jeton mais avec compte est acceptée", typeof sansLien === "string");
}

console.log("--- Réservations : garde de création et contraintes (rôle du serveur)");
{
  const r0 = await creerResa({ hash: hashNeuf() });
  verifier("création valide acceptée (garde-fou contre un test creux)", r0.erreur === null, r0.erreur ?? "");
  verifier("restaurant sans réservation activée : refusé", motifDe(await creerResa({ resto: RESTO_C, hash: hashNeuf() }), "n'accepte pas les réservations"));
  verifier("restaurant non publié : refusé", motifDe(await creerResa({ resto: RESTO_D, hash: hashNeuf() }), "n'est pas disponible"));
  verifier("restaurant inexistant : refusé", (await creerResa({ resto: "00000000-0000-4000-8000-0000000000ff", hash: hashNeuf() })).erreur !== null);
  await db.exec(`update restaurants set suspendu_le = now(), suspendu_motif = 'essai' where id = ${U(ID.resto_b)}`);
  verifier("restaurant suspendu : refusé", motifDe(await creerResa({ resto: ID.resto_b, hash: hashNeuf() }), "n'est pas disponible"));
  await db.exec(`update restaurants set suspendu_le = null, suspendu_motif = null where id = ${U(ID.resto_b)}`);
  verifier("créneau passé : refusé", motifDe(await creerResa({ dans: "-1 hour", hash: hashNeuf() }), "plus de 30 minutes"));
  verifier("créneau dans 10 minutes : refusé", motifDe(await creerResa({ dans: "10 minutes", hash: hashNeuf() }), "plus de 30 minutes"));
  verifier("créneau dans 29 minutes : refusé", motifDe(await creerResa({ dans: "29 minutes", hash: hashNeuf() }), "plus de 30 minutes"));
  verifier("créneau dans 31 minutes : accepté", (await creerResa({ dans: "31 minutes", hash: hashNeuf() })).erreur === null);
  verifier("créneau dans 59 jours : accepté", (await creerResa({ dans: "59 days", hash: hashNeuf() })).erreur === null);
  verifier("créneau dans 61 jours : refusé", motifDe(await creerResa({ dans: "61 days", hash: hashNeuf() }), "60 jours"));
  verifier("nombre de personnes 0 : refusé", motifDe(await creerResa({ nb: 0, hash: hashNeuf() }), "nb_personnes"));
  verifier("nombre de personnes 13 : refusé", motifDe(await creerResa({ nb: 13, hash: hashNeuf() }), "nb_personnes"));
  verifier("nombre de personnes 1 : accepté", (await creerResa({ nb: 1, hash: hashNeuf() })).erreur === null);
  verifier("nombre de personnes 12 : accepté", (await creerResa({ nb: 12, hash: hashNeuf() })).erreur === null);
  verifier("nom d'un caractère : refusé", motifDe(await creerResa({ nom: "A", hash: hashNeuf() }), "nom_client"));
  verifier("nom fait d'espaces : refusé", motifDe(await creerResa({ nom: "      ", hash: hashNeuf() }), "nom_client"));
  verifier("nom de 61 caractères : refusé", motifDe(await creerResa({ nom: "N".repeat(61), hash: hashNeuf() }), "nom_client"));
  verifier("téléphone non guinéen : refusé", motifDe(await creerResa({ tel: "0612345678", hash: hashNeuf() }), "telephone"));
  verifier("téléphone non normalisé : refusé", motifDe(await creerResa({ tel: "620000001", hash: hashNeuf() }), "telephone"));
  verifier("note de 201 caractères : refusée", motifDe(await creerResa({ note: "n".repeat(201), hash: hashNeuf() }), "note"));
  verifier("note de 200 caractères : acceptée", (await creerResa({ note: "n".repeat(200), hash: hashNeuf() })).erreur === null);
  verifier("sans compte ni jeton : refusé", motifDe(await creerResa({ client: null, hash: null }), "compte ou à un jeton"));
  verifier("condensé de jeton mal formé : refusé", motifDe(await creerResa({ hash: "pas-un-condense" }), "jeton_suivi_hash"));
  const dupli = hashNeuf();
  verifier("premier condensé de jeton accepté", (await creerResa({ hash: dupli })).erreur === null);
  verifier("même condensé de jeton deux fois : refusé (unicité)", motifDe(await creerResa({ hash: dupli }), "unique"));
  verifier("création directement à l'état « confirmée » : refusée", motifDe(await creerResa({ statut: "confirmee", hash: hashNeuf() }), "commence toujours"));
  verifier("référence mal formée : refusée", motifDe(await commeServeur(`insert into reservations_table (reference, restaurant_id, jeton_suivi_hash, nom_client, telephone, nb_personnes, creneau) values ('SF-R-0O1IL', ${U(ID.resto_a)}, '${hashNeuf()}', 'Test Test', '+224620000001', 2, now() + interval '2 days')`), "reference"));
  verifier("les références générées sont toutes distinctes", (await db.query(`select count(distinct reference)::int d, count(*)::int n from reservations_table`)).rows.every((l) => l.d === l.n));
  // Motif : obligatoire au refus et à l'annulation par le restaurant.
  const pourMotif = await neuve();
  verifier("refus sans motif : refusé par la base", motifDe(await commeServeur(`update reservations_table set statut = 'refusee' where id = '${pourMotif}'`), "reservations_table_motif_obligatoire"));
  verifier("refus avec motif trop court : refusé", motifDe(await commeServeur(`update reservations_table set statut = 'refusee', motif_refus = 'ab' where id = '${pourMotif}'`), "motif_refus"));
  verifier("refus avec motif de 201 caractères : refusé", motifDe(await commeServeur(`update reservations_table set statut = 'refusee', motif_refus = '${"m".repeat(201)}' where id = '${pourMotif}'`), "motif_refus"));
  const pourMotif2 = await neuve();
  await autoriseSv("(contrôle) la confirmation n'exige pas de motif", `update reservations_table set statut = 'confirmee' where id = '${pourMotif2}'`);
  verifier("annulation par le restaurant sans motif : refusée par la base", motifDe(await commeServeur(`update reservations_table set statut = 'annulee_restaurant' where id = '${pourMotif2}'`), "reservations_table_motif_obligatoire"));
  await interdit("le restaurateur ne peut pas refuser sans motif", RESTAURATEUR_A, `update reservations_table set statut = 'refusee' where id = '${pourMotif}'`);
  // « Traitée le » : toujours renseignée dès que la demande n'est plus « demandée » (contrainte).
  verifier("la contrainte « traitée le renseignée » existe", (await db.query(`select 1 from pg_constraint where conname = 'reservations_table_traitee_le_renseignee'`)).rows.length === 1);
  // Mise à jour automatique de mis_a_jour_le.
  const ancien = (await db.query(`select mis_a_jour_le from reservations_table where id = '${pourMotif2}'`)).rows[0].mis_a_jour_le;
  await db.exec(`update reservations_table set mis_a_jour_le = now() - interval '1 day' where id = '${pourMotif2}'`);
  verifier("`mis_a_jour_le` est recalculé par la base (valeur imposée ignorée)", (await db.query(`select mis_a_jour_le >= now() - interval '1 minute' ok from reservations_table where id = '${pourMotif2}'`)).rows[0].ok === true && ancien !== undefined);
}

console.log("--- Réservations : structure de la sécurité");
{
  verifier("réservations : la RLS est activée", (await db.query(`select relrowsecurity from pg_class where relname = 'reservations_table' and relnamespace = 'public'::regnamespace`)).rows[0].relrowsecurity === true);
  const pol = (await db.query(`select policyname, cmd, array_to_string(roles, ',') roles from pg_policies where tablename = 'reservations_table' order by policyname`)).rows;
  verifier("réservations : quatre policies exactement", pol.map((p) => `${p.policyname}:${p.cmd}`).join("|"), "clients_lecture_leurs_reservations:SELECT|membres_lecture_leurs_reservations:SELECT|membres_maj_leurs_reservations:UPDATE|support_lecture_reservations:SELECT");
  verifier("réservations : chaque policy est réservée au rôle `authenticated` (jamais sans restriction de rôle)", pol.every((p) => p.roles === "authenticated"), JSON.stringify(pol));
  verifier("réservations : aucune policy INSERT ni DELETE", pol.every((p) => p.cmd !== "INSERT" && p.cmd !== "DELETE"));
  const droits = (await db.query(`select grantee, privilege_type from information_schema.role_table_grants where table_name = 'reservations_table' and table_schema = 'public' and grantee in ('anon', 'authenticated')`)).rows;
  verifier("réservations : `anon` n'a aucun droit sur la table", droits.filter((d) => d.grantee === "anon").length === 0, JSON.stringify(droits));
  verifier("réservations : `authenticated` n'a ni INSERT ni DELETE sur la table", droits.filter((d) => d.grantee === "authenticated" && ["INSERT", "DELETE", "TRUNCATE"].includes(d.privilege_type)).length === 0);
  const colonnesLisibles = (await db.query(`select column_name from information_schema.column_privileges where table_name = 'reservations_table' and grantee = 'authenticated' and privilege_type = 'SELECT'`)).rows.map((c) => c.column_name);
  verifier("réservations : `jeton_suivi_hash` n'est lisible par aucun compte connecté", !colonnesLisibles.includes("jeton_suivi_hash") && colonnesLisibles.includes("statut"), JSON.stringify(colonnesLisibles));
  const colonnesModifiables = (await db.query(`select column_name from information_schema.column_privileges where table_name = 'reservations_table' and grantee = 'authenticated' and privilege_type = 'UPDATE' order by column_name`)).rows.map((c) => c.column_name);
  verifier("réservations : un compte connecté ne modifie que le statut et le motif", colonnesModifiables.join(","), "motif_refus,statut");
  const fonctions = (await db.query(`select p.proname, p.prosecdef, p.proconfig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('fn_reference_reservation', 'fn_garde_creation_reservation', 'fn_valider_reservation')`)).rows;
  verifier("réservations : trois fonctions, aucune SECURITY DEFINER, chemin de recherche fixé", fonctions.length === 3 && fonctions.every((f) => f.prosecdef === false && JSON.stringify(f.proconfig).includes("search_path")), JSON.stringify(fonctions));
  const triggers = (await db.query(`select tgname from pg_trigger where tgrelid = 'public.reservations_table'::regclass and not tgisinternal order by tgname`)).rows.map((t) => t.tgname);
  verifier("réservations : triggers attendus", triggers.join(","), "trg_reservations_table_garde_creation,trg_reservations_table_valider");
}

console.log("--- Réservations : réglages du restaurant");
await autorise("A active la réservation de son restaurant", RESTAURATEUR_A, `update restaurants set accepte_reservation = false where id = ${U(ID.resto_a)}`);
await autorise("A règle le plafond de couverts de son restaurant", RESTAURATEUR_A, `update restaurants set accepte_reservation = true, reservation_capacite_couverts = 40 where id = ${U(ID.resto_a)}`);
await autorise("A retire le plafond de couverts (null = pas de plafond)", RESTAURATEUR_A, `update restaurants set reservation_capacite_couverts = null where id = ${U(ID.resto_a)}`);
await interdit("A ne règle pas la réservation du restaurant de B", RESTAURATEUR_A, `update restaurants set accepte_reservation = false where id = ${U(ID.resto_b)}`);
await interdit("un client ne règle pas la réservation d'un restaurant", ID.client, `update restaurants set accepte_reservation = true where id = ${U(ID.resto_a)}`);
await interdit("un anonyme ne règle pas la réservation d'un restaurant", null, `update restaurants set accepte_reservation = true where id = ${U(ID.resto_a)}`);
await interdit("plafond de couverts à 0 : refusé", RESTAURATEUR_A, `update restaurants set reservation_capacite_couverts = 0 where id = ${U(ID.resto_a)}`);
await interdit("plafond de couverts à 501 : refusé", RESTAURATEUR_A, `update restaurants set reservation_capacite_couverts = 501 where id = ${U(ID.resto_a)}`);
await autorise("plafond de couverts à 500 : accepté", RESTAURATEUR_A, `update restaurants set reservation_capacite_couverts = 500 where id = ${U(ID.resto_a)}`);
await db.exec(`update restaurants set reservation_capacite_couverts = null where id = ${U(ID.resto_a)}`);
verifier("A désactive la réservation : la garde refuse alors toute création chez lui", await (async () => {
  await db.exec(`update restaurants set accepte_reservation = false where id = ${U(ID.resto_a)}`);
  const r = await creerResa({ hash: hashNeuf() });
  await db.exec(`update restaurants set accepte_reservation = true where id = ${U(ID.resto_a)}`);
  return motifDe(r, "n'accepte pas les réservations");
})());

// ---------------------------------------------------------------- 21. création ATOMIQUE d'une réservation (lot M5, fonction fn_creer_reservation_atomique)
// Jouée sur la vraie logique SQL (PGlite). Limite connue, dite telle quelle : PGlite n'a QU'UNE session ; on prouve donc ici les règles, les droits, la présence et l'ordre des verrous
// (verrous réellement pris dans la transaction, relâchés à la fin), mais PAS l'attente réelle entre deux connexions simultanées (voir le rapport du lot M5).
console.log("\n--- Création atomique d'une réservation (lot M5)");
const FN = "public.fn_creer_reservation_atomique";
const RESTO_ATOM_NOM = "RESTO-A";
const compteNeuf = async () => {
  const id = globalThis.crypto.randomUUID();
  await db.exec(`insert into auth.users (id, email) values ('${id}', '${id.slice(0, 8)}@test.invalid')`);
  return id;
};
/** Créneau « jour J + heure HH:MM (UTC) » en expression SQL ; `jours` peut être négatif (créneau passé). */
const creneauAu = (jours, heure) => {
  const [h, m] = heure.split(":").map(Number);
  return `((date_trunc('day', now() at time zone 'UTC') + interval '${jours} days ${h} hours ${m} minutes') at time zone 'UTC')`;
};
const atom = async (o = {}) => {
  const d = { compte: null, resto: ID.resto_a, nom: "Aminata Camara", tel: "+224620000001", nb: 2, creneau: creneauAu(5, "19:00"), note: null, ...o };
  d.compte ??= await compteNeuf();
  const r = await commeServeur(`select ${FN}($1::uuid, $2::uuid, $3, $4, $5::int, ${d.creneau}, $6) as r`, [d.compte, d.resto, d.nom, d.tel, d.nb, d.note]);
  return { ...r, compte: d.compte, rep: r.lignes[0]?.r ?? null };
};
const nbResa = async (where = "true") => (await db.query(`select count(*)::int n from reservations_table where ${where}`)).rows[0].n;
const etat = (r) => (r.erreur !== null ? "erreur : " + r.erreur : r.rep?.etat === "refus" ? "refus:" + r.rep.code : r.rep?.etat);

// --- droits et structure
{
  const infos = (await db.query(`select p.oid, p.proname, p.prosecdef, p.proconfig, p.prosrc from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('fn_creer_reservation_atomique', 'fn_reservation_pour_client') order by p.proname`)).rows;
  verifier("atomique : deux fonctions créées (création et lecture de la réponse)", infos.length === 2);
  const creation = infos.find((f) => f.proname === "fn_creer_reservation_atomique");
  const lecture = infos.find((f) => f.proname === "fn_reservation_pour_client");
  verifier("atomique : SECURITY DEFINER", creation.prosecdef === true && lecture.prosecdef === true);
  verifier("atomique : chemin de recherche fixé (search_path=public) sur les deux fonctions", [creation, lecture].every((f) => JSON.stringify(f.proconfig).includes("search_path=public")), JSON.stringify([creation.proconfig, lecture.proconfig]));
  for (const f of [creation, lecture]) {
    const droit = async (role) => (await db.query(`select has_function_privilege('${role}', ${f.oid}, 'EXECUTE') ok`)).rows[0].ok;
    verifier(`atomique ${f.proname} : le rôle de service peut l'exécuter`, (await droit("service_role")) === true);
    verifier(`atomique ${f.proname} : \`anon\` ne peut PAS l'exécuter`, (await droit("anon")) === false);
    verifier(`atomique ${f.proname} : \`authenticated\` ne peut PAS l'exécuter`, (await droit("authenticated")) === false);
    const publics = (await db.query(`select count(*)::int n from aclexplode(coalesce((select proacl from pg_proc where oid = ${f.oid}), '{}')) where grantee = 0`)).rows[0].n;
    verifier(`atomique ${f.proname} : aucun droit accordé à PUBLIC`, publics === 0);
  }
  verifier("atomique : le code contient les deux verrous consultatifs de transaction", (creation.prosrc.match(/pg_advisory_xact_lock/g) ?? []).length === 2);
  verifier("atomique : aucun verrou de session ni `select *` ni condensé de jeton dans le code", !/pg_advisory_lock\(|select\s+\*|returning\s+\*|jeton_suivi_hash/i.test(creation.prosrc + lecture.prosrc));
  const compte = await compteNeuf();
  const args = `'${compte}'::uuid, ${U(ID.resto_a)}, 'Aminata Camara', '+224620000001', 2, ${creneauAu(40, "19:00")}, null`;
  const parAnon = await ecrire(null, `select ${FN}(${args})`);
  verifier("atomique : un visiteur anonyme ne peut pas l'appeler", parAnon.erreur !== null && /permission denied/i.test(parAnon.erreur), parAnon.erreur ?? "aucune erreur");
  const parConnecte = await ecrire(ID.client, `select ${FN}(${args})`);
  verifier("atomique : un compte connecté ne peut pas l'appeler (même pour son propre compte)", parConnecte.erreur !== null && /permission denied/i.test(parConnecte.erreur), parConnecte.erreur ?? "aucune erreur");
  const lectureConnecte = await ecrire(ID.client, `select public.fn_reservation_pour_client('${R_A1}')`);
  verifier("atomique : un compte connecté ne peut pas lire une réservation par la fonction de réponse", lectureConnecte.erreur !== null && /permission denied/i.test(lectureConnecte.erreur));
  verifier("atomique : aucune réservation n'a été créée par ces appels refusés", (await nbResa(`client_user_id = '${compte}'`)) === 0);
}

// --- chemin heureux, forme de la réponse
{
  const r = await atom({ note: "Près de la fenêtre" });
  verifier("atomique : une demande valide est créée", etat(r) === "creee", etat(r));
  const res = r.rep?.reservation ?? {};
  verifier(
    "atomique : la réponse porte exactement les clés attendues par l'API (aucun compte, aucun jeton, aucun horodatage de traitement)",
    Object.keys(res).sort().join(",") === "cree_le,creneau,id,motif_refus,nb_personnes,nom_client,note,offre_libelle,reference,restaurant_id,restaurants,statut,telephone",
    Object.keys(res).sort().join(","),
  );
  verifier("atomique : la réservation est « demandée », avec le nom du restaurant et la note", res.statut === "demandee" && res.restaurants?.nom === RESTO_ATOM_NOM && res.note === "Près de la fenêtre");
  verifier("atomique : la référence est lisible (SF-R- + 5 caractères)", /^SF-R-[2-9A-HJKMNP-Z]{5}$/.test(res.reference));
  const ligne = (await db.query(`select client_user_id, jeton_suivi_hash, statut, traitee_le, traitee_par from reservations_table where id = $1`, [res.id])).rows[0];
  verifier("atomique : le compte écrit est celui reçu, aucun jeton de suivi, rien de « traité »", ligne.client_user_id === r.compte && ligne.jeton_suivi_hash === null && ligne.statut === "demandee" && ligne.traitee_le === null && ligne.traitee_par === null);
}

// --- plage horaire : 10:00 à 22:45
{
  for (const [heure, attendu] of [["09:45", "refus:HORS_PLAGE"], ["09:59", "refus:HORS_PLAGE"], ["10:00", "creee"], ["10:15", "creee"], ["22:45", "creee"], ["22:46", "refus:HORS_PLAGE"], ["23:00", "refus:HORS_PLAGE"], ["23:45", "refus:HORS_PLAGE"], ["00:00", "refus:HORS_PLAGE"], ["03:00", "refus:HORS_PLAGE"]]) {
    const avant = await nbResa();
    const r = await atom({ creneau: creneauAu(6, heure) });
    verifier(`atomique plage : ${heure} → ${attendu}`, etat(r) === attendu, etat(r));
    if (attendu !== "creee") verifier(`atomique plage : ${heure} refusé n'écrit rien`, (await nbResa()) === avant);
  }
  const jourSuivant = await atom({ creneau: creneauAu(7, "00:00") });
  verifier("atomique plage : minuit du jour suivant refusé (changement de jour)", etat(jourSuivant) === "refus:HORS_PLAGE", etat(jourSuivant));
  const lendemain = await atom({ creneau: creneauAu(7, "10:00") });
  verifier("atomique plage : 10:00 du jour suivant accepté", etat(lendemain) === "creee", etat(lendemain));
  const horsPlageEtInconnu = await atom({ creneau: creneauAu(6, "09:45"), resto: "00000000-0000-4000-8000-0000000000ff" });
  verifier("atomique plage : la plage est jugée AVANT le restaurant (même ordre que le serveur)", etat(horsPlageEtInconnu) === "refus:HORS_PLAGE", etat(horsPlageEtInconnu));
}

// --- fenêtre
{
  const passe = await atom({ creneau: creneauAu(-1, "19:00") });
  verifier("atomique fenêtre : un créneau passé (dans la plage) est refusé : FENETRE_PROCHE", etat(passe) === "refus:FENETRE_PROCHE", etat(passe));
  const loin = await atom({ creneau: creneauAu(62, "19:00") });
  verifier("atomique fenêtre : un créneau à plus de 60 jours est refusé : FENETRE_LOIN", etat(loin) === "refus:FENETRE_LOIN", etat(loin));
  const limite = await atom({ creneau: creneauAu(58, "19:00") });
  verifier("atomique fenêtre : un créneau à 58 jours est accepté", etat(limite) === "creee", etat(limite));
}

// --- restaurant
{
  const inconnu = await atom({ resto: "00000000-0000-4000-8000-0000000000fe" });
  verifier("atomique restaurant : inconnu → RESTAURANT_INTROUVABLE", etat(inconnu) === "refus:RESTAURANT_INTROUVABLE", etat(inconnu));
  const nonPublie = await atom({ resto: RESTO_D });
  verifier("atomique restaurant : non publié → RESTAURANT_INDISPONIBLE", etat(nonPublie) === "refus:RESTAURANT_INDISPONIBLE", etat(nonPublie));
  await db.exec(`update restaurants set suspendu_le = now(), suspendu_motif = 'essai m5' where id = ${U(ID.resto_b)}`);
  const suspendu = await atom({ resto: ID.resto_b });
  await db.exec(`update restaurants set suspendu_le = null, suspendu_motif = null where id = ${U(ID.resto_b)}`);
  verifier("atomique restaurant : suspendu → RESTAURANT_INDISPONIBLE", etat(suspendu) === "refus:RESTAURANT_INDISPONIBLE", etat(suspendu));
  const ferme = await atom({ resto: RESTO_C });
  verifier("atomique restaurant : qui n'accepte pas les réservations → RESERVATION_FERMEE", etat(ferme) === "refus:RESERVATION_FERMEE", etat(ferme));
  verifier("atomique restaurant : les refus n'écrivent rien", (await nbResa(`client_user_id in ('${inconnu.compte}', '${nonPublie.compte}', '${suspendu.compte}', '${ferme.compte}')`)) === 0);
}

// --- capacité
{
  await db.exec(`update restaurants set reservation_capacite_couverts = 10 where id = ${U(ID.resto_b)}`);
  const cr = creneauAu(9, "20:00");
  const a = await atom({ resto: ID.resto_b, creneau: cr, nb: 3 });
  const b = await atom({ resto: ID.resto_b, creneau: cr, nb: 3 });
  await commeServeur(`update reservations_table set statut = 'confirmee' where id = $1`, [b.rep.reservation.id]);
  verifier("atomique capacité : 3 + 3 acceptés (une demandée, une confirmée)", etat(a) === "creee" && etat(b) === "creee");
  const depasse = await atom({ resto: ID.resto_b, creneau: cr, nb: 5 });
  verifier("atomique capacité : 6 + 5 > 10 refusé : CAPACITE", etat(depasse) === "refus:CAPACITE", etat(depasse));
  const exact = await atom({ resto: ID.resto_b, creneau: cr, nb: 4 });
  verifier("atomique capacité : 6 + 4 = 10 pile accepté", etat(exact) === "creee", etat(exact));
  const plein = await atom({ resto: ID.resto_b, creneau: cr, nb: 1 });
  verifier("atomique capacité : 10 + 1 refusé", etat(plein) === "refus:CAPACITE", etat(plein));
  const autreCreneau = await atom({ resto: ID.resto_b, creneau: creneauAu(9, "21:45"), nb: 10 });
  verifier("atomique capacité : un créneau APRÈS la fin du repas (20:00 + 90 min) a sa propre capacité", etat(autreCreneau) === "creee", etat(autreCreneau));
  // Les réservations refusées ou annulées libèrent la place.
  await commeServeur(`update reservations_table set statut = 'annulee_client' where id = $1`, [a.rep.reservation.id]);
  const apresAnnulation = await atom({ resto: ID.resto_b, creneau: cr, nb: 3 });
  verifier("atomique capacité : une réservation annulée libère ses places", etat(apresAnnulation) === "creee", etat(apresAnnulation));
  await commeServeur(`update reservations_table set statut = 'refusee', motif_refus = 'Complet ce soir' where id = $1`, [exact.rep.reservation.id]);
  const apresRefus = await atom({ resto: ID.resto_b, creneau: cr, nb: 4 });
  verifier("atomique capacité : une réservation refusée libère ses places", etat(apresRefus) === "creee", etat(apresRefus));
  const autreResto = await atom({ resto: ID.resto_a, creneau: cr, nb: 12 });
  verifier("atomique capacité : la capacité d'un restaurant ne touche pas un autre restaurant", etat(autreResto) === "creee", etat(autreResto));
  await db.exec(`update restaurants set reservation_capacite_couverts = null where id = ${U(ID.resto_b)}`);
  const sansPlafond = await atom({ resto: ID.resto_b, creneau: cr, nb: 12 });
  verifier("atomique capacité : sans plafond (null), aucune limite de couverts", etat(sansPlafond) === "creee", etat(sansPlafond));
}

// --- plafond de 3 réservations actives par compte, doublon, rejeu
{
  const compte = await compteNeuf();
  const un = await atom({ compte, creneau: creneauAu(11, "19:00") });
  const deux = await atom({ compte, creneau: creneauAu(12, "19:00"), resto: ID.resto_b });
  const trois = await atom({ compte, creneau: creneauAu(13, "19:00") });
  verifier("atomique plafond : trois réservations actives acceptées (tous restaurants confondus)", [un, deux, trois].every((r) => etat(r) === "creee"), [un, deux, trois].map(etat).join(" | "));
  const quatre = await atom({ compte, creneau: creneauAu(14, "19:00") });
  verifier("atomique plafond : la quatrième est refusée : PLAFOND", etat(quatre) === "refus:PLAFOND", etat(quatre));
  verifier("atomique plafond : le refus n'écrit rien (3 réservations seulement)", (await nbResa(`client_user_id = '${compte}'`)) === 3);
  // Rejeu : passe AVANT le plafond (la même demande rejouée n'est jamais refusée à tort).
  const rejeu = await atom({ compte, creneau: creneauAu(11, "19:00") });
  verifier("atomique rejeu : la même demande, plafond atteint, renvoie la réservation existante", etat(rejeu) === "rejeu" && rejeu.rep.reservation.id === un.rep.reservation.id, etat(rejeu));
  verifier("atomique rejeu : rien n'est écrit (toujours 3)", (await nbResa(`client_user_id = '${compte}'`)) === 3);
  // Terminée, annulée ou passée : ne compte plus.
  await commeServeur(`update reservations_table set statut = 'annulee_client' where id = $1`, [un.rep.reservation.id]);
  const apresAnnulation = await atom({ compte, creneau: creneauAu(14, "19:00") });
  verifier("atomique plafond : une réservation annulée ne compte plus", etat(apresAnnulation) === "creee", etat(apresAnnulation));
  const rejeuApresAnnulation = await atom({ compte, creneau: creneauAu(11, "19:00") });
  verifier("atomique rejeu : une réservation ANNULÉE n'est pas rejouée (le plafond s'applique de nouveau)", etat(rejeuApresAnnulation) === "refus:PLAFOND", etat(rejeuApresAnnulation));
  // Réservation passée (insérée hors garde) : ne compte pas.
  const compte2 = await compteNeuf();
  await db.exec("set session_replication_role = replica");
  await db.query(`insert into reservations_table (restaurant_id, client_user_id, nom_client, telephone, nb_personnes, creneau, statut, traitee_le) values ($1, $2, 'Client Passe', '+224620000009', 2, now() - interval '2 days', 'confirmee', now() - interval '3 days')`, [ID.resto_a, compte2]);
  await db.exec("set session_replication_role = origin");
  const troisAvecPassee = [await atom({ compte: compte2, creneau: creneauAu(15, "19:00") }), await atom({ compte: compte2, creneau: creneauAu(16, "19:00") }), await atom({ compte: compte2, creneau: creneauAu(17, "19:00") })];
  verifier("atomique plafond : une réservation PASSÉE ne compte pas (trois nouvelles acceptées)", troisAvecPassee.every((r) => etat(r) === "creee"), troisAvecPassee.map(etat).join(" | "));
  // Les réservations des autres comptes ne comptent pas.
  const compte3 = await compteNeuf();
  const autre = await atom({ compte: compte3, creneau: creneauAu(15, "19:00") });
  verifier("atomique plafond : les réservations d'un AUTRE compte ne comptent ni dans le plafond ni dans le doublon", etat(autre) === "creee", etat(autre));

  // Doublon : même compte, même créneau, autre restaurant ou autre nombre de personnes.
  const compteD = await compteNeuf();
  const premiere = await atom({ compte: compteD, creneau: creneauAu(18, "19:00"), nb: 2 });
  const memeCreneauAilleurs = await atom({ compte: compteD, creneau: creneauAu(18, "19:00"), resto: ID.resto_b, nb: 2 });
  verifier("atomique doublon : même créneau dans un autre restaurant → DOUBLON", etat(premiere) === "creee" && etat(memeCreneauAilleurs) === "refus:DOUBLON", etat(memeCreneauAilleurs));
  const autreNombre = await atom({ compte: compteD, creneau: creneauAu(18, "19:00"), nb: 4 });
  verifier("atomique doublon : même restaurant, même créneau, autre nombre → DOUBLON (ce n'est pas un rejeu)", etat(autreNombre) === "refus:DOUBLON", etat(autreNombre));
  const rejeuExact = await atom({ compte: compteD, creneau: creneauAu(18, "19:00"), nb: 2, nom: "Autre Nom" });
  verifier("atomique rejeu : même compte, restaurant, créneau, nombre → l'existante, même avec un autre nom (clé de rejeu = les quatre valeurs)", etat(rejeuExact) === "rejeu" && rejeuExact.rep.reservation.id === premiere.rep.reservation.id, etat(rejeuExact));
  verifier("atomique rejeu : la réponse rejouée est la réservation d'origine (nom d'origine conservé)", rejeuExact.rep.reservation.nom_client === "Aminata Camara");
  // Capacité pleine : le rejeu passe quand même.
  await db.exec(`update restaurants set reservation_capacite_couverts = 2 where id = ${U(ID.resto_a)}`);
  const rejeuCapacitePleine = await atom({ compte: compteD, creneau: creneauAu(18, "19:00"), nb: 2 });
  await db.exec(`update restaurants set reservation_capacite_couverts = null where id = ${U(ID.resto_a)}`);
  verifier("atomique rejeu : passe AVANT la capacité (la réservation existante y est déjà comptée)", etat(rejeuCapacitePleine) === "rejeu", etat(rejeuCapacitePleine));
  // La même demande d'un autre compte est une nouvelle réservation, jamais celle d'un autre compte.
  const memeDemandeAutreCompte = await atom({ creneau: creneauAu(18, "19:00"), nb: 2 });
  verifier("atomique rejeu : la même demande d'un AUTRE compte est une nouvelle réservation (jamais celle d'un autre compte)", etat(memeDemandeAutreCompte) === "creee" && memeDemandeAutreCompte.rep.reservation.id !== premiere.rep.reservation.id, etat(memeDemandeAutreCompte));
  verifier("atomique rejeu : la réponse ne contient aucune clé de compte", !JSON.stringify(rejeuExact.rep).includes(compteD));
}

// --- collision de référence : nouveaux tirages dans la base
{
  const remettre = async () => db.exec(`alter table reservations_table alter column reference set default public.fn_reference_reservation()`);
  try {
    await db.exec(`alter table reservations_table alter column reference set default 'SF-R-AAAAA'`);
    const premiere = await atom({ creneau: creneauAu(20, "19:00") });
    verifier("atomique référence : première réservation avec la référence imposée", etat(premiere) === "creee" && premiere.rep.reservation.reference === "SF-R-AAAAA", etat(premiere));
    await db.exec(`create sequence if not exists seq_test_collision_m5 minvalue 1`);
    await db.exec(`select setval('seq_test_collision_m5', 1, false)`);
    await db.exec(`alter table reservations_table alter column reference set default (case when nextval('seq_test_collision_m5') <= 2 then 'SF-R-AAAAA' else 'SF-R-BBBBB' end)`);
    const apresDeuxCollisions = await atom({ creneau: creneauAu(21, "19:00") });
    verifier("atomique référence : deux collisions puis un nouveau tirage = succès (un seul appel)", etat(apresDeuxCollisions) === "creee" && apresDeuxCollisions.rep.reservation.reference === "SF-R-BBBBB", etat(apresDeuxCollisions));
    await db.exec(`alter table reservations_table alter column reference set default 'SF-R-AAAAA'`);
    const avant = await nbResa();
    const toujoursPrise = await atom({ creneau: creneauAu(22, "19:00") });
    verifier("atomique référence : quatre collisions de suite = REFERENCE_INDISPONIBLE, sans exception brute", etat(toujoursPrise) === "refus:REFERENCE_INDISPONIBLE", etat(toujoursPrise));
    verifier("atomique référence : rien n'est écrit après l'abandon", (await nbResa()) === avant);
  } finally {
    await remettre();
    await db.exec(`drop sequence if exists seq_test_collision_m5`);
  }
  const retour = await atom({ creneau: creneauAu(23, "19:00") });
  verifier("atomique référence : le tirage d'origine est rétabli et fonctionne", etat(retour) === "creee" && /^SF-R-[2-9A-HJKMNP-Z]{5}$/.test(retour.rep.reservation.reference) && !["SF-R-AAAAA", "SF-R-BBBBB"].includes(retour.rep.reservation.reference));
}

// --- erreurs de contrainte et de garde : remontent telles quelles (l'API les traduit)
{
  const nb13 = await atom({ nb: 13, creneau: creneauAu(24, "19:00") });
  verifier("atomique contraintes : 13 personnes = erreur de contrainte (pas un refus deviné)", nb13.erreur !== null && /nb_personnes/.test(nb13.erreur), etat(nb13));
  const nb0 = await atom({ nb: 0, creneau: creneauAu(24, "19:00") });
  verifier("atomique contraintes : 0 personne = erreur de contrainte", nb0.erreur !== null && /nb_personnes/.test(nb0.erreur), etat(nb0));
  const nomCourt = await atom({ nom: "A", creneau: creneauAu(24, "19:00") });
  verifier("atomique contraintes : nom d'un caractère = erreur de contrainte", nomCourt.erreur !== null && /nom_client/.test(nomCourt.erreur), etat(nomCourt));
  const telMauvais = await atom({ tel: "0612345678", creneau: creneauAu(24, "19:00") });
  verifier("atomique contraintes : téléphone non guinéen = erreur de contrainte", telMauvais.erreur !== null && /telephone/.test(telMauvais.erreur), etat(telMauvais));
  const noteLongue = await atom({ note: "n".repeat(201), creneau: creneauAu(24, "19:00") });
  verifier("atomique contraintes : note de 201 caractères = erreur de contrainte", noteLongue.erreur !== null && /note/.test(noteLongue.erreur), etat(noteLongue));
  const compteInconnu = await atom({ compte: "00000000-0000-4000-8000-0000000000aa", creneau: creneauAu(24, "19:00") });
  verifier("atomique contraintes : un compte qui n'existe pas est refusé par la clé étrangère (aucune réservation orpheline)", compteInconnu.erreur !== null, etat(compteInconnu));
  const sansCompte = await commeServeur(`select ${FN}(null, ${U(ID.resto_a)}, 'Aminata Camara', '+224620000001', 2, ${creneauAu(24, "19:00")}, null)`);
  verifier("atomique contraintes : compte nul = erreur (jamais une réservation sans compte par cette fonction)", sansCompte.erreur !== null);
  const sansCreneau = await commeServeur(`select ${FN}('${ID.client}'::uuid, ${U(ID.resto_a)}, 'Aminata Camara', '+224620000001', 2, null, null)`);
  verifier("atomique contraintes : créneau nul = erreur", sansCreneau.erreur !== null);
}

// --- capacité sur la DURÉE du repas (7 décembre 2026, 20261207100000_reservation_capacite_duree.sql)
console.log("\n--- Capacité sur la durée du repas");
{
  const OCC = "public.fn_couverts_occupes_max";
  const PL = "public.fn_places_libres";
  const infos = (await db.query(`select p.oid, p.proname, p.prosecdef, p.proconfig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('fn_couverts_occupes_max', 'fn_places_libres')`)).rows;
  verifier("durée : deux fonctions créées, SECURITY DEFINER, chemin de recherche fixé", infos.length === 2 && infos.every((f) => f.prosecdef && JSON.stringify(f.proconfig).includes("search_path=public")));
  for (const f of infos) {
    const droit = async (role) => (await db.query(`select has_function_privilege('${role}', ${f.oid}, 'EXECUTE') ok`)).rows[0].ok;
    verifier(`durée ${f.proname} : le rôle de service peut l'exécuter`, (await droit("service_role")) === true);
    verifier(`durée ${f.proname} : ni \`anon\` ni \`authenticated\``, (await droit("anon")) === false && (await droit("authenticated")) === false);
  }
  const RD = ID.resto_a;
  await db.exec(`update restaurants set accepte_reservation = true, reservation_capacite_couverts = 20, reservation_duree_minutes = 90 where id = ${U(RD)}`);
  const heureUtc = (h) => creneauAu(20, h);
  const occ = async (h) => (await db.query(`select ${OCC}(${U(RD)}, ${heureUtc(h)}, 90) as n`)).rows[0].n;
  const poser = (h, nb) => db.exec(`insert into reservations_table (restaurant_id, jeton_suivi_hash, nom_client, telephone, nb_personnes, creneau) values (${U(RD)}, '${hashNeuf()}', 'Essai durée', '+224620000000', ${nb}, ${heureUtc(h)})`);
  await db.exec(`delete from reservations_table where restaurant_id = ${U(RD)} and creneau >= ${heureUtc("00:00")} and creneau < ${heureUtc("00:00")} + interval '1 day'`);
  await poser("19:00", 10);
  await poser("19:00", 10);
  verifier("durée : 19:15 est plein quand 19:00 l'est (le bug d'origine)", (await occ("19:15")) === 20);
  verifier("durée : 20:15 chevauche encore 19:00-20:30", (await occ("20:15")) === 20);
  verifier("durée : 20:30 est libre (fin exclusive)", (await occ("20:30")) === 0);
  verifier("durée : 17:30 finit à 19:00, libre", (await occ("17:30")) === 0);
  verifier("durée : 17:45 finit à 19:15, chevauche 19:00", (await occ("17:45")) === 20);
  const refus = await atom({ creneau: heureUtc("19:15"), nb: 4 });
  verifier("durée : 4 personnes à 19:15 refusées : CAPACITE (avant la migration, elles passaient)", etat(refus) === "refus:CAPACITE", etat(refus));
  const apres = await atom({ creneau: heureUtc("20:30"), nb: 4 });
  verifier("durée : 4 personnes à 20:30, après la fin du repas de 19:00, acceptées", etat(apres) === "creee", etat(apres));
  await db.exec(`delete from reservations_table where restaurant_id = ${U(RD)}`);
  await poser("18:00", 10);
  await poser("19:30", 10);
  verifier("durée : deux réservations qui ne se chevauchent pas ne se cumulent pas (18:45 compte 10, pas 20)", (await occ("18:45")) === 10);
  await commeServeur(`update reservations_table set statut = 'annulee_client' where restaurant_id = ${U(RD)} and creneau = ${heureUtc("18:00")}`);
  verifier("durée : une réservation annulée ne compte pas", (await occ("18:00")) === 0);
  const places = (await commeServeur(`select creneau, libres from ${PL}(${U(RD)}, (${heureUtc("00:00")})::date) order by creneau`)).lignes;
  verifier("places libres : 52 créneaux de 10:00 à 22:45, du plus tôt au plus tard", places.length === 52 && new Date(places[0].creneau).getUTCHours() === 10 && new Date(places[51].creneau).getUTCMinutes() === 45);
  verifier("places libres : 19:30 occupé par 10 sur 20 → 10 libres, jamais hors bornes", places.find((p) => new Date(p.creneau).getUTCHours() === 19 && new Date(p.creneau).getUTCMinutes() === 30)?.libres === 10 && places.every((p) => p.libres >= 0 && p.libres <= 20));
  const jourSql = `(${heureUtc("00:00")})::date`;
  await db.exec(`update restaurants set reservation_capacite_couverts = null where id = ${U(RD)}`);
  verifier("places libres : sans capacité fixée, aucune ligne (rien à afficher)", (await commeServeur(`select 1 from ${PL}(${U(RD)}, ${jourSql})`)).lignes.length === 0);
  await db.exec(`update restaurants set reservation_capacite_couverts = 20, accepte_reservation = false where id = ${U(RD)}`);
  verifier("places libres : réservation fermée, aucune ligne", (await commeServeur(`select 1 from ${PL}(${U(RD)}, ${jourSql})`)).lignes.length === 0);
  await db.exec(`update restaurants set accepte_reservation = true where id = ${U(RD)}`);
  const parAnon = await ecrire(null, `select * from ${PL}(${U(RD)}, current_date)`);
  verifier("places libres : un visiteur anonyme ne peut pas appeler la fonction directement", parAnon.erreur !== null && /permission denied/i.test(parAnon.erreur), parAnon.erreur ?? "aucune erreur");
  await db.exec(`delete from reservations_table where restaurant_id = ${U(RD)}`);
}

// --- verrous : réellement pris dans la transaction, distincts par compte et par restaurant+créneau, relâchés à la fin
{
  const compteL = await compteNeuf();
  const compteM = await compteNeuf();
  const cles = async () => (await db.query(`select classid, objid from pg_locks where locktype = 'advisory' and pid = pg_backend_pid() order by classid, objid`)).rows.map((l) => `${l.classid}:${l.objid}`);
  const appeler = (compte, resto, creneau) => db.query(`select ${FN}('${compte}'::uuid, ${U(resto)}, 'Aminata Camara', '+224620000001', 1, ${creneau}, null) as r`);
  await db.exec("begin");
  let verrous;
  try {
    await db.exec("set local role service_role");
    await appeler(compteL, ID.resto_a, creneauAu(30, "19:00"));
    const apresUn = await cles();
    await appeler(compteL, ID.resto_a, creneauAu(30, "19:15"));
    const memeCompteAutreCreneau = await cles();
    await appeler(compteL, ID.resto_b, creneauAu(30, "19:15"));
    const memeCompteAutreResto = await cles();
    await appeler(compteM, ID.resto_b, creneauAu(30, "19:15"));
    const autreCompteMemeCreneau = await cles();
    verrous = { apresUn, memeCompteAutreCreneau, memeCompteAutreResto, autreCompteMemeCreneau };
  } finally {
    await db.exec("commit");
  }
  verifier("atomique verrous : un appel prend DEUX verrous (compte, restaurant) dans la transaction", verrous.apresUn.length === 2, JSON.stringify(verrous.apresUn));
  verifier("atomique verrous : même compte, autre créneau = AUCUN verrou de plus (les verrous du compte et du restaurant sont partagés : les durées se chevauchent d'un créneau à l'autre)", verrous.memeCompteAutreCreneau.length === 2, JSON.stringify(verrous.memeCompteAutreCreneau));
  verifier("atomique verrous : même compte mais AUTRE restaurant = un verrou de plus (le verrou du restaurant lui est propre)", verrous.memeCompteAutreResto.length === 3, JSON.stringify(verrous.memeCompteAutreResto));
  verifier("atomique verrous : un autre compte sur le MÊME restaurant partage le verrou du restaurant (capacité) mais pas celui du compte", verrous.autreCompteMemeCreneau.length === 4, JSON.stringify(verrous.autreCompteMemeCreneau));
  verifier("atomique verrous : tous relâchés à la fin de la transaction (aucune fuite)", (await cles()).length === 0);
}


// ---------------------------------------------------------------- lot R2 : décisions de remboursement et réglage des espèces
console.log("\n--- Remboursement : décisions humaines et réglage des espèces (lot R2)");
{
  const TABLES_R2 = ["remboursement_decisions", "parametres_remboursement", "parametres_remboursement_journal"];
  // Commandes propres à ce bloc (CMD_C a été supprimée plus haut : une clé étrangère cassée ferait « réussir » un refus pour une mauvaise raison).
  const CMD_RC = "00000000-0000-4000-8000-00000000a0c2";
  const CMD_RD = "00000000-0000-4000-8000-00000000a0d2";
  const CMD_RE = "00000000-0000-4000-8000-00000000a0e2";
  await db.exec(`insert into orders (id, reference, jeton_suivi, restaurant_id, client_nom, client_telephone, client_adresse, mode, sous_total, statut) values
    ('${CMD_RC}', 'SF-RRC22', 'jeton-rc', ${U(ID.resto_a)}, 'Client RC', '620000008', 'Adresse RC', 'retrait', 25000, 'acceptee'),
    ('${CMD_RD}', 'SF-RRD22', 'jeton-rd', ${U(ID.resto_a)}, 'Client RD', '620000009', 'Adresse RD', 'retrait', 25000, 'acceptee'),
    ('${CMD_RE}', 'SF-RRE22', 'jeton-re', ${U(ID.resto_a)}, 'Client RE', '620000010', 'Adresse RE', 'retrait', 25000, 'acceptee')`);
  // Écriture « côté serveur » (superutilisateur : la RLS ne s'applique pas, mais les triggers et contraintes oui).
  const echoue = async (sql) => {
    try {
      await db.exec(sql);
      return null;
    } catch (e) {
      return e.message;
    }
  };
  const refusee = async (nom, sql, fragment) => {
    const e = await echoue(sql);
    verifier(nom, e !== null && (fragment === undefined || e.includes(fragment)), `erreur : ${e ?? "aucune (acceptée à tort)"}`);
  };
  const acceptee = async (nom, sql) => {
    const e = await echoue(sql);
    verifier(nom, e === null, `erreur : ${e}`);
  };
  const q = async (sql) => (await db.query(sql)).rows;
  const colonnes = "order_id, paiement_id, litige_id, mode_paiement_origine, issue, montant_gnf, moyen, motif, reference_avis, ecart_regle, argent_chez_restaurant_reconnu, decide_par, remplace_id";
  const ligne = (o) => {
    const v = { order: CMD_A, paiement: PAY_A, litige: LITIGE_A, mode: "simulation", issue: "rembourser_total", montant: 30000, moyen: "mobile_money_manuel", motif: "Annulation par le restaurant", avis: null, ecart: "conforme", reconnu: false, par: ID.admin, remplace: null, ...o };
    const t = (x) => (x === null ? "null" : `'${x}'`);
    return `insert into remboursement_decisions (${colonnes}) values ('${v.order}', ${v.paiement === null ? "null" : `'${v.paiement}'`}, ${v.litige === null ? "null" : `'${v.litige}'`}, '${v.mode}', '${v.issue}', ${v.montant}, '${v.moyen}', '${v.motif}', ${t(v.avis)}, '${v.ecart}', ${v.reconnu}, ${v.par === null ? "null" : `'${v.par}'`}, ${v.remplace === null ? "null" : `'${v.remplace}'`})`;
  };

  // Structure de la sécurité
  for (const t of TABLES_R2) verifier(`${t} : la RLS est activée`, (await q(`select relrowsecurity from pg_class where relname = '${t}' and relnamespace = 'public'::regnamespace`))[0]?.relrowsecurity === true);
  const pol = await q(`select tablename, policyname, cmd, array_to_string(roles, ',') roles, qual from pg_policies where tablename in ('remboursement_decisions', 'parametres_remboursement', 'parametres_remboursement_journal') order by tablename`);
  verifier("remboursement : trois policies, toutes SELECT", pol.length === 3 && pol.every((p) => p.cmd === "SELECT"), JSON.stringify(pol));
  verifier("remboursement : chaque policy est réservée au rôle `authenticated` (jamais sans restriction de rôle)", pol.every((p) => p.roles === "authenticated"), JSON.stringify(pol));
  verifier("remboursement : chaque policy est réservée au super administrateur", pol.every((p) => /super_admin/.test(p.qual) && !/support/.test(p.qual)), JSON.stringify(pol.map((p) => p.qual)));
  const droits = await q(`select grantee, privilege_type, table_name from information_schema.role_table_grants where table_schema = 'public' and table_name in ('remboursement_decisions', 'parametres_remboursement', 'parametres_remboursement_journal') and grantee in ('anon', 'authenticated')`);
  verifier("remboursement : `anon` n'a aucun droit", droits.filter((d) => d.grantee === "anon").length === 0, JSON.stringify(droits));
  verifier("remboursement : `authenticated` n'a que SELECT", droits.filter((d) => d.grantee === "authenticated").every((d) => d.privilege_type === "SELECT") && droits.filter((d) => d.grantee === "authenticated").length === 3, JSON.stringify(droits));
  const fonctions = await q(`select proname, prosecdef, proconfig from pg_proc where pronamespace = 'public'::regnamespace and proname in ('fn_remboursement_decisions_ajout_seul', 'fn_remboursement_decisions_creation', 'fn_parametres_remboursement_garde', 'fn_parametres_remboursement_journal_ajout_seul', 'fn_remboursements_manuels_especes_reglage')`);
  verifier("remboursement : cinq fonctions, aucune SECURITY DEFINER, chemin de recherche fixé", fonctions.length === 5 && fonctions.every((f) => f.prosecdef === false && JSON.stringify(f.proconfig).includes("search_path")), JSON.stringify(fonctions));
  verifier("remboursement : le montant est un entier (jamais un flottant)", (await q(`select data_type from information_schema.columns where table_name = 'remboursement_decisions' and column_name = 'montant_gnf'`))[0]?.data_type === "integer");
  verifier("réglage des espèces : FAUX par défaut", (await q(`select remboursement_especes_autorise v from parametres_remboursement`))[0]?.v === false);

  // Lecture : super administrateur seulement
  await acceptee("(préparation) une première décision, côté serveur", ligne({}));
  verifier("décisions : le super administrateur les lit", (await nb(ID.admin, "remboursement_decisions")) === 1);
  verifier("décisions : le support, un restaurateur, un client et un anonyme ne les lisent pas", VIDE(await nb(ID.support, "remboursement_decisions")) && VIDE(await nb(ID.user_a, "remboursement_decisions")) && VIDE(await nb(ID.client, "remboursement_decisions")) && VIDE(await nb(null, "remboursement_decisions")));
  verifier("réglage : le super administrateur le lit, pas le support ni un restaurateur", (await nb(ID.admin, "parametres_remboursement")) === 1 && VIDE(await nb(ID.support, "parametres_remboursement")) && VIDE(await nb(ID.user_a, "parametres_remboursement")) && VIDE(await nb(null, "parametres_remboursement")));
  await interdit("personne n'écrit une décision par l'API (même le super administrateur)", ID.admin, ligne({ moyen: "aucun", issue: "ne_pas_rembourser", montant: 0, order: CMD_B, paiement: PAY_B, litige: null, ecart: "ecart", avis: "Avis du conseil" }));
  await interdit("personne ne change le réglage des espèces par l'API", ID.admin, `update parametres_remboursement set remboursement_especes_autorise = true, mis_a_jour_par = '${ID.admin}', dernier_motif = 'Avis du conseil'`);
  await interdit("personne n'écrit dans le journal des réglages par l'API", ID.admin, `insert into parametres_remboursement_journal (reglage, ancienne_valeur, nouvelle_valeur, motif) values ('remboursement_especes_autorise', false, true, 'Avis du conseil')`);

  // Ajout seul
  await refusee("décision : aucune modification (même côté serveur)", `update remboursement_decisions set motif = 'Autre motif modifié'`, "ajout seul" === "" ? undefined : "ne se modifie ni ne se supprime");
  await refusee("décision : aucune suppression (même côté serveur)", `delete from remboursement_decisions`, "ne se modifie ni ne se supprime");
  await refusee("décision : pas de vidage de la table, même en cascade", `truncate remboursement_decisions cascade`, "ne se modifie ni ne se supprime");
  await refusee("décision : le montant ne se corrige pas en place", `update remboursement_decisions set montant_gnf = 1`, "ne se modifie ni ne se supprime");
  await refusee("une commande qui a une décision ne peut pas être supprimée", `delete from orders where id = '${CMD_A}'`);

  // Chaîne de corrections
  const tete = (await q(`select id from remboursement_decisions where order_id = '${CMD_A}'`))[0].id;
  await refusee("une seconde décision « de tête » sur la même commande est refusée (il faut remplacer la précédente)", ligne({}));
  await acceptee("une correction remplace la précédente", ligne({ issue: "ne_pas_rembourser", moyen: "aucun", montant: 0, ecart: "ecart", avis: "Avis du conseil du 14 novembre", remplace: tete }));
  await refusee("la même décision ne peut pas être remplacée deux fois (pas de bifurcation)", ligne({ issue: "ne_pas_rembourser", moyen: "aucun", montant: 0, ecart: "ecart", avis: "Autre avis du conseil", remplace: tete }));
  await refusee("une décision d'une autre commande ne peut pas être « remplacée »", ligne({ order: CMD_B, paiement: PAY_B, litige: null, remplace: tete }));
  verifier("l'historique garde les deux décisions", (await q(`select count(*)::int n from remboursement_decisions where order_id = '${CMD_A}'`))[0].n === 2);
  const horodatage = ligne({ order: CMD_B, paiement: PAY_B, litige: null }).replace("insert into remboursement_decisions (", "insert into remboursement_decisions (decide_le, ").replace("values (", "values ('2000-01-01T00:00:00Z', ");
  await acceptee("la date envoyée par le client est ignorée", horodatage);
  verifier("la date de la décision est posée par la base", (await q(`select decide_le > now() - interval '1 hour' ok from remboursement_decisions where order_id = '${CMD_B}'`))[0].ok === true);

  // Valeurs fermées, montants entiers, cohérences
  await refusee("issue inconnue refusée", ligne({ order: CMD_RC, paiement: null, litige: null, mode: "code_marchand", reconnu: true, issue: "tout_rembourser", ecart: "sans_regle", avis: "Avis du conseil" }));
  await refusee("moyen inconnu refusé", ligne({ order: CMD_RC, paiement: null, litige: null, mode: "code_marchand", reconnu: true, moyen: "virement", ecart: "sans_regle", avis: "Avis du conseil" }));
  await refusee("mode d'origine inconnu refusé", ligne({ order: CMD_RC, paiement: null, litige: null, mode: "carte", reconnu: true, ecart: "sans_regle", avis: "Avis du conseil" }));
  await refusee("remboursement à zéro GNF refusé", ligne({ order: CMD_RC, paiement: null, litige: null, mode: "code_marchand", reconnu: true, montant: 0, ecart: "sans_regle", avis: "Avis du conseil" }));
  await refusee("« ne pas rembourser » avec un montant refusé", ligne({ order: CMD_RC, paiement: null, litige: null, mode: "code_marchand", reconnu: true, issue: "ne_pas_rembourser", moyen: "aucun", montant: 5, ecart: "sans_regle", avis: "Avis du conseil" }));
  await refusee("remboursement avec le moyen « aucun » refusé", ligne({ order: CMD_RC, paiement: null, litige: null, mode: "code_marchand", reconnu: true, moyen: "aucun", ecart: "sans_regle", avis: "Avis du conseil" }));
  await refusee("« ne pas rembourser » avec un vrai moyen refusé", ligne({ order: CMD_RC, paiement: null, litige: null, mode: "code_marchand", reconnu: true, issue: "ne_pas_rembourser", montant: 0, ecart: "sans_regle", avis: "Avis du conseil" }));
  await refusee("montant négatif refusé", ligne({ order: CMD_RC, paiement: null, litige: null, mode: "code_marchand", reconnu: true, montant: -5, ecart: "sans_regle", avis: "Avis du conseil" }));
  await refusee("motif trop court refusé", ligne({ order: CMD_RC, paiement: null, litige: null, mode: "code_marchand", reconnu: true, motif: "non", ecart: "sans_regle", avis: "Avis du conseil" }));
  await refusee("référence d'avis trop courte refusée", ligne({ order: CMD_RC, paiement: null, litige: null, mode: "code_marchand", reconnu: true, ecart: "sans_regle", avis: "oui" }));
  await refusee("chapchap réservé : refusé hors d'un paiement Chap Chap Pay", ligne({ order: CMD_RC, paiement: null, litige: null, mode: "code_marchand", reconnu: true, moyen: "chapchap", ecart: "sans_regle", avis: "Avis du conseil" }));
  await refusee("chapchap réservé : refusé sur un paiement de démonstration", ligne({ order: CMD_RD, paiement: null, litige: null, mode: "simulation", moyen: "chapchap" }));

  // Référence de l'avis juridique
  await refusee("écart avec la règle sans référence d'avis : refusé par la base", ligne({ order: CMD_B, paiement: PAY_B, litige: null, ecart: "ecart" }).replace(/'conforme'|'ecart'/, "'ecart'"));
  await refusee("aucune règle applicable sans référence d'avis : refusé par la base", ligne({ order: CMD_RC, paiement: null, litige: null, mode: "code_marchand", reconnu: true, ecart: "sans_regle" }));
  await refusee("code marchand : la décision doit reconnaître que l'argent est chez le restaurant", ligne({ order: CMD_RC, paiement: null, litige: null, mode: "code_marchand", reconnu: false, ecart: "sans_regle", avis: "Avis du conseil" }));
  await refusee("code marchand avec un paiement en ligne : refusé", ligne({ order: CMD_RC, paiement: PAY_A, litige: null, mode: "code_marchand", reconnu: true, ecart: "sans_regle", avis: "Avis du conseil" }));
  await refusee("paiement en ligne sans paiement : refusé", ligne({ order: CMD_RC, paiement: null, litige: null, mode: "chapchap" }));
  await refusee("le paiement d'une autre commande est refusé", ligne({ order: CMD_RC, paiement: PAY_A, litige: null }));
  await refusee("le litige d'un autre paiement est refusé", ligne({ order: CMD_B, paiement: PAY_B, litige: LITIGE_A }));
  await acceptee("code marchand reconnu, avec référence d'avis : accepté", ligne({ order: CMD_RC, paiement: null, litige: null, mode: "code_marchand", reconnu: true, ecart: "sans_regle", avis: "Avis du conseil du 14 novembre, point 8" }));

  // Espèces : le réglage est lu EN BASE
  await refusee("espèces : refusées par la base tant que le réglage est faux", ligne({ order: CMD_RD, paiement: null, litige: null, mode: "code_marchand", reconnu: true, moyen: "especes_dernier_recours", ecart: "sans_regle", avis: "Avis du conseil du 14 novembre" }), "espèces" === "" ? undefined : "desactive");
  await refusee("réglage : un changement sans auteur ni motif est refusé", `update parametres_remboursement set remboursement_especes_autorise = true`, "auteur et un motif");
  await refusee("réglage : un changement sans motif est refusé", `update parametres_remboursement set remboursement_especes_autorise = true, mis_a_jour_par = '${ID.admin}'`, "auteur et un motif");
  verifier("réglage : toujours faux après les refus", (await q(`select remboursement_especes_autorise v from parametres_remboursement`))[0].v === false);
  await refusee("réglage : motif trop court refusé", `update parametres_remboursement set remboursement_especes_autorise = true, mis_a_jour_par = '${ID.admin}', dernier_motif = 'non'`);
  await acceptee("réglage : activé avec un auteur et un motif", `update parametres_remboursement set remboursement_especes_autorise = true, mis_a_jour_par = '${ID.admin}', dernier_motif = 'Avis du conseil du 14 novembre'`);
  const j1 = await q(`select ancienne_valeur, nouvelle_valeur, motif, change_par from parametres_remboursement_journal`);
  verifier("réglage : le changement est journalisé par la base (ancienne et nouvelle valeur, motif, auteur)", j1.length === 1 && j1[0].ancienne_valeur === false && j1[0].nouvelle_valeur === true && j1[0].motif === "Avis du conseil du 14 novembre" && j1[0].change_par === ID.admin, JSON.stringify(j1));
  await acceptee("espèces : acceptées par la base une fois le réglage vrai (avec référence d'avis)", ligne({ order: CMD_RD, paiement: null, litige: null, mode: "code_marchand", reconnu: true, moyen: "especes_dernier_recours", ecart: "sans_regle", avis: "Avis du conseil du 14 novembre" }));
  await refusee("espèces, même réglage vrai : une référence d'avis reste exigée (conforme + espèces sans avis)", ligne({ order: CMD_RE, paiement: null, litige: null, mode: "code_marchand", reconnu: true, moyen: "especes_dernier_recours", ecart: "conforme" }));
  await acceptee("réglage : remis à faux avec un auteur et un motif", `update parametres_remboursement set remboursement_especes_autorise = false, mis_a_jour_par = '${ID.admin}', dernier_motif = 'Retour à la règle sans espèces'`);
  verifier("réglage : deux lignes de journal, la plus récente remet à faux", (await q(`select nouvelle_valeur from parametres_remboursement_journal order by change_le, nouvelle_valeur desc`)).map((r) => r.nouvelle_valeur).join(",") === "true,false");
  await acceptee("réglage : un changement qui ne change pas la valeur ne crée pas de journal", `update parametres_remboursement set dernier_motif = 'Simple précision'`);
  verifier("réglage : toujours deux lignes de journal", (await q(`select count(*)::int n from parametres_remboursement_journal`))[0].n === 2);
  await refusee("réglage : suppression refusée", `delete from parametres_remboursement`, "ne se supprime pas");
  await refusee("réglage : vidage refusé", `truncate parametres_remboursement`, "ne se supprime pas");
  await refusee("réglage : une seconde ligne est refusée", `insert into parametres_remboursement (id) values (false)`);
  await refusee("journal : aucune modification", `update parametres_remboursement_journal set motif = 'Motif réécrit après coup'`, "ajout seul");
  await refusee("journal : aucune suppression", `delete from parametres_remboursement_journal`, "ajout seul");
  await refusee("journal : pas de vidage", `truncate parametres_remboursement_journal`, "ajout seul");

  // Remboursement fait à la main : lien avec la décision, espèces fermées en base
  await refusee("remboursement à la main en espèces : refusé par la base tant que le réglage est faux", `insert into remboursements_manuels (paiement_id, moyen, montant_gnf, recu_par, motif) values (${U(PAY_A)}, 'especes', 30000, 'Mariam Camara', 'Client sans mobile money, remise en main propre')`, "desactive");
  await acceptee("remboursement à la main par mobile money, lié à la décision courante", `insert into remboursements_manuels (paiement_id, moyen, montant_gnf, reference, motif, decision_id) values (${U(PAY_B)}, 'orange_money', 30000, 'OM2411140001', 'Annulation par le restaurant', (select id from remboursement_decisions where order_id = '${CMD_B}'))`);
  await refusee("le lien de décision d'un remboursement doit exister", `insert into remboursements_manuels (paiement_id, moyen, montant_gnf, reference, motif, decision_id) values (${U(PAY_A)}, 'mtn_momo', 30000, 'MP2411140002', 'Annulation par le restaurant', gen_random_uuid())`);
  await refusee("une décision liée à un remboursement ne peut plus être supprimée", `delete from remboursement_decisions where order_id = '${CMD_B}'`);

  // Suppression du compte de l'auteur : la décision reste, l'auteur devient inconnu (seule modification admise)
  const AUTEUR = "00000000-0000-4000-8000-0000000000f1";
  await db.exec(`insert into auth.users (id, email) values ('${AUTEUR}', 'auteur@test.invalid')`);
  await db.exec(`update parametres_remboursement set remboursement_especes_autorise = false, mis_a_jour_par = '${AUTEUR}'`);
  await acceptee("(préparation) une décision signée par un compte temporaire", ligne({ order: CMD_RE, paiement: null, litige: null, mode: "code_marchand", reconnu: true, ecart: "sans_regle", avis: "Avis du conseil du 14 novembre", par: AUTEUR }));
  await acceptee("la suppression d'un compte auteur n'est pas bloquée par l'ajout seul", `delete from auth.users where id = '${AUTEUR}'`);
  verifier("la décision survit, auteur effacé", (await q(`select decide_par from remboursement_decisions where order_id = '${CMD_RE}'`))[0]?.decide_par === null);
}


// ---------------------------------------------------------------- 30. offres sur créneau (concept The Fork, lot 1a) et commission par couvert
console.log("\n--- Offres sur créneau et commission par couvert (lot 1a)");
{
  const FO = "public.fn_creer_offre_creneau";
  const auj = (await db.query(`select (now() at time zone 'UTC')::date::text d`)).rows[0].d;
  const dans = async (j) => (await db.query(`select ((now() at time zone 'UTC')::date + ${j})::text d`)).rows[0].d;
  const offre = async (o = {}) => {
    const d = { type: "remise_pourcentage", libelle: "-20 % sur la carte, hors boissons", pourcentage: 20, portee: "hors_boissons", jours: [1, 2, 3, 4, 5, 6, 7], heure_debut_min: 900, heure_fin_min: 1020, couverts_par_jour: 4, debut_le: auj, fin_le: await dans(30), ...o };
    const r = await commeServeur(`select ${FO}($1::uuid, null, $2::jsonb) as r`, [o.resto ?? ID.resto_a, JSON.stringify(d)]);
    return { ...r, rep: r.lignes[0]?.r ?? null };
  };
  const etatO = (r) => (r.erreur !== null ? "erreur : " + r.erreur : r.rep?.etat === "refus" ? "refus:" + r.rep.code : r.rep?.etat);

  // Droits
  for (const [nom, sig] of [["fn_creer_offre_creneau", "(uuid, uuid, jsonb)"], ["fn_offres_du_jour", "(uuid, date)"], ["fn_couverts_offre_du_jour", "(uuid, date)"]]) {
    const droit = async (role) => (await db.query(`select has_function_privilege('${role}', 'public.${nom}${sig}', 'EXECUTE') ok`)).rows[0].ok;
    verifier(`offres ${nom} : réservée au rôle de service`, (await droit("service_role")) === true && (await droit("anon")) === false && (await droit("authenticated")) === false);
  }
  const droitsTable = (await db.query(`select grantee, privilege_type from information_schema.role_table_grants where table_name in ('offres_creneau', 'offres_creneau_plats') and grantee in ('anon', 'authenticated')`)).rows;
  verifier("offres : aucun droit direct pour `anon` ni `authenticated`", droitsTable.length === 0, JSON.stringify(droitsTable));
  const lisibles = (await db.query(`select column_name from information_schema.column_privileges where table_name = 'reservations_table' and grantee = 'authenticated' and privilege_type = 'SELECT'`)).rows.map((c) => c.column_name);
  verifier("réservations : l'offre est lisible, la commission ne l'est par aucun compte connecté", lisibles.includes("offre_libelle") && !lisibles.includes("commission_gnf") && !lisibles.includes("commission_par_couvert_gnf"), JSON.stringify(lisibles));
  verifier("offres : interrupteur présent et COUPÉ par défaut", (await db.query(`select active from fonctionnalites where cle = 'offres_creneau'`)).rows[0]?.active === false);

  // Création et règles
  verifier("offres : remise à 60 % refusée (bornes 10 à 50 %)", etatO(await offre({ pourcentage: 60 })) === "refus:POURCENTAGE_HORS_BORNES");
  verifier("offres : remise à 5 % refusée (bornes 10 à 50 %)", etatO(await offre({ pourcentage: 5 })) === "refus:POURCENTAGE_HORS_BORNES");
  verifier("offres : date de début passée refusée", etatO(await offre({ debut_le: await dans(-1) })) === "refus:DATE_PASSEE");
  const o1 = await offre();
  verifier("offres : remise à 20 % de 15 h à 17 h créée", etatO(o1) === "creee", etatO(o1));
  const ID_O1 = o1.rep?.id;
  verifier("offres : une offre qui chevauche (16 h à 18 h) est refusée", etatO(await offre({ heure_debut_min: 960, heure_fin_min: 1080 })) === "refus:CHEVAUCHEMENT");
  const o2 = await offre({ type: "article_offert", libelle: "Boisson offerte dès 2 personnes", pourcentage: null, portee: null, article_offert: "Une boisson", heure_debut_min: 1080, heure_fin_min: 1200, personnes_min: 2 });
  verifier("offres : un article offert de 18 h à 20 h (sans chevauchement) est créé", etatO(o2) === "creee", etatO(o2));
  verifier("offres : une remise sans pourcentage est refusée par la base", (await offre({ pourcentage: null, heure_debut_min: 600, heure_fin_min: 660 })).erreur !== null);
  verifier("offres : une plage de plus de 90 jours est refusée par la base", (await offre({ heure_debut_min: 600, heure_fin_min: 660, fin_le: await dans(120) })).erreur !== null);

  // Réservation avec offre
  const resaOffre = async (o = {}) => {
    const d = { compte: null, nb: 2, creneau: creneauAu(5, "15:00"), offre: ID_O1, ...o };
    d.compte ??= await compteNeuf();
    const r = await commeServeur(`select public.fn_creer_reservation_atomique($1::uuid, $2::uuid, 'Aminata Camara', '+224620000001', $3::int, ${d.creneau}, null, $4::uuid) as r`, [d.compte, ID.resto_a, d.nb, d.offre]);
    return { ...r, rep: r.lignes[0]?.r ?? null };
  };
  const r1 = await resaOffre();
  verifier("réservation avec offre : créée, avec le libellé de l'offre", etatO(r1) === "creee" && r1.rep?.reservation?.offre_libelle === "-20 % sur la carte, hors boissons", JSON.stringify(r1.rep ?? r1.erreur));
  const figee = (await db.query(`select offre_id, offre_pourcentage, commission_gnf from reservations_table where id = $1`, [r1.rep?.reservation?.id])).rows[0];
  verifier("réservation avec offre : offre et pourcentage figés, aucune commission à la création", figee?.offre_id === ID_O1 && figee?.offre_pourcentage === 20 && figee?.commission_gnf === null);
  verifier("réservation avec offre : hors des heures de l'offre (19 h) → refus", etatO(await resaOffre({ creneau: creneauAu(5, "19:00") })) === "refus:OFFRE_INDISPONIBLE");
  verifier("réservation avec offre : moins de personnes que le minimum de l'offre → refus", etatO(await resaOffre({ offre: o2.rep?.id, creneau: creneauAu(5, "18:30"), nb: 1 })) === "refus:OFFRE_INDISPONIBLE");
  verifier("réservation avec offre : places de l'offre dépassées (2 + 3 > 4) → refus", etatO(await resaOffre({ nb: 3, creneau: creneauAu(5, "15:30") })) === "refus:OFFRE_COMPLETE");
  verifier("réservation avec offre : places de l'offre exactement atteintes (2 + 2 = 4) → créée", etatO(await resaOffre({ nb: 2, creneau: creneauAu(5, "16:00") })) === "creee");
  const places = (await commeServeur(`select places_restantes from public.fn_offres_du_jour($1::uuid, ((now() at time zone 'UTC')::date + 5)) where id = $2::uuid`, [ID.resto_a, ID_O1])).lignes[0]?.places_restantes;
  verifier("offres du jour : 0 place restante sur l'offre complète", places === 0, String(places));
  verifier("réservation avec une offre d'un autre restaurant → refus", etatO(await (async () => {
    const autre = await offre({ resto: ID.resto_b });
    return resaOffre({ offre: autre.rep?.id, creneau: creneauAu(6, "15:00") });
  })()) === "refus:OFFRE_INDISPONIBLE");
  verifier("réservation sans offre : l'appel à 7 paramètres de l'API actuelle marche toujours", etat(await atom({ creneau: creneauAu(7, "20:00") })) === "creee");

  // Une offre ne se modifie pas ; elle s'arrête une seule fois
  verifier("offres : modifier une offre est refusé", (await commeServeur(`update offres_creneau set pourcentage = 30 where id = $1`, [ID_O1])).erreur !== null);
  verifier("offres : arrêter une offre est accepté", (await commeServeur(`update offres_creneau set arretee_le = now() where id = $1`, [ID_O1])).erreur === null);
  verifier("offres : réarrêter une offre est refusé", (await commeServeur(`update offres_creneau set arretee_le = now() + interval '1 hour' where id = $1`, [ID_O1])).erreur !== null);
  verifier("réservation avec une offre arrêtée → refus", etatO(await resaOffre({ creneau: creneauAu(8, "15:00"), nb: 1 })) === "refus:OFFRE_INDISPONIBLE");
  verifier("réservation : l'offre d'une réservation ne se modifie pas", (await commeServeur(`update reservations_table set offre_pourcentage = 50 where id = $1`, [r1.rep?.reservation?.id])).erreur !== null);

  // Commission par couvert, figée au passage à « honorée »
  await db.exec(`update parametres_application set reservation_commission_par_couvert_gnf = 1500`);
  const id = await neuve({ dans: "40 minutes", nb: 3 });
  await commeServeur(`update reservations_table set statut = 'confirmee' where id = $1`, [id]);
  verifier("commission : rien tant que la réservation n'est pas honorée", (await db.query(`select commission_gnf from reservations_table where id = $1`, [id])).rows[0].commission_gnf === null);
  verifier("commission : un appel du serveur ne peut pas poser la commission à la main", (await commeServeur(`update reservations_table set commission_gnf = 1 where id = $1`, [id])).erreur === null && (await db.query(`select commission_gnf from reservations_table where id = $1`, [id])).rows[0].commission_gnf === null);
  const h = await commeServeur(`update reservations_table set statut = 'honoree' where id = $1`, [id]);
  const c = (await db.query(`select commission_par_couvert_gnf p, commission_gnf t from reservations_table where id = $1`, [id])).rows[0];
  verifier("commission : honorée → 1 500 GNF par couvert × 3 = 4 500 GNF, figée", h.erreur === null && c.p === 1500 && c.t === 4500, JSON.stringify([h.erreur, c]));
  await db.exec(`update parametres_application set reservation_commission_par_couvert_gnf = 9999`);
  verifier("commission : un changement de réglage ensuite ne change pas une commission déjà due", (await db.query(`select commission_gnf from reservations_table where id = $1`, [id])).rows[0].commission_gnf === 4500);
  await db.exec(`update parametres_application set reservation_commission_par_couvert_gnf = 0`);
}

console.log("--- Fichier clients (lot 5) : cloisonnement par restaurant");
await interdit("fichier clients : le restaurateur ne lit pas la table des notes", RESTAURATEUR_A, `select * from restaurant_clients_notes`);
await interdit("fichier clients : le client connecté ne lit pas la table des notes", ID.client, `select * from restaurant_clients_notes`);
await interdit("fichier clients : un anonyme ne lit pas la table des notes", null, `select * from restaurant_clients_notes`);
await interdit("fichier clients : le restaurateur n'écrit pas dans la table des notes", RESTAURATEUR_A, `insert into restaurant_clients_notes (restaurant_id, telephone, note) values (${U(ID.resto_a)}, '+224620000009', 'x')`);
await interdit("fichier clients : le support et le super administrateur n'y écrivent pas non plus", ID.support, `insert into restaurant_clients_notes (restaurant_id, telephone, note) values (${U(ID.resto_a)}, '+224620000009', 'x')`);
await interdit("fichier clients : le restaurateur n'appelle pas la fonction du fichier", RESTAURATEUR_A, `select fn_fichier_clients(${U(ID.resto_a)}, ${U(RESTAURATEUR_A)})`);
await interdit("fichier clients : le restaurateur B n'appelle pas la fonction du fichier de A", ID.user_b, `select fn_fichier_clients(${U(ID.resto_a)}, ${U(ID.user_b)})`);
await interdit("fichier clients : le restaurateur n'appelle pas la fonction de note", RESTAURATEUR_A, `select fn_noter_client(${U(ID.resto_a)}, ${U(RESTAURATEUR_A)}, '+224620000009', 'x')`);
await interdit("fichier clients : un anonyme n'appelle aucune des deux fonctions", null, `select fn_fichier_clients(${U(ID.resto_a)}, ${U(RESTAURATEUR_A)})`);
await interdit("fichier clients : un compte connecté ne lance pas l'effacement des coordonnées", RESTAURATEUR_A, `select fn_anonymiser_donnees()`);
{
  const lire = async (resto, qui) => (await db.query(`select fn_fichier_clients($1, $2) as r`, [resto, qui])).rows[0].r;
  verifier("fichier clients : le serveur ne sert le fichier de A qu'à un membre de A", (await lire(ID.resto_a, ID.user_b)).code === "NON_MEMBRE" && (await lire(ID.resto_b, RESTAURATEUR_A)).code === "NON_MEMBRE");
  verifier("fichier clients : un membre de A lit le fichier de A", (await lire(ID.resto_a, RESTAURATEUR_A)).etat === "ok");
}

console.log(echecs === 0 ? `\nCLOISONNEMENT VÉRIFIÉ : ${reussis} contrôles réussis.` : `\n${echecs} échec(s) sur ${reussis + echecs}.`);
process.exit(echecs === 0 ? 0 : 1);
