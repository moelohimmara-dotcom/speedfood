// Acompte de réservation (lot 7) : montant, échéance, état de paiement séparé, expiration, remboursement décidé, interrupteur coupé par défaut,
// sur une copie jetable de la base (PGlite en mémoire, fausses données, fournisseur de simulation seulement).
// Usage : npm run test:acompte   (prérequis, une fois : cd supabase/rejeu && npm ci)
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
const [MEMBRE, RESTO, CLIENT, AUTRE_CLIENT, RESTO_REEL] = [uid(1), uid(3), uid(7), uid(8), uid(9)];
await db.exec(`
  insert into auth.users (id, email) values ('${MEMBRE}', 'm@test.invalid'), ('${CLIENT}', 'c@test.invalid'), ('${AUTRE_CLIENT}', 'c2@test.invalid');
  insert into menu_categories (nom, ordre) values ('Riz', 1);
  insert into neighborhoods (nom, latitude, longitude) values ('Quartier 1', 9.5, -13.7);
  insert into restaurants (id, nom, categorie_id, quartier_id, publie, accepte_reservation, reservation_capacite_couverts, reservation_duree_minutes)
    values ('${RESTO}', 'R1', (select id from menu_categories limit 1), (select id from neighborhoods limit 1), true, true, 100, 90),
           ('${RESTO_REEL}', 'R réel', (select id from menu_categories limit 1), (select id from neighborhoods limit 1), true, true, 100, 90);
  -- R1 est un restaurant de démonstration (le paiement simulé ne vaut que pour eux) ; « R réel » ne l'est pas.
  update restaurants set donnees_demo = true where id = '${RESTO}';
  insert into restaurant_memberships (restaurant_id, utilisateur_id, role) values ('${RESTO}', '${MEMBRE}', 'owner');
`);
const un = async (sql) => (await db.query(sql)).rows[0];
const refuse = async (sql) => {
  try {
    await db.exec(sql);
    return false;
  } catch {
    return true;
  }
};
const interrupteur = async (active) => db.exec(`update fonctionnalites set active = ${active} where cle = 'acompte_reservation'`);

// Une réservation « demandée » avec ses plats ; `dans` = délai avant le créneau, en minutes ; `offre` = pourcentage « toute la carte ».
let compteur = 0;
async function demande({ dans = 600, plats = [[50000, 2]], offre = null, resto = RESTO, client = null } = {}) {
  await db.exec("set session_replication_role = replica");
  let offreId = "null";
  if (offre !== null) {
    offreId = `'${(await un(`insert into offres_creneau (restaurant_id, type, libelle, pourcentage, portee, jours, heure_debut_min, heure_fin_min, couverts_par_jour, debut_le, fin_le)
      values ('${resto}', 'remise_pourcentage', 'Remise test', ${offre}, 'toute_carte', array[1,2,3,4,5,6,7], 0, 1440, 50, current_date, current_date + 30) returning id`)).id}'`;
  }
  compteur += 1;
  const id = (await un(`insert into reservations_table (restaurant_id, client_user_id, nom_client, telephone, nb_personnes, creneau, statut, offre_id, offre_pourcentage)
    values ('${resto}', ${client ? `'${client}'` : 'null'}, 'Client ${compteur}', '+22462000${String(1000 + compteur)}', 2, now() + interval '${dans} minutes', 'demandee', ${offreId}, ${offre === null ? "null" : offre}) returning id`)).id;
  let position = 0;
  for (const [prix, q] of plats) await db.exec(`insert into reservation_plats (reservation_id, nom, prix_unitaire_gnf, quantite, position) values ('${id}', 'Plat ${position}', ${prix}, ${q}, ${position++})`);
  await db.exec("set session_replication_role = origin");
  return id;
}
const confirmer = (id) => db.exec(`update reservations_table set statut = 'confirmee', traitee_le = now() where id = '${id}'`);
const acompte = async (id) => (await db.query(`select * from reservation_acomptes where reservation_id = '${id}'`)).rows[0];
const decaler = (id, delai) => db.exec(`set session_replication_role = replica; update reservations_table set creneau = now() + interval '${delai}' where id = '${id}'; set session_replication_role = origin`);
const echeancePassee = (id, delai) => db.exec(`set session_replication_role = replica; update reservation_acomptes set echeance_le = now() - interval '${delai}' where reservation_id = '${id}'; set session_replication_role = origin`);
const minutes = (d) => Math.round((Date.parse(d) - Date.now()) / 60000);

