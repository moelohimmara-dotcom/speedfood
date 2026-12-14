// Un composant du serveur qui appelle un crochet du navigateur plante à l'affichage, sans erreur de types ni de construction (fiche restaurant, 14 décembre 2026).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "src");
const fautifs = fs
  .readdirSync(src, { recursive: true })
  .map(String)
  .filter((f) => f.endsWith(".tsx"))
  .filter((f) => {
    const texte = fs.readFileSync(path.join(src, f), "utf8");
    return texte.includes("useCommandeOuverte(") && !/^\s*["']use client["']/.test(texte) && !f.endsWith("ouverture.tsx");
  });
assert.deepEqual(fautifs, [], "useCommandeOuverte() est réservé aux composants « use client » (recevoir la valeur en propriété)");
console.log("OK    aucun composant du serveur n'appelle useCommandeOuverte");
