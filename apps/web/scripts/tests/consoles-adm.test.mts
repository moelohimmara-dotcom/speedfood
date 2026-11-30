import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { sessionIndisponible } from "../../src/lib/auth/session-indisponible";

/** Audit des consoles du 30/11/2026 (registre ADM) : ADM-02, ADM-03, ADM-04, ADM-07. */
let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) { ko++; console.log(`ECHEC ${nom}\n   obtenu : ${JSON.stringify(obtenu)}\n   attendu: ${JSON.stringify(attendu)}`); }
  else console.log(`OK    ${nom}`);
}
const racine = process.env.SPEEDFOOD_RACINE ?? fileURLToPath(new URL("../../", import.meta.url));
const lire = (p: string) => readFileSync(join(racine, p), "utf8");

// ADM-02 : seule une panne du service (réseau, 5xx, 429) donne « indisponible » ; une vraie absence de session reste une absence.
verifier("réseau injoignable", sessionIndisponible({ name: "AuthRetryableFetchError", status: 0 }), true);
verifier("service en panne (502)", sessionIndisponible({ name: "AuthApiError", status: 502 }), true);
verifier("trop de requêtes (429)", sessionIndisponible({ name: "AuthApiError", status: 429 }), true);
verifier("pas de session", sessionIndisponible({ name: "AuthSessionMissingError", status: 400 }), false);
verifier("jeton refusé (403)", sessionIndisponible({ name: "AuthApiError", status: 403 }), false);
verifier("aucune erreur", sessionIndisponible(null), false);
const proxy = lire("src/proxy.ts");
verifier("proxy : 503 « indisponible » avant toute 404 ou redirection vers la connexion", proxy.indexOf("PAGE_INDISPONIBLE_HTML, {") > 0 && proxy.indexOf("PAGE_INDISPONIBLE_HTML, {") < proxy.indexOf("if (!user && cheminProtege)") && proxy.indexOf("PAGE_INDISPONIBLE_HTML, {") < proxy.indexOf("PAGE_INTROUVABLE_HTML, {"), true);
verifier("contexte console équipe : erreur levée, pas null", /if \(!user && sessionIndisponible\(erreurSession\)\) \{\s*throw new ErreurSessionIndisponible\(\);/.test(lire("src/lib/system-admin/contexte.ts")), true);
verifier("contexte console restaurateur : erreur levée, pas la connexion", /if \(!user && sessionIndisponible\(erreurSession\)\) \{\s*throw new ErreurSessionIndisponible\(\);/.test(lire("src/lib/auth/contexte.ts")), true);

// ADM-03 : plus aucune page de la console avec un titre de groupe générique.
const pages: string[] = [];
const parcourir = (d: string) => { for (const n of readdirSync(join(racine, d))) { const p = join(d, n); if (statSync(join(racine, p)).isDirectory()) parcourir(p); else if (n === "page.tsx") pages.push(p); } };
parcourir("src/app/system");
verifier("ADM-03 : aucun titre « Catalogue », « Accès » ou « Contenu » seul", pages.filter((p) => /titre="(Catalogue|Accès|Contenu)"/.test(lire(p))), []);
verifier("ADM-03 : le groupe s'affiche au-dessus du titre", lire("src/components/admin/blocs.tsx").includes('{groupe ? <p className="ad-entete-groupe">{groupe}</p> : null}'), true);

// ADM-04 : la grille des onglets ne peut pas dépasser son conteneur.
verifier("ADM-04 : colonne minimale bornée à la largeur disponible", lire("src/app/admin.css").includes("grid-template-columns: repeat(auto-fit, minmax(min(100%, 6.25rem), 1fr));"), true);

// ADM-07 : le gabarit ajoute déjà « · Speedfood » ; pas de doublon dans les titres.
verifier("ADM-07 : aucun titre qui se termine déjà par « · Speedfood »", ["src/app/livreur/page.tsx", "src/app/livreur/activer/page.tsx"].filter((p) => /title: "[^"]*· Speedfood"/.test(lire(p))), []);

if (ko > 0) { console.log(`\n${ko} échec(s)`); process.exit(1); }
console.log("\nContrôles de l'audit des consoles : tous passent.");