// ------------------------------------------------------------------------------------------------ montant
const montant = async (t) => (await un(`select fn_acompte_montant(${t}) as m`)).m;
verifier("montant : 30 % de 100 000 = 30 000", (await montant(100000)) === 30000);
verifier("montant : arrondi au franc (10 001 → 3 000)", (await montant(10001)) === 3000);
verifier("montant : sous 3 000 GNF, aucun acompte (9 998 → 0)", (await montant(9998)) === 0);
verifier("montant : 10 000 donne exactement 3 000, le minimum est atteint", (await montant(10000)) === 3000);
verifier("montant : sans plats, aucun acompte", (await montant(0)) === 0);

// ------------------------------------------------------------------------------------------------ interrupteur coupé par défaut
verifier("l'interrupteur acompte_reservation existe et est COUPÉ par défaut", (await un("select active from fonctionnalites where cle = 'acompte_reservation'"))?.active === false);
const coupe = await demande();
await confirmer(coupe);
verifier("interrupteur coupé : la confirmation ne crée aucun acompte", (await acompte(coupe)) === undefined);

// ------------------------------------------------------------------------------------------------ à la confirmation
await interrupteur(true);
const a1 = await demande({ dans: 600, plats: [[50000, 2]] });
await confirmer(a1);
const r1 = await acompte(a1);
verifier("confirmation : acompte attendu, 30 % de 100 000", r1?.etat === "attendu" && r1.montant_gnf === 30000, JSON.stringify(r1));
verifier("échéance : 2 h après la confirmation", r1 && Math.abs(minutes(r1.echeance_le) - 120) <= 1, String(r1 && minutes(r1.echeance_le)));
verifier("l'acompte garde le fournisseur de simulation, sans argent réel", r1?.fournisseur === "simulation" && r1.paye_le === null);

const a2 = await demande({ plats: [[50000, 2]], offre: 10 });
await confirmer(a2);
verifier("offre toute la carte : 30 % du total APRÈS offre (90 000 → 27 000)", (await acompte(a2))?.montant_gnf === 27000, JSON.stringify(await acompte(a2)));

const a3 = await demande({ dans: 140, plats: [[50000, 2]] });
await confirmer(a3);
const r3 = await acompte(a3);
verifier("échéance : au plus tard 30 minutes avant le créneau (créneau dans 2 h 20 → 1 h 50)", r3?.etat === "attendu" && Math.abs(minutes(r3.echeance_le) - 110) <= 1, JSON.stringify(r3 && minutes(r3.echeance_le)));

const a4 = await demande({ dans: 50, plats: [[50000, 2]] });
await confirmer(a4);
verifier("confirmation à moins d'une heure du créneau : aucun acompte", (await acompte(a4))?.etat === "non_requis" && (await acompte(a4))?.montant_gnf === 0, JSON.stringify(await acompte(a4)));

const a5 = await demande({ plats: [[3000, 1]] });
await confirmer(a5);
verifier("total trop bas (30 % = 900 < 3 000) : aucun acompte", (await acompte(a5))?.etat === "non_requis");

const a6 = await demande({ plats: [] });
await confirmer(a6);
verifier("sans plats : aucun acompte", (await acompte(a6))?.etat === "non_requis");

// ------------------------------------------------------------------------------------------------ paiement (simulation)
const payer = async (id, fournisseur = "simulation", ref = "SIM-1") => (await un(`select fn_acompte_marquer_paye('${id}', '${fournisseur}', '${ref}') as r`)).r;
verifier("paiement simulé : attendu → payé", (await payer(a1)).etat === "ok" && (await acompte(a1)).etat === "paye" && (await acompte(a1)).paye_le !== null);
verifier("un acompte déjà payé ne se paie pas deux fois", (await payer(a1)).etat === "refus");
verifier("un acompte « non requis » ne se paie pas", (await payer(a4)).etat === "refus");
await echeancePassee(a2, '1 minute');
verifier("paiement après l'échéance : refusé", (await payer(a2)).etat === "refus" && (await acompte(a2)).etat === "attendu");

