/**
 * Pièces élémentaires des illustrations Speedfood (assiettes, aliments, tables, personnes, objets). Chaque fonction rend un fragment SVG.
 * Les couleurs sont des RÔLES (`$trait`, `$surface`, …) remplacés au rendu : un seul dessin, deux thèmes.
 * Règles : contour de 3 arrondi sur les objets, aplats sans dégradé, une ombre portée au sol, un halo organique derrière la scène.
 * Dessins originaux du dépôt : aucune ressource externe.
 */
const f = (n: number) => Math.round(n * 10) / 10;

export const p = (d: string, fill = 'none', plus = '') => `<path d="${d}" fill="${fill}"${plus}/>`;
export const c = (cx: number, cy: number, r: number, fill = 'none', plus = '') => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${fill}"${plus}/>`;
export const e = (cx: number, cy: number, rx: number, ry: number, fill: string, plus = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"${plus}/>`;
export const r = (x: number, y: number, w: number, h: number, rx: number, fill: string, plus = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"${plus}/>`;
export const sans = ' stroke="none"';
export const fin = ' stroke-width="2"';
/** Trait posé directement sur le fond (vapeur, sol, rayons) : il change de couleur avec le thème, pas les contours d'objets. */
export const libre = ' stroke="$ligne"';
/** Groupe déplacé et mis à l'échelle ; le contour garde sa famille. */
export const a = (x: number, y: number, corps: string, k = 1) => `<g transform="translate(${f(x)} ${f(y)})${k === 1 ? '' : ` scale(${k})`}">${corps}</g>`;

/* Décor */
export const halo = () => p('M34 46C54 12 112 6 150 22s70 44 58 82-52 62-104 56-82-22-86-56 0-36 16-58z', '$fond', sans);
export const sol = (cx = 120, cy = 160, rx = 84) => e(cx, cy, rx, 7, '$ombre', sans);
export const vapeur = (x: number, y: number) => p(`M${x} ${y}q-7-8 0-16t0-16M${x + 16} ${y}q-7-8 0-16t0-16`, 'none', libre);
export const eclat = (x: number, y: number, fill = '$mangue') => p(`M${x} ${y - 9}l3 6 6 3-6 3-3 6-3-6-6-3 6-3z`, fill, fin);

/* Aliments, vus de dessus, centrés en (0,0), rayon utile 22 */
export type Mets = 'riz' | 'arachide' | 'feuilles' | 'rizGras' | 'poulet' | 'poisson' | 'attieke' | 'alloco' | 'fonio' | 'brochettes' | 'crudites' | 'vide';
export function mets(quoi: Mets): string {
  const grains = (xs: [number, number][], stroke: string) => p(xs.map(([x, y]) => `M${x} ${y}l4 1`).join(''), 'none', ` stroke="${stroke}" stroke-width="2"`);
  switch (quoi) {
    case 'riz': return p('M-20 4c0-14 9-22 20-22s20 8 20 22c-10 12-30 12-40 0z', '$riz', fin) + grains([[-10, -6], [2, -10], [8, 0], [-4, 3]], '$bois');
    case 'arachide': return c(0, 0, 21, '$orange', fin) + p('M-20 0C-18-14-8-21 2-21-6-8-4 8 6 20-8 24-18 14-20 0z', '$riz', fin) + c(9, -5, 6, '$brun', fin) + c(11, 9, 4, '$action', fin);
    case 'feuilles': return c(0, 0, 21, '$vert', fin) + p('M-20 0C-18-14-8-21 2-21-6-8-4 8 6 20-8 24-18 14-20 0z', '$riz', fin) + p('M4-6q7-8 13-2-5 8-13 2zM8 10q9-4 11 4-8 5-11-4z', '$vertClair', fin) + c(9, 3, 3, '$action', sans);
    case 'rizGras': return p('M-21 3c0-14 9-22 21-22S21-11 21 3c-10 14-32 14-42 0z', '$orange', fin) + grains([[-12, -5], [-1, -11], [9, -6], [2, 2], [-9, 7]], '$mangue') + c(10, 6, 4, '$vert', sans) + c(-4, -2, 3, '$action', sans);
    case 'poulet': return p('M-17 6c-5-15 9-27 22-20 9 5 8 17-2 23-6 4-9 3-14 5s-5-3-6-8z', '$brun') + p('M7-11l9-8', 'none', ' stroke="$surface" stroke-width="6"') + c(16, -19, 3.5, '$surface', fin) + p('M-10-5l12 12M-3-11l11 11', 'none', ' stroke="$orange" stroke-width="3"') + c(9, 14, 4, '$vert', sans);
    case 'poisson': return p('M-22 0c9-15 29-16 38-2l9-8-3 11 3 11-10-7C6 17-13 15-22 0z', '$bois') + c(-13, -2, 2.4, '$trait', sans) + p('M-3-9q5 9 0 18M7-8q4 8 0 16', 'none', fin) + p('M-10 15q10 6 22 0', 'none', ' stroke="$vert" stroke-width="3"');
    case 'attieke': return p('M-21 5c2-16 12-23 22-22s19 9 20 22c-12 11-30 11-42 0z', '$surface', fin) + p([[-12, -3], [-4, -10], [5, -7], [11, 1], [-7, 5], [3, 4], [-1, -2]].map(([x, y]) => `M${x} ${y}h.5`).join(''), 'none', ' stroke="$mangue" stroke-width="4"') + c(14, 9, 5, '$action', fin);
    case 'alloco': return [[-10, -8], [8, -10], [-3, 4], [13, 5], [-13, 11]].map(([x, y]) => e(x, y, 9, 6, '$mangue', ` transform="rotate(-25 ${x} ${y})"${fin}`) + e(x, y, 4, 2, '$orange', ` transform="rotate(-25 ${x} ${y})"${sans}`)).join('');
    case 'fonio': return p('M-20 5c3-15 11-22 20-22s17 7 20 22c-10 11-30 11-40 0z', '$mangue', fin) + p([[-11, -2], [-3, -9], [7, -5], [2, 3], [-8, 6], [12, 4]].map(([x, y]) => `M${x} ${y}h.5`).join(''), 'none', ' stroke="$brun" stroke-width="3"') + c(12, -9, 4, '$vert', fin);
    case 'brochettes': return [-9, 9].map(y => p(`M-24 ${y}h48`, 'none', fin) + [-14, -3, 8].map((x, i) => r(x, y - 6, 10, 12, 3, i === 1 ? '$orange' : '$brun', fin)).join('')).join('');
    case 'crudites': return p('M-19 3q2-20 21-18-1 16-21 18zM0 14q18-4 20-22-18 0-20 22z', '$vert', fin) + c(-4, 8, 7, '$action', fin) + c(8, -10, 5, '$mangue', fin);
    default: return '';
  }
}
/** Assiette vue de dessus. */
export const assiette = (x: number, y: number, rayon: number, quoi: Mets = 'vide') =>
  c(x, y, rayon, '$surface') + c(x, y, rayon * 0.76, 'none', ` stroke="$ombre" stroke-width="2"`) + (quoi === 'vide' ? '' : a(x, y, mets(quoi), Math.round((rayon / 31) * 100) / 100));

/* Récipients et couverts */
/** Bol vu de côté, centré en x, posé à y. */
export const bol = (x: number, y: number, contenu = '$riz', couleur = '$action') =>
  p(`M${x - 34} ${y - 30}c4-20 20-26 34-26s30 6 34 26z`, contenu) + p(`M${x - 40} ${y - 30}h80c0 20-18 30-40 30s-40-10-40-30z`, couleur) + p(`M${x - 30} ${y - 16}q30 10 60 0`, 'none', ' stroke="$surface" stroke-width="3"');
export const verre = (x: number, y: number, jus = '$action') =>
  p(`M${x - 17} ${y - 58}h34l-5 58h-24z`, '$surface') + p(`M${x - 14} ${y - 40}h28l-3 36h-22z`, jus, fin) + p(`M${x + 2} ${y - 40}l10-30h12`, 'none', libre) + c(x - 17, y - 56, 10, '$mangue', fin);
export const tasse = (x: number, y: number) =>
  p(`M${x - 22} ${y - 34}h44v16c0 10-9 18-22 18s-22-8-22-18z`, '$surface') + p(`M${x + 22} ${y - 28}c14-2 14 18-3 16`, 'none', libre) + p(`M${x - 18} ${y - 28}h36`, 'none', ' stroke="$brun" stroke-width="5"');
export const fourchette = (x: number, y: number) => p(`M${x} ${y}v44M${x - 8} ${y - 2}v12c0 10 16 10 16 0v-12M${x} ${y - 2}v12`, 'none', libre);
export const couteau = (x: number, y: number) => p(`M${x} ${y + 44}V${y - 2}c11 6 11 22 0 26`, 'none', libre);
export const cloche = (x: number, y: number) => c(x, y - 46, 6, '$mangue') + p(`M${x - 46} ${y}a46 42 0 0 1 92 0z`, '$surface') + p(`M${x - 32} ${y - 12}q4-20 22-26`, 'none', ' stroke="$ombre" stroke-width="3"') + r(x - 54, y, 108, 8, 4, '$action');
export const marmite = (x: number, y: number, couleur = '$action') =>
  p(`M${x - 34} ${y - 40}h68v24c0 10-8 16-18 16h-32c-10 0-18-6-18-16z`, couleur) + r(x - 40, y - 48, 80, 9, 4, '$brun') + c(x, y - 54, 5, '$mangue') + p(`M${x - 34} ${y - 30}h-10M${x + 34} ${y - 30}h10`, 'none', libre);

/* Lieux et mobilier */
export const facade = (x: number, y: number, store = '$action', porte = '$brun') =>
  r(x, y + 16, 68, 54, 4, '$surface') + p(`M${x - 4} ${y + 18}l8-18h60l8 18z`, store) + p(`M${x - 4} ${y + 18}q9 12 19 0 9 12 19 0 9 12 19 0 9 12 19 0`, store) + r(x + 42, y + 40, 18, 30, 3, porte) + r(x + 9, y + 40, 24, 18, 3, '$mangue') + c(x + 46, y + 56, 1.8, '$surface', sans);
export const table = (x: number, y: number, w = 90) => r(x - w / 2, y, w, 9, 4, '$bois') + p(`M${x - w / 2 + 12} ${y + 9}v32M${x + w / 2 - 12} ${y + 9}v32`, 'none', libre);
export const chaise = (x: number, y: number, sens: 1 | -1 = 1) => p(`M${x} ${y - 34}v36h${sens * 24}M${x} ${y + 2}v26M${x + sens * 24} ${y + 2}v26`, 'none', ' stroke="$action" stroke-width="5"');

/* Personnes : buste, trois carnations, plusieurs coiffures. (x, y) = centre du visage. */
export type Coiffure = 'court' | 'tresses' | 'foulard' | 'afro' | 'chauve';
export function personne(x: number, y: number, peau: 1 | 2 | 3, coiffure: Coiffure, habit = '$action'): string {
  const teint = `$peau${peau}`;
  const derriere = coiffure === 'afro' ? c(x, y - 5, 22, '$cheveux') : coiffure === 'tresses' ? p(`M${x - 16} ${y - 6}q-6 18-1 32h8V${y}zM${x + 16} ${y - 6}q6 18 1 32h-8V${y}z`, '$cheveux', fin) : '';
  const devant = coiffure === 'foulard' ? p(`M${x - 17} ${y - 3}c-2-22 14-24 22-22s16 8 12 22c-10-9-24-9-34 0z`, '$mangue') + p(`M${x + 8} ${y - 23}q10-10 14 2-6 2-10 4z`, '$mangue', fin)
    : coiffure === 'chauve' ? '' : p(`M${x - 15} ${y - 4}c-2-18 32-18 30 0-6-8-22-6-30 0z`, '$cheveux', fin);
  return derriere + p(`M${x - 26} ${y + 46}c0-20 12-26 26-26s26 6 26 26z`, habit) + c(x, y, 16, teint) + devant
    + p(`M${x - 6} ${y - 1}h.5M${x + 6} ${y - 1}h.5`, 'none', ' stroke="$cheveux" stroke-width="3.5"') + p(`M${x - 5} ${y + 6}q5 5 10 0`, 'none', ' stroke="$cheveux" stroke-width="2"');
}

/* Objets */
export const loupe = (x: number, y: number, rayon = 26) => c(x, y, rayon, 'none', ' stroke="$ligne" stroke-width="7"') + p(`M${f(x + rayon * 0.72)} ${f(y + rayon * 0.72)}l20 20`, 'none', ' stroke="$action" stroke-width="10"');
export const repere = (x: number, y: number, couleur = '$action') => p(`M${x} ${y}c-4-8-24-24-24-42a24 24 0 0 1 48 0c0 18-20 34-24 42z`, couleur) + c(x, y - 42, 10, '$surface', fin);
export const etiquette = (x: number, y: number, couleur = '$mangue') => p(`M${x - 30} ${y}l16-18h42a5 5 0 0 1 5 5v26a5 5 0 0 1-5 5h-42z`, couleur) + c(x - 16, y, 4, '$surface', fin) + p(`M${x - 2} ${y - 5}h24M${x - 2} ${y + 6}h16`, 'none', fin);
export const piece = (x: number, y: number, rayon = 14) => c(x, y, rayon, '$mangue') + c(x, y, rayon * 0.6, 'none', fin) + p(`M${x} ${f(y - rayon * 0.3)}v${f(rayon * 0.6)}`, 'none', fin);
export const calendrier = (x: number, y: number, marque: 'jour' | 'coche' | 'croix' = 'jour') =>
  r(x, y, 74, 66, 10, '$surface') + p(`M${x} ${y + 20}v-10a10 10 0 0 1 10-10h54a10 10 0 0 1 10 10v10z`, '$action') + p(`M${x + 20} ${y - 6}v14M${x + 54} ${y - 6}v14`, 'none', libre)
  + (marque === 'coche' ? c(x + 37, y + 43, 15, '$vert') + p(`M${x + 29} ${y + 43}l6 6 11-12`, 'none', ' stroke="$surface" stroke-width="4"')
    : marque === 'croix' ? c(x + 37, y + 43, 15, '$orange') + p(`M${x + 31} ${y + 37}l12 12M${x + 43} ${y + 37}l-12 12`, 'none', ' stroke="$surface" stroke-width="4"')
    : [0, 1, 2, 3, 4, 5].map(i => r(x + 10 + (i % 3) * 20, y + 28 + Math.floor(i / 3) * 17, 13, 11, 3, i === 4 ? '$mangue' : '$fond', sans)).join(''));
export const horloge = (x: number, y: number, rayon = 30) => c(x, y, rayon, '$surface') + p(`M${x} ${f(y - rayon * 0.62)}V${y}l${f(rayon * 0.45)} ${f(rayon * 0.3)}`, 'none') + p(`M${x} ${y - rayon + 4}v5M${x} ${y + rayon - 9}v5M${x - rayon + 4} ${y}h5M${x + rayon - 9} ${y}h5`, 'none', fin);
export const coche = (x: number, y: number, rayon = 18) => c(x, y, rayon, '$vert') + p(`M${f(x - rayon * 0.45)} ${y}l${f(rayon * 0.32)} ${f(rayon * 0.34)} ${f(rayon * 0.62)} ${f(-rayon * 0.68)}`, 'none', ' stroke="$surface" stroke-width="4"');
export const coeur = (x: number, y: number, k = 1, couleur = '$action') => a(x, y, p('M0 20C-30 2-24-20-10-20c6 0 9 4 10 7 1-3 4-7 10-7 14 0 20 22-10 40z', couleur), k);
export const etoile = (x: number, y: number, k = 1, couleur = '$mangue') => a(x, y, p('M0-18l5.3 11 12 1.7-8.7 8.4 2 12-10.6-5.7-10.6 5.7 2-12-8.7-8.4 12-1.7z', couleur), k);
export const cloche2 = (x: number, y: number) => p(`M${x - 28} ${y + 20}c8-6 8-14 8-24 0-28 40-28 40 0 0 10 0 18 8 24z`, '$mangue') + c(x, y - 27, 5, '$action') + p(`M${x - 7} ${y + 26}a7 6 0 0 0 14 0`, 'none', libre);
export const toque = (x: number, y: number) => p(`M${x - 24} ${y}c-18-4-16-32 6-30 4-18 32-18 36 0 22-2 24 26 6 30z`, '$surface') + r(x - 24, y, 48, 18, 4, '$surface') + p(`M${x - 8} ${y + 2}v8M${x + 8} ${y + 2}v8`, 'none', fin);
export const carte = (x: number, y: number) => p(`M${x} ${y + 8}l34-12 34 12 34-12v70l-34 12-34-12-34 12z`, '$surface') + p(`M${x + 34} ${y - 4}v70M${x + 68} ${y + 8}v70`, 'none', fin) + p(`M${x + 8} ${y + 54}q18-30 40-12t44-20`, 'none', ' stroke="$orange" stroke-width="3" stroke-dasharray="5 6"');
export const recu = (x: number, y: number) => p(`M${x} ${y}h60v86l-10-7-10 7-10-7-10 7-10-7-10 7z`, '$surface') + p(`M${x + 12} ${y + 18}h36M${x + 12} ${y + 32}h36M${x + 12} ${y + 46}h22`, 'none', fin) + p(`M${x + 12} ${y + 62}h36`, 'none', ' stroke="$action" stroke-width="4"');
export const telephone = (x: number, y: number) => r(x, y, 58, 100, 11, '$surface') + p(`M${x + 20} ${y + 9}h18`, 'none', fin) + r(x + 7, y + 17, 44, 68, 5, '$fond', sans);
export const barres = (x: number, y: number) => [['$mangue', 26], ['$orange', 44], ['$action', 66]].map(([couleur, h], i) => r(x + i * 26, y - (h as number), 18, h as number, 4, couleur as string)).join('');
