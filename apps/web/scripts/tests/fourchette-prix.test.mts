import { fourchettePrix, type OffrePourFourchette } from "../../src/lib/menu/fourchette-prix";

/** Fourchette de prix du comparateur (lot C4) : seulement le plat demandé, jamais les voisins ni les suggestions larges. */

let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) {
    ko++;
    console.log(`ECHEC ${nom}\n   obtenu : ${JSON.stringify(obtenu)}\n   attendu: ${JSON.stringify(attendu)}`);
  } else {
    console.log(`OK    ${nom}`);
  }
}

const o = (prix: number, resto: string, niveau: OffrePourFourchette["niveau"] = "exact", voisin = false): OffrePourFourchette => ({ niveau, voisin, article: { prixGnf: prix }, restaurant: { id: resto } });

verifier("aucune offre", fourchettePrix([]), null);
verifier("bornes, nombre de prix et d'adresses", fourchettePrix([o(40000, "a"), o(55000, "b"), o(50000, "a"), o(35000, "c", "proche")]), { minGnf: 35000, maxGnf: 55000, nbPrix: 4, nbAdresses: 3 });
verifier("voisins et suggestions larges écartés", fourchettePrix([o(40000, "a"), o(5000, "b", "similaire"), o(90000, "c", "exact", true)]), { minGnf: 40000, maxGnf: 40000, nbPrix: 1, nbAdresses: 1 });
verifier("seulement des voisins : rien", fourchettePrix([o(5000, "b", "similaire"), o(90000, "c", "exact", true)]), null);
verifier("prix nul ou non entier écarté", fourchettePrix([o(0, "a"), o(12.5, "b"), o(20000, "c")]), { minGnf: 20000, maxGnf: 20000, nbPrix: 1, nbAdresses: 1 });

if (ko > 0) {
  console.log(`\n${ko} échec(s).`);
  process.exit(1);
}
console.log("\nFourchette de prix vérifiée.");