// ------------------------------------------------------------------------------------------------ expiration planifiée
const a7 = await demande({ plats: [[50000, 2]] });
await confirmer(a7);
await echeancePassee(a7, '5 minutes');
const exp = (await un("select fn_acomptes_expirer() as n")).n;
const res7 = await un(`select statut, motif_refus from reservations_table where id = '${a7}'`);
verifier("expiration : les acomptes en retard annulent la réservation (a2 et a7)", exp === 2, String(exp));
verifier("expiration : « annulée par le restaurant », motif « Acompte non reçu à temps »", res7.statut === "annulee_restaurant" && res7.motif_refus === "Acompte non reçu à temps", JSON.stringify(res7));
verifier("expiration : l'acompte ne reste pas « attendu »", (await acompte(a7)).etat === "non_requis");
verifier("expiration : une réservation dont l'acompte est payé n'est jamais annulée", (await un(`select statut from reservations_table where id = '${a1}'`)).statut === "confirmee");
verifier("expiration : idempotente (deuxième passage = 0)", (await un("select fn_acomptes_expirer() as n")).n === 0);

// ------------------------------------------------------------------------------------------------ annulation, absence, remboursement
async function payee(dans) {
  const id = await demande({ dans, plats: [[50000, 2]] });
  await confirmer(id);
  await payer(id, "simulation", `SIM-${id.slice(0, 8)}`);
  return id;
}
const annulerClient = (id) => db.exec(`update reservations_table set statut = 'annulee_client', traitee_le = now() where id = '${id}'`);
const b1 = await payee(600);
await annulerClient(b1);
verifier("le client annule 2 h ou plus avant : acompte à rembourser", (await acompte(b1)).etat === "a_rembourser");
const b2 = await payee(90);
await annulerClient(b2);
verifier("le client annule à moins de 2 h : acompte conservé", (await acompte(b2)).etat === "conserve");
const b3 = await payee(600);
await db.exec(`update reservations_table set statut = 'annulee_restaurant', motif_refus = 'Fermeture exceptionnelle', traitee_le = now() where id = '${b3}'`);
verifier("le restaurant annule : acompte à rembourser", (await acompte(b3)).etat === "a_rembourser");
const b4 = await payee(600);
await decaler(b4, '-10 minutes');
await db.exec(`update reservations_table set statut = 'non_honoree', traitee_le = now() where id = '${b4}'`);
verifier("absence du client : acompte conservé", (await acompte(b4)).etat === "conserve");
const b5 = await payee(600);
await decaler(b5, '-10 minutes');
await db.exec(`update reservations_table set statut = 'honoree', traitee_le = now() where id = '${b5}'`);
verifier("client venu : l'acompte reste payé", (await acompte(b5)).etat === "paye");

const rembourser = async (id, moyen = "mobile_money_manuel", ref = "RM-1") => (await un(`select fn_acompte_enregistrer_remboursement('${id}', '${MEMBRE}', '${moyen}', '${ref}') as r`)).r;
verifier("remboursement manuel enregistré : à rembourser → remboursé, avec auteur et référence", (await rembourser(b1)).etat === "ok" && (await acompte(b1)).etat === "rembourse" && (await acompte(b1)).rembourse_reference === "RM-1" && (await acompte(b1)).rembourse_par === MEMBRE);
verifier("un acompte conservé ne se rembourse pas par cette voie", (await rembourser(b2)).etat === "refus");
verifier("un remboursement ne se refait pas", (await rembourser(b1)).etat === "refus");
verifier("remboursement : moyen inconnu refusé", (await rembourser(b3, "especes_inconnues")).etat === "refus");
verifier("remboursement : référence obligatoire", (await rembourser(b3, "mobile_money_manuel", "")).etat === "refus");

