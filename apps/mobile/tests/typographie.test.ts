import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Direction typographique du 29/11/2026 : Bricolage Grotesque 700 (titres) + DM Sans 400/600/700, en familles natives à graisses fixes. */
const racine = fileURLToPath(new URL('..', import.meta.url));
const lire = (p: string) => readFileSync(join(racine, p), 'utf8');

function fichiers(d: string): string[] {
  return readdirSync(d).flatMap(n => { const q = join(d, n); return statSync(q).isDirectory() ? fichiers(q) : /\.tsx?$/.test(q) ? [q] : []; });
}

/** Étiquettes des fonctionnalités OpenType (table GSUB) d'un fichier TTF. */
function fonctionnalites(fichier: string): Set<string> {
  const b = readFileSync(fichier);
  const tables = b.readUInt16BE(4);
  for (let i = 0; i < tables; i++) {
    const o = 12 + 16 * i;
    if (b.toString('latin1', o, o + 4) !== 'GSUB') continue;
    const gsub = b.readUInt32BE(o + 8);
    const liste = gsub + b.readUInt16BE(gsub + 6);
    return new Set(Array.from({ length: b.readUInt16BE(liste) }, (_, k) => b.toString('latin1', liste + 2 + 6 * k, liste + 6 + 6 * k)));
  }
  return new Set();
}

/** Nombre de glyphes que la fonctionnalité tnum REMPLACE vraiment (substitution non identité). Copie Speedfood de DM Sans : les 10 chiffres seulement. */
function substitutionsTnum(fichier: string) {
  const b = readFileSync(fichier);
  const table = (tag: string) => { for (let i = 0; i < b.readUInt16BE(4); i++) { const o = 12 + 16 * i; if (b.toString('latin1', o, o + 4) === tag) return b.readUInt32BE(o + 8); } throw new Error(tag); };
  const g = table('GSUB'); const fl = g + b.readUInt16BE(g + 6), ll = g + b.readUInt16BE(g + 8);
  let n = 0;
  for (let i = 0; i < b.readUInt16BE(fl); i++) {
    if (b.toString('latin1', fl + 2 + 6 * i, fl + 6 + 6 * i) !== 'tnum') continue;
    const f = fl + b.readUInt16BE(fl + 6 + 6 * i);
    for (let k = 0; k < b.readUInt16BE(f + 2); k++) {
      const lo = ll + b.readUInt16BE(ll + 2 + 2 * b.readUInt16BE(f + 4 + 2 * k));
      for (let j = 0; j < b.readUInt16BE(lo + 4); j++) {
        const st = lo + b.readUInt16BE(lo + 6 + 2 * j); const cv = st + b.readUInt16BE(st + 2); const glyphes: number[] = [];
        if (b.readUInt16BE(cv) === 1) for (let x = 0; x < b.readUInt16BE(cv + 2); x++) glyphes.push(b.readUInt16BE(cv + 4 + 2 * x));
        else for (let x = 0; x < b.readUInt16BE(cv + 2); x++) for (let y = b.readUInt16BE(cv + 4 + 6 * x); y <= b.readUInt16BE(cv + 6 + 6 * x); y++) glyphes.push(y);
        glyphes.forEach((gl, x) => { const sub = b.readUInt16BE(st) === 1 ? (gl + b.readInt16BE(st + 4)) & 0xffff : b.readUInt16BE(st + 6 + 2 * x); if (sub !== gl) n++; });
      }
    }
  }
  return n;
}

test('jetons : Bricolage pour les titres, DM Sans pour le reste ; plus de Manrope', () => {
  assert.match(lire('src/design/tokens.ts'), /export const polices = \{ titre: 'Bricolage', texte: 'DMSans' \};/);
  const tout = fichiers(join(racine, 'src')).concat(fichiers(join(racine, 'controle-livreur')), fichiers(join(racine, 'controle-reservation'))).map(f => readFileSync(f, 'utf8')).join('\n');
  assert.doesNotMatch(tout, /Manrope|manrope\.ttf/);
  assert.doesNotMatch(tout, /fontWeight: ?'800'/, 'aucune graisse 800 : la plus forte embarquée est 700');
});

test('Android : familles natives déclarées avec une graisse par fichier, fichiers statiques présents, licences jointes', () => {
  const config = JSON.parse(lire('app.json'));
  const plug = config.expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-font');
  assert.ok(plug, 'plugin expo-font déclaré');
  const familles = Object.fromEntries(plug[1].android.fonts.map((f: { fontFamily: string; fontDefinitions: { path: string; weight: number }[] }) => [f.fontFamily, f.fontDefinitions]));
  assert.deepEqual(familles.DMSans.map((d: { weight: number }) => d.weight), [400, 600, 700]);
  assert.deepEqual(familles.Bricolage.map((d: { weight: number }) => d.weight), [700]);
  for (const d of [...familles.DMSans, ...familles.Bricolage]) assert.ok(existsSync(join(racine, d.path)), d.path);
  assert.ok(existsSync(join(racine, 'assets/fonts/OFL-dm-sans.txt')) && existsSync(join(racine, 'assets/fonts/OFL-bricolage-grotesque.txt')));
  // Les fichiers DM Sans viennent des auteurs (googlefonts/dm-fonts) : ils contiennent les chiffres à largeur fixe (tnum), que demandent les montants du panier.
  for (const d of familles.DMSans) assert.ok(fonctionnalites(join(racine, d.path)).has('tnum'), `${d.path} : chiffres à largeur fixe (tnum) absents`);
  // Copie corrigée : tnum ne touche que les 10 chiffres. D'origine, il élargit aussi espace, point, virgule, deux-points et point-virgule (« Sous-total  : 33 500  GNF »).
  for (const d of familles.DMSans) assert.equal(substitutionsTnum(join(racine, d.path)), 10, `${d.path} : tnum doit ne changer que les chiffres`);
  // Sur Android, un chargement à l'exécution écraserait la famille native par une seule graisse.
  assert.match(lire('src/app/_layout.tsx'), /useFonts\(Platform\.OS === 'web' \? \{[^}]*\} : \{\}\)/);
});

test('hiérarchie : titres 26 à 30, texte courant 16, boutons 16 en 700, montants du panier à chiffres fixes', () => {
  const comp = lire('src/design/Composants.tsx');
  assert.match(comp, /titre: \{ fontFamily: polices\.titre, fontWeight: '700', fontSize: 28, lineHeight: 34/);
  assert.match(comp, /texte: \{ fontFamily: polices\.texte, color: c\.encre, fontSize: 16, lineHeight: 24 \}/);
  assert.match(comp, /fontWeight: '700', fontSize: 16, lineHeight: 22, textAlign: 'center'/);
  for (const f of fichiers(join(racine, 'src'))) {
    for (const m of readFileSync(f, 'utf8').matchAll(/titre: ?\{ ?fontFamily: ?polices\.titre[^}]*?fontSize: ?(\d+)/g)) {
      assert.ok(Number(m[1]) <= 30, `${f} : titre de ${m[1]} au-delà de 30`);
    }
  }
  assert.match(lire('src/catalogue/CommandeReelle.tsx'), /total: \{ fontFamily: polices\.texte, fontWeight: '700'[^}]*fontVariant: \['tabular-nums'\]/);
  assert.match(lire('src/catalogue/PanierReelVue.tsx'), /prix:\{[^}]*fontVariant:\['tabular-nums'\]/);
  assert.match(lire('src/accueil/AccueilPremierLancement.tsx'), /texte: \{ fontFamily: polices\.texte, fontWeight: '400', fontSize: 16, lineHeight: 24/);
});
