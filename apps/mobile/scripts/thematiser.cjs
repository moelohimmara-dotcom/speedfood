// Conversion d'un fichier d'écran au thème à chaud (29/11/2026). Usage : node scripts/thematiser.cjs <fichier.tsx>...
// 1. `const X = StyleSheet.create({...})` devient `const useX = feuille(c => ({...}))` : le corps ne change pas, `c` est la palette.
// 2. Chaque fonction composant de premier niveau (nom en majuscule) qui lit `X.` ou `c.` reçoit en tête `const X = useX();` et/ou
//    `const c = useCouleurs();`. Elle se redessine donc à chaque changement d'apparence, sans être démontée.
// 3. L'import `couleurs as c` est retiré s'il ne sert plus au niveau du module ; l'import du thème est ajouté.
// Les cas particuliers (fonctions utilitaires de module qui lisent `c`, couleurs codées en dur) restent à reprendre à la main : le script les liste.
const fs = require('fs');
const path = require('path');

function sauterChaine(s, i) {
  const q = s[i]; i++;
  while (i < s.length) {
    if (s[i] === '\\') { i += 2; continue; }
    if (q === '`' && s[i] === '$' && s[i + 1] === '{') { i = apparier(s, i + 1) + 1; continue; }
    if (s[i] === q) return i + 1;
    i++;
  }
  return i;
}
/** Indice de la fermeture qui correspond à l'ouvrante en `i` ({, ( ou [), en sautant chaînes et commentaires. */
function apparier(s, i) {
  const ouvre = s[i], ferme = { '{': '}', '(': ')', '[': ']' }[ouvre];
  let n = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === '"' || ch === "'" || ch === '`') { i = sauterChaine(s, i); continue; }
    if (ch === '/' && s[i + 1] === '/') { i = s.indexOf('\n', i); if (i < 0) return s.length; continue; }
    if (ch === '/' && s[i + 1] === '*') { i = s.indexOf('*/', i) + 2; continue; }
    if (ch === ouvre) n++;
    else if (ch === ferme) { n--; if (n === 0) return i; }
    i++;
  }
  throw new Error('non apparié');
}

function convertir(fichier) {
  let s = fs.readFileSync(fichier, 'utf8').replace(/\r\n/g, '\n');
  const feuilles = [];
  // 1. feuilles
  const re = /const (\w+)\s*=\s*StyleSheet\.create\(\{/g;
  let m;
  while ((m = re.exec(s))) {
    const nom = m[1];
    const debutObjet = m.index + m[0].length - 1;
    const finObjet = apparier(s, debutObjet);
    if (s[finObjet + 1] !== ')') throw new Error(fichier + ' : ' + nom + ' mal fermé');
    const hook = 'use' + nom[0].toUpperCase() + nom.slice(1) + 'Theme';
    s = s.slice(0, m.index) + `const ${hook} = feuille(c => (` + s.slice(debutObjet, finObjet + 1) + '))' + s.slice(finObjet + 2);
    feuilles.push({ nom, hook });
    re.lastIndex = m.index + 10;
  }
  // 2. composants de premier niveau
  const fonctions = /(^|\n)(export (?:default )?)?function ([A-Z]\w*)\s*(<[^>]*>)?\(/g;
  const insertions = [];
  while ((m = fonctions.exec(s))) {
    const debutParams = m.index + m[0].length - 1;
    const finParams = apparier(s, debutParams);
    let j = finParams + 1;
    // type de retour éventuel `: X` jusqu'à l'accolade du corps
    while (j < s.length && s[j] !== '{') j++;
    if (s.slice(finParams + 1, j).includes('=>')) continue;
    const finCorps = apparier(s, j);
    const corps = s.slice(j, finCorps);
    const lignes = [];
    for (const f of feuilles) if (new RegExp('\\b' + f.nom + '\\.').test(corps) || new RegExp('\\b' + f.nom + '\\b').test(corps)) lignes.push(`const ${f.nom} = ${f.hook}();`);
    if (/(?<![\w.])c\.\w/.test(corps)) lignes.push('const c = useCouleurs();');
    if (lignes.length) insertions.push({ pos: j + 1, texte: ' ' + lignes.join(' ') });
  }
  for (const ins of insertions.sort((a, b) => b.pos - a.pos)) s = s.slice(0, ins.pos) + ins.texte + s.slice(ins.pos);
  // 3. imports
  const relatif = path.relative(path.dirname(fichier), path.join(__dirname, '..', 'src', 'design', 'theme')).replace(/\\/g, '/');
  const cheminTheme = relatif.startsWith('.') ? relatif : './' + relatif;
  const besoins = [feuilles.length ? 'feuille' : null, /const c = useCouleurs\(\)/.test(s) ? 'useCouleurs' : null].filter(Boolean);
  if (besoins.length && !s.includes(`from '${cheminTheme}'`)) {
    const dernierImport = [...s.matchAll(/^import .*;$/gm)].pop();
    const pos = dernierImport.index + dernierImport[0].length;
    s = s.slice(0, pos) + `\nimport { ${besoins.join(', ')} } from '${cheminTheme}';` + s.slice(pos);
  }
  // `couleurs as c` encore lu hors des composants ?
  const sansComposants = s.replace(/const c = useCouleurs\(\);/g, '');
  const restes = [];
  // repère les usages de c. hors des corps de composants convertis (approximation : fonctions en minuscule de premier niveau)
  const utilitaires = /(^|\n)(?:export )?function ([a-z]\w*)\s*\(/g;
  while ((m = utilitaires.exec(s))) {
    const p = m.index + m[0].length - 1; const fp = apparier(s, p); let j = fp + 1; while (s[j] !== '{') j++;
    const corps = s.slice(j, apparier(s, j));
    if (/(?<![\w.])c\.\w/.test(corps)) restes.push('fonction ' + m[2] + ' lit c');
  }
  const durs = [...s.matchAll(/'#[0-9A-Fa-f]{3,8}'/g)].map(x => x[0]);
  if (durs.length) restes.push('couleurs en dur : ' + [...new Set(durs)].join(' '));
  if (!restes.some(r => r.startsWith('fonction'))) {
    s = s.replace(/import \{ couleurs as c, /, 'import { ').replace(/import \{ couleurs as c \} from '[^']+';\n/, '').replace(/, couleurs as c\b/, '');
  }
  void sansComposants;
  fs.writeFileSync(fichier, s);
  console.log(fichier, '| feuilles', feuilles.map(f => f.nom).join(',') || '-', '| composants', insertions.length, restes.length ? '| À REPRENDRE : ' + restes.join(' ; ') : '');
}
for (const f of process.argv.slice(2)) convertir(f);
