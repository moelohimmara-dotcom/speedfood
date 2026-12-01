import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SEUIL_ACTIVATION, SEUIL_PAIRE, banditActif, coefficientBandit, hasard, ordonnerParBandit, pairesDuRestaurant, souventEnsemble, tauxToucher, tirageBeta, tirageBras } from "../../src/lib/menu/apprentissage";

/** Lot 3 de la recherche (01/12/2026) : exploration (Thompson), souvent commandés ensemble, mesure anonyme, tableau de bord. */
let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) { ko++; console.log(`ECHEC ${nom}\n   obtenu : ${JSON.stringify(obtenu)}\n   attendu: ${JSON.stringify(attendu)}`); }
  else console.log(`OK    ${nom}`);
}
const racine = process.env.SPEEDFOOD_RACINE ?? join(import.meta.dirname, "..", "..");
const lire = (chemin: string) => readFileSync(join(racine, chemin), "utf8");

// Tirages : bornés entre 0 et 1, moyenne proche de a / (a + b).
const alea = hasard(42);
const tirages = Array.from({ length: 4000 }, () => tirageBeta(31, 71, alea));
const moyenne = tirages.reduce((a, b) => a + b, 0) / tirages.length;
verifier("Bêta : tirages entre 0 et 1", tirages.every((x) => x > 0 && x < 1), true);
verifier("Bêta(31, 71) : moyenne ≈ 0,30", Math.abs(moyenne - 31 / 102) < 0.01, true);
verifier("tirage déterministe pour une même graine", tirageBras({ affiches: 10, touches: 3 }, hasard(7)), tirageBras({ affiches: 10, touches: 3 }, hasard(7)));
verifier("touchés > affichés : borné, sans erreur", Number.isFinite(tirageBras({ affiches: 2, touches: 9 }, hasard(1))), true);

// Bandit : rien ne bouge sans données suffisantes.
const familles = ["riz-sauce", "pates-pilees", "attieke", "burger"];
const peu = new Map([["burger", { affiches: 10, touches: 9 }]]);
verifier("sans données suffisantes : ordre d'origine gardé", ordonnerParBandit(familles, (f) => f, peu, hasard(3)), familles);
verifier("sans données suffisantes : coefficient neutre", coefficientBandit("foutou", peu, hasard(3)), 1);
verifier(`seuil d'activation = ${SEUIL_ACTIVATION} affichages`, [banditActif(peu), banditActif(new Map([["a", { affiches: SEUIL_ACTIVATION, touches: 1 }]]))], [false, true]);

// Avec données : le bras qui marche passe en tête la plupart du temps, l'autre garde une chance (exploration).
const stats = new Map([
  ["riz-sauce", { affiches: 200, touches: 4 }],
  ["pates-pilees", { affiches: 200, touches: 60 }],
  ["attieke", { affiches: 200, touches: 10 }],
  ["burger", { affiches: 5, touches: 0 }],
]);
const g = hasard(11);
let premierPates = 0;
let premierBurger = 0;
for (let i = 0; i < 500; i++) {
  const o = ordonnerParBandit(familles, (f) => f, stats, g);
  if (o[0] === "pates-pilees") premierPates++;
  if (o[0] === "burger") premierBurger++;
}
verifier("Thompson : le bras qui marche (30 %) en tête dans la grande majorité des cas", premierPates > 400, true);
verifier("Thompson : un bras peu montré est encore essayé de temps en temps", premierBurger > 0, true);
verifier("groupes respectés : les familles du moment restent devant", ordonnerParBandit(familles, (f) => f, stats, hasard(5), (f) => (f === "riz-sauce" ? 0 : 1))[0], "riz-sauce");
verifier("coefficient d'exploration entre 0,8 et 1,2", (() => { const c = coefficientBandit("pates-pilees", stats, hasard(9)); return c >= 0.8 && c <= 1.2; })(), true);
verifier("taux observé", [tauxToucher({ affiches: 200, touches: 60 }), tauxToucher({ affiches: 0, touches: 0 })], [0.3, null]);

// Souvent commandés ensemble : jamais sous le seuil.
const paires = [
  { articleA: "a", articleB: "b", nombre: 12 },
  { articleA: "a", articleB: "c", nombre: SEUIL_PAIRE - 1 },
  { articleA: "b", articleB: "d", nombre: 7 },
];
verifier("souvent ensemble : les paires au-dessus du seuil, les plus fréquentes d'abord", souventEnsemble("b", paires), [{ articleId: "a", nombre: 12 }, { articleId: "d", nombre: 7 }]);
verifier("souvent ensemble : une paire sous le seuil n'est jamais montrée", souventEnsemble("c", paires), []);
verifier("paires du restaurant : seuil appliqué", pairesDuRestaurant(paires).map((p) => p.nombre), [12, 7]);

// Mesure anonyme et base.
const migration = lire("../../supabase/migrations/20261201190000_mesures_et_paires.sql");
const sansCommentaires = migration.replace(/--.*$/gm, "");
verifier("migration : aucune donnée personnelle", /user_id|utilisateur|adresse_ip|ip_address|appareil_id/i.test(sansCommentaires), false);
verifier("migration : aucune fonction privilégiée, écriture par le serveur seul", !sansCommentaires.includes("security definer") && sansCommentaires.includes("grant execute on function public.fn_noter_mesures(jsonb) to service_role;") && sansCommentaires.includes("revoke all on function public.fn_noter_mesures(jsonb) from anon, authenticated;"), true);
verifier("migration : paires sur les vraies commandes seulement", sansCommentaires.includes("o.est_test = false") && sansCommentaires.includes("r.demo_lot is null") && sansCommentaires.includes("o.statut = 'terminee'"), true);
verifier("migration : recalcul chaque nuit", sansCommentaires.includes("cron.schedule('speedfood-paires-commandees'"), true);
const route = lire("src/app/api/mesure/route.ts");
verifier("route : origine vérifiée, débit limité, lot validé", route.includes("origineValide(request)") && route.includes("limiterMesure()") && route.includes("validerLot(corps)"), true);
const zone = lire("src/components/recherche/ZoneMesuree.tsx");
verifier("navigateur : respecte « ne pas me suivre » (DNT, GPC), sans cookie", zone.includes("globalPrivacyControl") && zone.includes('doNotTrack === "1"') && zone.includes('credentials: "omit"'), true);
verifier("familles : mesurées et explorées", lire("src/components/recherche/FamillesPlats.tsx").includes("ordonnerParBandit(") && lire("src/components/recherche/FamillesPlats.tsx").includes("data-bras={f.cle}"), true);
verifier("pour vous : découvertes explorées et mesurées", lire("src/components/accueil/PourVous.tsx").includes("coefficientBandit(") && lire("src/components/accueil/PourVous.tsx").includes('rubrique="pour_vous_decouvertes"'), true);
verifier("fiche restaurant : souvent commandés ensemble", lire("src/app/restaurants/[id]/page.tsx").includes("<SouventEnsemble"), true);
verifier("console : tableau de bord dans le menu", lire("src/lib/system-admin/permissions.ts").includes('href: "/system/recherche-suggestions"'), true);

if (ko > 0) { console.log(`\n${ko} échec(s)`); process.exit(1); }
console.log("\nLot 3 de la recherche : tous les contrôles passent.");
