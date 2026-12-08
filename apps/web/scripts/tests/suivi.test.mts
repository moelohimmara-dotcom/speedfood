import { ligneActivite } from "../../src/lib/suivi/regles.ts";

let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) { ko++; console.error("ÉCHEC", nom, obtenu); }
}
const u = "11111111-1111-4111-8111-111111111111";
const a = "22222222-2222-4222-8222-222222222222";
verifier("type inconnu refusé", ligneActivite(u, { type: "position", terme: "x" }), null);
verifier("recherche vide refusée", ligneActivite(u, { type: "recherche", terme: "  " }), null);
verifier("plat vu sans plat refusé", ligneActivite(u, { type: "plat_vu", restaurantId: a }), null);
verifier("champs douteux écartés", ligneActivite(u, { type: "recherche", terme: " riz ", budgetGnf: -5, quartierId: "kipe", utilisateur_id: a }),
  { utilisateur_id: u, type: "recherche", restaurant_id: null, article_id: null, terme: "riz", budget_gnf: null, quartier_id: null });
verifier("budget seul accepté", ligneActivite(u, { type: "recherche", budgetGnf: 50000 })?.budget_gnf, 50000);
verifier("terme borné", ligneActivite(u, { type: "recherche", terme: "a".repeat(300) })?.terme?.length, 100);
if (ko > 0) process.exit(1);
console.log("suivi : tout passe");
