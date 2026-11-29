/**
 * Image de l'écran de lancement Android (29/11/2026) : le symbole Speedfood sur son halo, dès le premier écran, au lieu d'un fond crème vide.
 * Cadre de 288 dp (zone d'icône du lancement Android 12+), tout le dessin tient dans le cercle de 192 dp que le système garde visible.
 * Les mêmes mesures servent à l'intro (`src/design/IntroLogo.tsx`) : le logo ne saute pas entre l'écran natif et l'intro.
 * Usage : node scripts/generer-demarrage-logo.mjs  (écrit assets/images/demarrage-logo.png, 1152 × 1152 px = 288 dp × 4).
 */
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const ECHELLE = 4, CADRE = 288, HALO_EXT = 192, HALO_INT = 150, LOGO = 140;
const ROUGE = '#8E1C1C', VAPEUR = '#D49A46', REFLET = '#F4ECDF', MANGUE = '#FFC247', ORANGE = '#FF7A1A', FOND = '#FFF6ED';
const PLUMES = [
  'M268 300 C232 256 168 214 130 156 C116 226 166 288 238 326 Z',
  'M256 338 C196 292 116 248 56 188 C52 268 128 330 228 364 Z',
  'M242 372 C178 356 112 332 62 282 C74 346 146 386 228 400 Z',
  'M230 404 C188 402 140 388 100 358 C114 398 168 418 222 422 Z',
];
const PAIN_HAUT = 'M246 360 C246 302 292 268 346 268 C402 268 446 302 446 348 Q446 362 432 362 H260 Q246 362 246 360 Z';
const PAIN_BAS = 'M168 402 H432 Q446 402 446 416 V428 Q446 456 418 456 H200 Q170 456 168 426 Z';
const REFLET_D = 'M372 292 Q394 300 406 320';
const VAPEURS = [
  'M292 228 C276 205 300 190 286 165 C276 148 292 135 290 125',
  'M322 232 C306 205 332 188 318 160 C308 140 326 128 324 118',
  'M356 226 C340 200 366 182 352 152 C344 134 360 118 366 110',
];
const px = (dp) => dp * ECHELLE;
const centre = px(CADRE / 2);
// Opacités = état final des halos de l'intro (mangue 0,18 ; orange 0,11).
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px(CADRE)}" height="${px(CADRE)}" viewBox="0 0 ${px(CADRE)} ${px(CADRE)}">
  <circle cx="${centre}" cy="${centre}" r="${px(HALO_EXT / 2)}" fill="${MANGUE}" fill-opacity="0.18"/>
  <circle cx="${centre}" cy="${centre}" r="${px(HALO_INT / 2)}" fill="${ORANGE}" fill-opacity="0.11"/>
  <g transform="translate(${centre - px(LOGO / 2)} ${centre - px(LOGO / 2)}) scale(${px(LOGO) / 512})">
    ${VAPEURS.map((d) => `<path d="${d}" stroke="${VAPEUR}" stroke-width="11" stroke-linecap="round" fill="none"/>`).join('')}
    ${PLUMES.map((d) => `<path d="${d}" fill="${ROUGE}" stroke="${FOND}" stroke-width="8" stroke-linejoin="round"/>`).join('')}
    <path d="${PAIN_BAS}" fill="${ROUGE}"/>
    <rect x="248" y="372" width="198" height="20" rx="10" fill="${ROUGE}"/>
    <path d="${PAIN_HAUT}" fill="${ROUGE}"/>
    <path d="${REFLET_D}" stroke="${REFLET}" stroke-width="10" stroke-linecap="round" fill="none"/>
  </g>
</svg>`;
const sortie = fileURLToPath(new URL('../assets/images/demarrage-logo.png', import.meta.url));
await sharp(Buffer.from(svg)).png().toFile(sortie);
console.log('écrit', sortie);