// ------------------------------------------------------------------------------------------------ lecture par le restaurant
const AUTRE = uid(2);
await db.exec(`insert into auth.users (id, email) values ('${AUTRE}', 'a@test.invalid')`);
const liste = async (resto, operateur) => (await un(`select fn_acomptes_restaurant('${resto}', '${operateur}') as r`)).r;
const l = await liste(RESTO, MEMBRE);
verifier("restaurant : liste de ses acomptes (attendus, payés, à rembourser, conservés)", l.etat === "ok" && l.acomptes?.some((a) => a.etat === "attendu") && l.acomptes.some((a) => a.etat === "paye") && l.acomptes.some((a) => a.etat === "conserve"), JSON.stringify(l).slice(0, 300));
verifier("restaurant : les réservations sans acompte demandé n'y figurent pas", l.acomptes?.every((a) => a.etat !== "non_requis"));
verifier("restaurant : aucune coordonnée de client dans la liste (référence seulement)", l.acomptes?.every((a) => !("telephone" in a) && !("nom_client" in a) && /^SF-R-/.test(a.reference)));
verifier("restaurant : montants entiers et échéances présentes pour les acomptes attendus", l.acomptes?.filter((a) => a.etat === "attendu").every((a) => Number.isInteger(a.montant_gnf) && a.echeance_le));
verifier("restaurant : un compte sans rattachement est refusé", (await liste(RESTO, AUTRE)).code === "NON_MEMBRE");
verifier("restaurant : l'interrupteur est rapporté dans la réponse", typeof l.actif === "boolean");

// ------------------------------------------------------------------------------------------------ côté client, paiement simulé, remboursements à saisir
const pourClient = async (c, id) => (await un(`select fn_acompte_pour_client('${c}', '${id}') as r`)).r;
const payerSim = async (c, id) => (await un(`select fn_acompte_payer_simulation('${c}', '${id}') as r`)).r;
const c1 = await demande({ client: CLIENT });
await confirmer(c1);
const v = await pourClient(CLIENT, c1);
verifier("client : voit son acompte (attendu, montant, échéance, restaurant de démonstration)", v.etat === "ok" && v.acompte?.etat === "attendu" && v.acompte.montant_gnf === 30000 && v.acompte.echeance_le && v.simulation === true, JSON.stringify(v));
verifier("client : la réponse ne contient aucune référence de paiement ni identifiant interne", v.acompte && !("reference_externe" in v.acompte) && !("restaurant_id" in v.acompte), JSON.stringify(v.acompte));
verifier("client : un autre compte ne voit rien (introuvable)", (await pourClient(AUTRE_CLIENT, c1)).code === "INTROUVABLE");
const c0 = await demande({ client: CLIENT, plats: [] });
await confirmer(c0);
verifier("client : sans acompte demandé, la réponse n'en montre pas", (await pourClient(CLIENT, c0)).acompte === null);
verifier("client : un autre compte ne peut pas payer", (await payerSim(AUTRE_CLIENT, c1)).code === "INTROUVABLE" && (await acompte(c1)).etat === "attendu");
verifier("client : paie en simulation, l'acompte passe à payé", (await payerSim(CLIENT, c1)).etat === "ok" && (await acompte(c1)).etat === "paye" && (await acompte(c1)).fournisseur === "simulation");
verifier("client : un deuxième paiement est refusé", (await payerSim(CLIENT, c1)).code === "ETAT");
const reel = await demande({ resto: RESTO_REEL, client: CLIENT });
await confirmer(reel);
verifier("restaurant réel : un acompte est bien attendu", (await acompte(reel))?.etat === "attendu");
verifier("restaurant réel : le paiement simulé est refusé, côté client comme côté base", (await payerSim(CLIENT, reel)).code === "REEL" && (await payer(reel)).code === "REEL" && (await acompte(reel)).etat === "attendu");
verifier("restaurant réel : le client voit l'acompte, sans possibilité de simulation", (await pourClient(CLIENT, reel)).simulation === false);

