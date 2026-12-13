import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ecranCommande } from "../../src/lib/commande/ecran-commande.ts";

let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) { ko++; console.error("ÉCHEC", nom, obtenu); }
}
verifier("avant la lecture du panier", ecranCommande({ pret: false, panierVide: true, envoyee: false }), "chargement");
verifier("panier vide sans envoi", ecranCommande({ pret: true, panierVide: true, envoyee: false }), "vide");
verifier("panier rempli", ecranCommande({ pret: true, panierVide: false, envoyee: false }), "formulaire");
// Le panier est vidé dès l'envoi réussi, avant que la page de suivi soit chargée : jamais « panier vide » à ce moment.
verifier("commande envoyée, panier déjà vidé", ecranCommande({ pret: true, panierVide: true, envoyee: true }), "envoyee");

// Le formulaire signale l'envoi AVANT de vider le panier.
const formulaire = readFileSync(join(process.env.SPEEDFOOD_RACINE ?? ".", "src/app/commande/FormulaireCommande.tsx"), "utf8");
verifier("envoi signalé avant de vider le panier", /onEnvoyee\(resultat\.jeton\);\s*viderPanier\(\);/.test(formulaire), true);

if (ko > 0) process.exit(1);
console.log("ecran-commande : tout passe");
