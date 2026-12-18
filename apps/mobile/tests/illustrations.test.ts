import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ILLUSTRATIONS, PALETTES, dessiner, illustrationDeCategorie, type NomIllustration } from '../../../packages/shared/src/illustrations/catalogue.ts';
import { CATEGORIES_PLATS } from '../../../packages/shared/src/site/categories-plats.ts';

test('la bibliothèque couvre les huit familles, sans identifiant ni nom en double', () => {
  const noms = Object.keys(ILLUSTRATIONS);
  assert.ok(noms.length >= 96, `${noms.length} illustrations`);
  assert.equal(new Set(Object.values(ILLUSTRATIONS).map(i => i.titre)).size, noms.length);
  assert.equal(new Set(Object.values(ILLUSTRATIONS).map(i => i.corps)).size, noms.length, 'aucun dessin recopié');
  assert.equal(new Set(Object.values(ILLUSTRATIONS).map(i => i.famille)).size, 8);
});

test('SVG sûr et léger : aucun script, événement, lien, identifiant, filtre ni texte ; 15 Ko au plus', () => {
  for (const nom of Object.keys(ILLUSTRATIONS) as NomIllustration[]) {
    for (const theme of ['clair', 'sombre'] as const) {
      const xml = dessiner(nom, PALETTES[theme]);
      assert.ok(xml.startsWith('<svg ') && xml.endsWith('</svg>'), nom);
      assert.doesNotMatch(xml, /<script|<image|<text|<filter|Gradient|href=|\son[a-z]+=|\sid=|url\(|\$|undefined|NaN/i, nom);
      assert.ok(Buffer.byteLength(xml) <= 15 * 1024, `${nom} : ${Buffer.byteLength(xml)} octets`);
    }
  }
});

test('balises équilibrées', () => {
  for (const nom of Object.keys(ILLUSTRATIONS) as NomIllustration[]) {
    const xml = dessiner(nom, PALETTES.clair);
    const ouvertes = (xml.match(/<g[\s>]/g) ?? []).length;
    assert.equal(ouvertes, (xml.match(/<\/g>/g) ?? []).length, nom);
  }
});

test('le thème sombre est conçu à part (mêmes rôles, autres valeurs), et le site reprend les deux palettes', () => {
  assert.deepEqual(Object.keys(PALETTES.sombre), Object.keys(PALETTES.clair));
  assert.notEqual(PALETTES.sombre.fond, PALETTES.clair.fond);
  assert.notEqual(PALETTES.sombre.ligne, PALETTES.clair.ligne);
  const css = readFileSync(new URL('../../web/src/app/dessins.css', import.meta.url), 'utf8');
  const [clair, sombre] = css.split(':root[data-theme="sombre"]');
  for (const [role, valeur] of Object.entries(PALETTES.clair)) assert.ok(clair.includes(`--ds-${role}: ${valeur};`), `clair ${role}`);
  for (const [role, valeur] of Object.entries(PALETTES.sombre)) assert.ok(sombre.includes(`--ds-${role}: ${valeur};`), `sombre ${role}`);
});

test('chaque catégorie de plats du produit a son dessin', () => {
  for (const k of CATEGORIES_PLATS) assert.ok(ILLUSTRATIONS[illustrationDeCategorie(k.cle)], k.cle);
});

test('« integree » dit vrai : chaque dessin ainsi classé est affiché par un écran (ou par la grille des catégories)', () => {
  const lireDossier = (d: string): string => readdirSync(d, { withFileTypes: true }).map(e => e.isDirectory() ? lireDossier(d + '/' + e.name) : /\.tsx?$/.test(e.name) ? readFileSync(d + '/' + e.name, 'utf8') : '').join('\n');
  const code = lireDossier(fileURLToPath(new URL('../src', import.meta.url))) + lireDossier(fileURLToPath(new URL('../../web/src', import.meta.url)));
  const categories = new Set(CATEGORIES_PLATS.map(k => illustrationDeCategorie(k.cle)));
  for (const [nom, i] of Object.entries(ILLUSTRATIONS)) assert.equal(i.usage === 'integree', categories.has(nom as NomIllustration) || new RegExp(`['"]${nom}['"]`).test(code), nom);
});

const APPS = new URL(import.meta.url.replace(/mobile\/tests\/[^/]+$/, ''));
test('les écrans vides du compte montrent leur dessin, sur le site et dans l’application', () => {
  const lire = (f: string) => readFileSync(fileURLToPath(new URL(f, APPS)), 'utf8');
  for (const [fichier, nom] of [
    ['web/src/app/compte/favoris/page.tsx', 'aucunFavori'],
    ['web/src/app/compte/adresses/page.tsx', 'enregistrerAdresse'],
    ['web/src/app/compte/avis/page.tsx', 'donnerAvis'],
    ['mobile/src/connexion/EspaceClientReel.tsx', 'aucunFavori'],
    ['mobile/src/connexion/EspaceClientReel.tsx', 'enregistrerAdresse'],
    ['mobile/src/connexion/EspaceClientReel.tsx', 'donnerAvis'],
    ['mobile/src/connexion/HistoriqueReel.tsx', 'aucunHistorique'],
  ] as const) assert.match(lire(fichier), new RegExp('<Dessin nom="' + nom + '"'), fichier + ' : ' + nom);
  assert.match(lire('web/src/app/compte/avis/page.tsx'), /commandeEnLigneOuverte\(\)/, 'les avis ne renvoient pas vers la commande quand elle est coupée');
});