const aRembourser = async () => (await un("select fn_acomptes_a_rembourser() as r")).r;
const b6 = await payee(600);
await db.exec(`update reservations_table set statut = 'annulee_restaurant', motif_refus = 'Fermeture exceptionnelle', traitee_le = now() where id = '${b6}'`);
await db.exec(`set session_replication_role = replica; update reservations_table set anonymise_le = now(), nom_client = 'Client', telephone = '+224600000000' where id = '${b6}'; set session_replication_role = origin`);
const lr = await aRembourser();
const ligne3 = lr.acomptes?.find((a) => a.reservation_id === b3);
verifier("remboursements : la liste donne montant, restaurant et référence de la réservation", lr.etat === "ok" && ligne3?.montant_gnf === 30000 && ligne3.restaurant_nom === "R1" && /^SF-R-/.test(ligne3.reference), JSON.stringify(ligne3));
verifier("remboursements : la liste ne montre ni nom ni téléphone (le contact se révèle à part, par une action journalisée)", ligne3 && !("nom_client" in ligne3) && !("telephone" in ligne3) && !JSON.stringify(lr).includes("+224"), JSON.stringify(ligne3));
const contact = async (id) => (await un(`select fn_acompte_contact('${id}') as r`)).r;
const cb3 = await contact(b3);
verifier("contact : nom et téléphone donnés pour un acompte à rembourser", cb3.etat === "ok" && /^Client/.test(cb3.nom_client) && /^\+224/.test(cb3.telephone) && cb3.coordonnees_effacees === false, JSON.stringify(cb3));
verifier("contact : réservation anonymisée signalée, sans numéro utilisable", (await contact(b6)).coordonnees_effacees === true && (await contact(b6)).telephone === null);
verifier("contact : refusé pour un acompte qui n'est pas à rembourser (aucune lecture libre des téléphones)", (await contact(b1)).code === "ETAT" && (await contact(c1)).code === "ETAT");
verifier("contact : réservation inconnue", (await contact(uid(99))).code === "INTROUVABLE");
verifier("remboursements : les acomptes de démonstration sont signalés comme simulés", ligne3?.simulation === true);
verifier("remboursements : seuls les acomptes à rembourser, jamais un remboursé", lr.acomptes?.every((a) => a.etat === "a_rembourser") && !lr.acomptes.some((a) => a.reservation_id === b1));
verifier("remboursements : coordonnées effacées signalées (on ne peut plus joindre le client)", lr.acomptes?.find((a) => a.reservation_id === b6)?.coordonnees_effacees === true);
for (const role of ["anon", "authenticated"]) {
  await db.exec(`set role ${role}`);
  const r1 = await refuse(`select fn_acompte_pour_client('${CLIENT}', '${c1}')`);
  const r2 = await refuse(`select fn_acompte_payer_simulation('${CLIENT}', '${reel}')`);
  const r3 = await refuse("select fn_acomptes_a_rembourser()");
  const r4 = await refuse(`select fn_acompte_contact('${b3}')`);
  await db.exec("reset role");
  verifier(`${role} : lecture client, paiement simulé, liste des remboursements et contact refusés`, r1 && r2 && r3 && r4);
}

// ------------------------------------------------------------------------------------------------ gardes et droits
verifier("le montant d'un acompte ne se modifie pas", await refuse(`update reservation_acomptes set montant_gnf = 1 where reservation_id = '${a3}'`));
verifier("un état ne revient pas en arrière (payé → attendu)", await refuse(`update reservation_acomptes set etat = 'attendu' where reservation_id = '${b5}'`));
verifier("un fournisseur réel est refusé tant que le paiement réel n'est pas branché", (await payer(a3, "chapchap", "CC-1")).etat === "refus");
for (const role of ["anon", "authenticated"]) {
  await db.exec(`set role ${role}`);
  const lecture = await refuse("select * from reservation_acomptes");
  const fonction = await refuse(`select fn_acomptes_expirer()`);
  const paiement = await refuse(`select fn_acompte_marquer_paye('${a3}', 'simulation', 'X')`);
  const lectureResto = await refuse(`select fn_acomptes_restaurant('${RESTO}', '${MEMBRE}')`);
  await db.exec("reset role");
  verifier(`${role} : table, expiration, paiement et liste refusés`, lecture && fonction && paiement && lectureResto);
}

console.log(echecs === 0 ? "\n0 échec(s)" : `\n${echecs} échec(s)`);
process.exit(echecs === 0 ? 0 : 1);
