import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { adresseMasquee, NOM_COOKIE_RECUPERATION, optionsCookieRecuperation, recuperationAutorisee } from "../../src/lib/auth/marque-recuperation";

/**
 * Incident du 30/11/2026 : le lien de réinitialisation de A avait échoué, le navigateur était connecté à B, et la page « Nouveau mot de passe »
 * a changé le mot de passe de B. La page et l'action exigent maintenant la marque posée par un lien réussi, au nom du compte de ce lien.
 */
let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) { ko++; console.log(`ECHEC ${nom}\n   obtenu : ${JSON.stringify(obtenu)}\n   attendu: ${JSON.stringify(attendu)}`); }
  else console.log(`OK    ${nom}`);
}
const racine = process.env.SPEEDFOOD_RACINE ?? fileURLToPath(new URL("../../", import.meta.url));
const lire = (p: string) => readFileSync(join(racine, p), "utf8");

verifier("marque du même compte : autorisé", recuperationAutorisee("u-A", "u-A"), true);
verifier("autre compte resté connecté : refusé", recuperationAutorisee("u-A", "u-B"), false);
verifier("sans marque (lien échoué ou page ouverte à la main) : refusé", [recuperationAutorisee(undefined, "u-B"), recuperationAutorisee("", "u-B"), recuperationAutorisee(null, "u-B")], [false, false, false]);
verifier("sans compte connecté : refusé", recuperationAutorisee("u-A", null), false);
verifier("marque : httpOnly, sécurisée, 15 minutes, limitée à /connexion", optionsCookieRecuperation(), { httpOnly: true, secure: true, sameSite: "lax", path: "/connexion", maxAge: 900 });
verifier("adresse affichée masquée", [adresseMasquee("malikamorgan17@gmail.com"), adresseMasquee("ab@x.gn"), adresseMasquee(null)], ["ma…7@gmail.com", "a@x.gn", "votre compte"]);

const route = lire("src/app/auth/confirmation/route.ts");
verifier("la marque n'est posée qu'après un échange de code réussi", /if \(!error\) \{[\s\S]*cookies\.set\(NOM_COOKIE_RECUPERATION, data\.user\.id/.test(route), true);
verifier("lien refusé : la marque est effacée", /echec\.cookies\.delete\(\{ name: NOM_COOKIE_RECUPERATION/.test(route), true);
const page = lire("src/app/connexion/nouveau-mot-de-passe/page.tsx");
verifier("page : refus sans marque du même compte", /if \(!user \|\| !recuperationAutorisee\(marque, user\.id\)\)/.test(page), true);
verifier("page : compte concerné affiché", /Compte concerné : <strong>\{adresseMasquee\(user\.email\)\}<\/strong>/.test(page), true);
const action = lire("src/lib/auth/recuperation.ts");
verifier("action : refus sans marque du même compte, AVANT updateUser", action.indexOf("recuperationAutorisee(magasin.get(NOM_COOKIE_RECUPERATION)?.value, user.id)") !== -1 && action.indexOf("recuperationAutorisee(") < action.indexOf("updateUser("), true);
verifier("action : marque effacée après usage", /magasin\.delete\(\{ name: NOM_COOKIE_RECUPERATION/.test(action), true);
verifier("nom de la marque", NOM_COOKIE_RECUPERATION, "sf_recuperation");

if (ko > 0) { console.log(`\n${ko} échec(s)`); process.exit(1); }
console.log("\nTous les contrôles de la réinitialisation du mot de passe passent.");
