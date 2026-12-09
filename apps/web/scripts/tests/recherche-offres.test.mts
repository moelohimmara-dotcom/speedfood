import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Recherche par article sur le site (29/11/2026) : tout le catalogue, quartier = repère, arrivée sur le plat, état dans l'adresse. */
let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) { ko++; console.log(`ECHEC ${nom}\n   obtenu : ${JSON.stringify(obtenu)}\n   attendu: ${JSON.stringify(attendu)}`); }
  else console.log(`OK    ${nom}`);
}
const racine = process.env.SPEEDFOOD_RACINE ?? join(import.meta.dirname, "..", "..");
const lire = (chemin: string) => readFileSync(join(racine, chemin), "utf8");
const offres = lire("src/lib/decouverte/offres.ts");
verifier("le catalogue de la recherche n'est jamais filtré par quartier", offres.includes("await lireCatalogue({})"), true);
const page = lire("src/app/recherche/page.tsx");
verifier("le quartier sert de repère (livraison, distance), pas de filtre implicite", /chercherOffres\(q, catalogue, \{ tri, filtres, repere, origine, maintenant(, profil)?(, personnes)? \}\)/.test(page), true);
verifier("« Voir toutes les offres » retire seulement le filtre bloquant", page.includes("[filtreVersParam[resultat.filtresBloquants[0]"), true);
verifier("une offre ouvre le plat dans le menu", page.includes("?retour=${retour}#plat-${o.article.id}`}") && page.includes("href={`/restaurants/${o.restaurant.id}?retour="), true);
verifier("la fiche revient aux résultats avec la recherche restaurée", lire("src/app/restaurants/[id]/page.tsx").includes("Retour aux résultats") && page.includes("<DefilementRecherche key={page} />"), true);
verifier("la distance dit son origine réelle (centre du quartier), jamais « de vous » sur le site", page.includes('{ type: "quartier", nom: quartier.nom }') && !page.includes('type: "position"'), true);
verifier("titre et champ demandés", page.includes("Qu&apos;est-ce que vous cherchez ?") && page.includes("<ChampRechercheArticle") && lire("src/components/site/ChampRechercheArticle.tsx").includes('placeholder="Un plat, une boisson, un produit…"'), true);
const fiche = lire("src/app/restaurants/[id]/page.tsx");
verifier("la fiche amène le plat ciblé à l'écran", fiche.includes("<DefilerVersPlat />"), true);
const accueil = lire("src/components/accueil/AccueilAccroche.tsx");
verifier("l'accueil commence par la recherche d'article", accueil.indexOf('action="/recherche"') > 0 && accueil.indexOf('action="/recherche"') < accueil.indexOf("<RechercheLocalite"), true);
const panier = lire("src/app/panier/page.tsx");
verifier("panier : sous-total et action avant les accompagnements", panier.indexOf("panier-recapitulatif") < panier.indexOf("<ComplementsPanier"), true);
verifier("panier : « Ajouter un autre plat chez … » et « Parcourir les restaurants »", panier.includes("Ajouter un autre plat chez") && panier.includes("Parcourir les restaurants"), true);
if (ko > 0) { console.log(`\n${ko} échec(s)`); process.exit(1); }
console.log("\nRecherche par article : tous les contrôles passent.");
