import { cleFormat, libelleFormat, proposerFormat, validerFormat } from "../../src/lib/menu/formats-plats";

/** Formats de plats (lot C4b) : déclarés par l'établissement, proposés d'après le nom sans jamais être imposés. */

let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) {
    ko++;
    console.log(`ECHEC ${nom}\n   obtenu : ${JSON.stringify(obtenu)}\n   attendu: ${JSON.stringify(attendu)}`);
  } else {
    console.log(`OK    ${nom}`);
  }
}

verifier("validation : vide = pas de format", validerFormat("", ""), { ok: true, format: null, quantite: null });
verifier("validation : demi sans quantité", validerFormat("demi", "500"), { ok: true, format: "demi", quantite: null });
verifier("validation : poids avec grammes", validerFormat("poids", " 500 "), { ok: true, format: "poids", quantite: 500 });
verifier("validation : poids sans quantité refusé", validerFormat("poids", "").ok, false);
verifier("validation : quantité non entière ou nulle refusée", [validerFormat("volume", "12.5").ok, validerFormat("volume", "0").ok, validerFormat("volume", "-3").ok], [false, false, false]);
verifier("validation : format inconnu refusé", validerFormat("geant", "").ok, false);

verifier("clé : même format = même clé, quantité comprise", [cleFormat("demi", null), cleFormat("poids", 500), cleFormat("poids", 250)], ["demi", "poids:500", "poids:250"]);
verifier("clé : incohérent ou absent = hors comparaison", [cleFormat(null, null), cleFormat("poids", null), cleFormat("demi", 3), cleFormat("autre", null)], [null, null, null, null]);
verifier("libellés", [libelleFormat("piece", null), libelleFormat("poids", 500), libelleFormat("volume", 50), libelleFormat(null, null), libelleFormat("poids", null)], ["pièce", "500 g", "50 cl", null, null]);

const p = (nom: string, desc = "") => proposerFormat(nom, desc);
verifier("proposition : demi poulet, 1/2 poulet", [p("Demi poulet braisé"), p("Poulet braisé 1/2")], [{ format: "demi", quantite: null }, { format: "demi", quantite: null }]);
verifier("proposition : poids et volume", [p("Dibi 500 g"), p("Dibi", "1,5 kg"), p("Bissap 50 cl"), p("Eau 1,5 L")], [{ format: "poids", quantite: 500 }, { format: "poids", quantite: 1500 }, { format: "volume", quantite: 50 }, { format: "volume", quantite: 150 }]);
verifier("proposition : entier, familial, portion, pièce", [p("Poulet entier")?.format, p("Riz gras familial")?.format, p("Riz sauce portion")?.format, p("Chawarma poulet")?.format], ["entier", "familial", "portion", "piece"]);
verifier("proposition : rien de sûr = rien", [p("Riz sauce arachide"), p("Poulet braisé")], [null, null]);

if (ko > 0) {
  console.log(`\n${ko} échec(s).`);
  process.exit(1);
}
console.log("\nFormats de plats vérifiés.");
