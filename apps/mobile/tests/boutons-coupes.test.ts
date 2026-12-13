import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const lire = (chemin: string) => readFileSync(new URL('../src/' + chemin, import.meta.url), 'utf8');

test('SF-DM-M09 : le titre des commandes de cet appareil laisse sa place à l’icône d’actualisation', () => {
  const source = lire('connexion/CommandesAppareilReel.tsx');
  assert.match(source, /titre: \{ flexShrink: 1,/);
  assert.match(source, /ligneTitre: \{[^}]*gap: 8/);
});
