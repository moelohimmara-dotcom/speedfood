import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

// Audit du mode sombre (SF-DM-M01 à M05) : un écran qui importe les couleurs claires fixes reste clair quand le thème est sombre.
const racine = fileURLToPath(new URL('../src/', import.meta.url));
// Dessins de marque et écrans du démonstrateur non montés : leurs couleurs restent fixes, volontairement.
const exclus = /^(accueil\/Illustrations|design\/(IntroLogo|LogoSpeedfood|IllustrationPlat|IllustrationSujet|CarteRestaurant)|etat\/Application|app\/)/;

test('aucun écran monté ne garde les couleurs claires fixes', () => {
  const fixes = readdirSync(racine, { recursive: true, encoding: 'utf8' })
    .map(f => f.replaceAll('\\', '/'))
    .filter(f => f.endsWith('.tsx') && !exclus.test(f))
    .filter(f => /import \{[^}]*\bcouleurs\b[^}]*\} from '[./]*(design\/)?tokens'/.test(readFileSync(racine + f, 'utf8')));
  assert.deepEqual(fixes, []);
});
