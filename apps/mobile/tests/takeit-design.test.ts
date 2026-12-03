import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contraste, themes, variablesCss } from '../../../packages/shared/src/takeit/design.ts';

const paires = ['page', 'surface', 'action', 'actionDouce', 'miseEnAvant', 'succes', 'danger', 'desactive'] as const;

for (const [nom, t] of Object.entries(themes)) {
  test(`Take It ${nom} : chaque paire fond / texte atteint AA (4,5:1)`, () => {
    for (const p of paires) assert.ok(contraste(t[p].fond, t[p].texte) >= 4.5, `${p} ${contraste(t[p].fond, t[p].texte).toFixed(2)}`);
    for (const fond of [t.page.fond, t.surface.fond]) assert.ok(contraste(t.texteDoux, fond) >= 4.5, 'texte doux');
  });

  test(`Take It ${nom} : flamme réservée aux grands textes (3:1), contours et focus à 3:1`, () => {
    assert.ok(contraste(t.flamme.fond, t.flamme.texte) >= 3);
    for (const fond of [t.page.fond, t.surface.fond]) {
      assert.ok(contraste(t.bordureChamp, fond) >= 3, 'contour de champ');
      assert.ok(contraste(t.focus, fond) >= 3, 'focus');
      assert.ok(contraste(t.action.fond, fond) >= 3, 'bouton principal visible sur le fond');
    }
  });
}

test('Take It : les deux thèmes déclarent les mêmes variables CSS', () => {
  assert.deepEqual(Object.keys(variablesCss(themes.clair)).sort(), Object.keys(variablesCss(themes.sombre)).sort());
  assert.equal(variablesCss(themes.clair)['--ti-sur-action-douce'], '#7A0F11');
});

test('Take It : espacements, rayons et interlignes sur la grille de 4, tailles de texte de 12 px au moins', async () => {
  const d = await import('../../../packages/shared/src/takeit/design.ts');
  for (const v of [...Object.values(d.espaces), d.rayons.s, d.rayons.m, d.rayons.l, d.cibleMin, d.controle, ...Object.values(d.icones)]) assert.equal(v % 4, 0, String(v));
  for (const [nom, t] of Object.entries(d.typo)) { assert.equal(t.interligne % 4, 0, nom); assert.ok(t.taille >= 12 && t.interligne >= t.taille * 1.2, nom); }
});
