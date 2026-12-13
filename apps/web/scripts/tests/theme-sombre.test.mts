import { readFileSync } from "node:fs";
import { join } from "node:path";

// Garde-fous du thème sombre (audit SF-DM) : chaque règle ci-dessous corrige un défaut mesuré dans le navigateur.
const racine = process.env.SPEEDFOOD_RACINE ?? ".";
const lire = (f: string) => readFileSync(join(racine, f), "utf8");
const theme = lire("src/app/theme.css");
const habillage = lire("src/speedfood/speedfood.css");
const livreur = lire("src/app/livreur/ConsoleLivreur.tsx");

let ko = 0;
function verifier(nom: string, ok: boolean) { if (!ok) { ko++; console.error("ÉCHEC", nom); } }

verifier("SF-DM-001 barre latérale et tiroir des consoles restent sombres", /:is\(\.ad-barre-laterale, \.ad-tiroir\)\s*\{[^}]*--encre: #[0-9a-f]{6};[^}]*--creme: #[0-9a-f]{6};/.test(theme));
verifier("SF-DM-002 aucun accès à navigator pendant le rendu serveur", !/typeof navigator/.test(livreur) && /useSyncExternalStore/.test(livreur));
verifier("SF-DM-003 encre foncée forcée annulée sous l'habillage", /\.sf-habillage :is\([^)]*\.pub-note-pilote/.test(habillage));
verifier("SF-DM-004 contour des champs visible", /border-color: var\(--bordure-champ\)/.test(theme) && /--bordure-champ:/.test(habillage));
verifier("SF-DM-005 texte d'exemple des champs lisible", /::placeholder\s*\{[^}]*var\(--secondaire\)/.test(theme));
verifier("SF-DM-006 zone de suppression du compte suit le thème", !/\.compte-suppression \{[^}]*#fff\b/.test(lire("src/app/cadre.css")));
verifier("SF-DM-007 pastilles et quartiers : texte foncé sur action claire", /\.rc-pastille-coin[^{]*\.cmd-compteur-alerte[^{]*\.pub-quartier-0 a[^{]*\{[^}]*color: #2b211d/.test(theme));
verifier("SF-DM-008 surfaces jaunes restantes en encre foncée", /\.geo-filtre\.actif, \.commande-test-pastille, \.hub-autocollant\.a-completer/.test(theme));

verifier("SF-DM-009 en-tête mobile et tiroir des consoles lisibles", /\.ad-entete-mobile \.ad-marque-role \{[^}]*color: #2b211d/.test(theme) && /\.ad-tiroir\.ad-tiroir \.ad-marque-nom \{[^}]*var\(--creme\)/.test(theme));

verifier("SF-DM-010 un changement de l'appareil est suivi sur toutes les pages", /q\.addEventListener\('change',p\)/.test(lire("src/app/layout.tsx")));

if (ko > 0) process.exit(1);
console.log("theme-sombre : tout passe");
