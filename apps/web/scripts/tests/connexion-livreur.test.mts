import { readFileSync } from "node:fs";
import { join } from "node:path";
import { estSuiteLivreur } from "../../src/lib/auth/redirection.ts";

let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) { ko++; console.error("ÉCHEC", nom, obtenu); }
}
verifier("espace livreur", estSuiteLivreur("/livreur"), true);
verifier("page de l'espace livreur", estSuiteLivreur("/livreur/gains"), true);
verifier("avec paramètre", estSuiteLivreur("/livreur?onglet=courses"), true);
verifier("autre chemin au même début", estSuiteLivreur("/livreurs"), false);
verifier("commande", estSuiteLivreur("/commande"), false);
verifier("sans destination", estSuiteLivreur(""), false);

// La page de connexion présente la piste livreur, sans proposer de créer un compte client.
const page = readFileSync(join(process.env.SPEEDFOOD_RACINE ?? ".", "src/app/connexion/page.tsx"), "utf8");
const bloc = /if \(estSuiteLivreur\(suite \?\? ""\) && !piste\) \{[\s\S]*?\r?\n {2}\}\r?\n/.exec(page)?.[0] ?? "";
verifier("titre livreur", bloc.includes('titre="Connexion livreur"'), true);
verifier("aucune création de compte client", bloc !== "" && !bloc.includes("/entrer"), true);
verifier("contact de l'équipe proposé", bloc.includes('href="/aide"'), true);

if (ko > 0) process.exit(1);
console.log("connexion-livreur : tout passe");
