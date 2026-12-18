/** SF-PIVOT-003 : commande en ligne coupée, le site ne doit plus proposer livraison, panier ni « commander ». */
import { readFileSync } from "node:fs";

let ko = 0;
const lire = (f: string) => readFileSync(new URL(`../../src/${f}`, import.meta.url), "utf8");
function verifier(nom: string, ok: boolean) {
  if (!ok) ko++;
  console.log(`${ok ? "OK   " : "ECHEC"} ${nom}`);
}

/** Écrans qui doivent lire l'interrupteur avant de parler de commande. */
for (const f of [
  "app/recherche/ChoixQuartierRecherche.tsx",
  "lib/site/livraison-lecture.ts",
  "components/accueil/AccueilRestaurants.tsx",
  "components/accueil/PourVous.tsx",
  "components/EnteteSite.tsx",
  "components/NavigationClient.tsx",
  "app/aide-au-choix/AideAuChoix.tsx",
  "app/compte/preferences/FormulairePreferences.tsx",
  "app/compte/adresses/page.tsx",
]) verifier(`${f} lit l'interrupteur`, /useCommandeOuverte\(\)|commandeEnLigneOuverte\(\)/.test(lire(f)));

const fiche = lire("app/restaurants/[id]/page.tsx");
verifier("fiche : minimum de commande seulement si la commande est ouverte", fiche.includes("commandeOuverte && (restaurant.minimum_commande_gnf"));
verifier("fiche : un restaurant fermé ne parle pas de commander", fiche.includes('commandeOuverte ? ", mais pas commander" : ""'));
verifier("fiche nouvelle : minimum de commande conditionné", lire("speedfood/fiche-speedfood.tsx").includes("commandeOuverte && restaurant.minimumCommande > 0"));
verifier("restaurants : compte supprimé sans « pour commander »", lire("app/restaurants/page.tsx").includes('commandeOuverte ? "commander" : "réserver"'));
verifier("alternatives : plus de panier", !lire("app/restaurants/[id]/alternatives/page.tsx").includes("votre panier"));
verifier("liste de contrôle du restaurateur : plus de « commander »", !/commander/.test(lire("components/site/ChecklistRestaurateur.tsx")));

if (ko > 0) process.exit(1);
