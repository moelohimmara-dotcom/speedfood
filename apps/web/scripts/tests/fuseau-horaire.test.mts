import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Toute date affichée suit l'heure de Conakry (ou UTC pour un jour sans heure), jamais celle de l'appareil :
// sinon une commande et une réservation faites au même moment affichent des heures différentes hors de Guinée.
const src = join(process.env.SPEEDFOOD_RACINE ?? ".", "src");

/** Texte des arguments de l'appel dont la parenthèse ouvrante est à `debut`. */
function appel(texte: string, debut: number): string {
  let profondeur = 0;
  for (let i = debut; i < texte.length; i++) {
    if (texte[i] === "(") profondeur++;
    else if (texte[i] === ")" && --profondeur === 0) return texte.slice(debut, i + 1);
  }
  return texte.slice(debut);
}

const formes = [/\.toLocale(?:Date|Time)String\(/g, /new Date\([^;\n]*?\)\.toLocaleString\(/g, /Intl\.DateTimeFormat\(/g, /\.toLocaleString\((?=[^;\n]*(?:dateStyle|timeStyle))/g];
const fautes = new Set<string>();
let vues = 0;
for (const nom of readdirSync(src, { recursive: true, encoding: "utf8" })) {
  if (!/\.tsx?$/.test(nom)) continue;
  const texte = readFileSync(join(src, nom), "utf8");
  for (const forme of formes) {
    for (const m of texte.matchAll(forme)) {
      vues++;
      if (!appel(texte, m.index + m[0].length - 1).includes("timeZone")) fautes.add(`${nom.replace(/\\/g, "/")}:${texte.slice(0, m.index).split("\n").length}`);
    }
  }
}

if (vues === 0) { console.error("ÉCHEC aucune date trouvée : le test ne regarde pas les bons fichiers"); process.exit(1); }
if (fautes.size > 0) { console.error(`ÉCHEC ${fautes.size} date(s) sans fuseau :\n` + [...fautes].sort().join("\n")); process.exit(1); }
console.log("fuseau-horaire : tout passe");
