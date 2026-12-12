import { readFileSync } from "node:fs";
import { join } from "node:path";
import { jetonDuFragment } from "../../src/lib/commande/fragment-suivi.ts";

let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) { ko++; console.error("ÉCHEC", nom, obtenu); }
}
const jeton = "A".repeat(38) + "_-";
verifier("lien avec jeton", jetonDuFragment(`#${jeton}`), jeton);
verifier("sans fragment", jetonDuFragment(""), null);
verifier("ancre ordinaire ignorée", jetonDuFragment("#reglement"), null);
verifier("jeton trop long ignoré", jetonDuFragment(`#${jeton}x`), null);

// Une session de suivi ouverte ne doit pas masquer le lien d'une autre commande :
// le fragment n'atteint pas le serveur, la page rendue avec le cookie doit donc passer par la porte.
const page = readFileSync(join(process.env.SPEEDFOOD_RACINE ?? ".", "src/app/suivi/page.tsx"), "utf8");
verifier("la page avec session examine le fragment", /<PorteSuivi>[\s\S]*renderSuiviPage\(jeton, true\)[\s\S]*<\/PorteSuivi>/.test(page), true);

if (ko > 0) process.exit(1);
console.log("fragment-suivi : tout passe");
