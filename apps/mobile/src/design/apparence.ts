/**
 * Apparence de l'application (Paramètres de l'application, 29/11/2026) : logique PURE, sans React ni React Native.
 *
 * Quatre modes dans un seul sélecteur : Clair, Sombre, Système (suit Android) et Personnalisé (base claire ou sombre + couleur d'accent).
 * Les couleurs sont centralisées PAR USAGE (fond, surface, texte, bordure, action principale, succès, avertissement, erreur) ; les anciens
 * noms des jetons (`couleurs` de tokens.ts) restent les mêmes clés, pour que la migration des écrans se fasse sans renommer chaque style.
 * Chaque palette est contrôlée par les tests (contrastes WCAG AA) : aucune combinaison proposée ne rend un texte illisible.
 */
export type ModeApparence = 'clair' | 'sombre' | 'systeme' | 'personnalise';
export type BaseApparence = 'clair' | 'sombre';
export type Accent = 'rouge' | 'mangue' | 'feuille' | 'lagune';

export interface PreferenceApparence { mode: ModeApparence; base: BaseApparence; accent: Accent }
export const PREFERENCE_PAR_DEFAUT: PreferenceApparence = { mode: 'clair', base: 'clair', accent: 'rouge' };

/** Clés d'usage. `surAction` : texte et icônes posés sur l'action principale (blanc sur rouge en clair, encre sombre sur accent clair en sombre). */
export interface Palette {
  id: string; sombre: boolean;
  fond: string; surface: string; surfaceAlt: string; encre: string; secondaire: string; bordure: string; contour: string; champBordure: string;
  action: string; surAction: string; actionTeinte: string; actionTeinteTexte: string;
  rouge: string; orange: string; mangue: string;
  succes: string; succesFond: string; avertissement: string; avertissementFond: string; danger: string; dangerFond: string;
  desactiveFond: string; desactiveTexte: string;
}

export const LIBELLES_MODES: Record<ModeApparence, string> = { clair: 'Clair', sombre: 'Sombre', systeme: 'Système', personnalise: 'Personnalisé' };
export const AIDES_MODES: Record<ModeApparence, string> = {
  clair: 'Fond crème, partout dans l’application.',
  sombre: 'Fond sombre, plus doux le soir.',
  systeme: 'Suit le réglage d’Android, et change avec lui.',
  personnalise: 'Votre base et votre couleur d’accent.',
};
export const LIBELLES_ACCENTS: Record<Accent, string> = { rouge: 'Rouge Speedfood', mangue: 'Mangue', feuille: 'Feuille', lagune: 'Lagune' };
export const ACCENTS: readonly Accent[] = ['rouge', 'mangue', 'feuille', 'lagune'];
/** Icône de chaque mode, comme le bouton Thème du site : soleil, lune, téléphone (suit Android), palette. */
export const ICONES_MODES = { clair: 'soleil', sombre: 'lune', systeme: 'telephoneAppareil', personnalise: 'palette' } as const satisfies Record<ModeApparence, string>;
export const MODES: readonly ModeApparence[] = ['clair', 'sombre', 'systeme', 'personnalise'];

const CLAIR = {
  fond: '#FFF6ED', surface: '#FFFEFC', surfaceAlt: '#FFFAF3', encre: '#2B211D', secondaire: '#75695F', bordure: '#E9DCD2', contour: '#CDBFB3', champBordure: '#80746A',
  rouge: '#D9362B', orange: '#FF7A1A', mangue: '#FFC247',
  succes: '#2E7D32', succesFond: '#E7F4E8', avertissement: '#8A4B00', avertissementFond: '#FDF0DE', danger: '#C62828', dangerFond: '#FBEAEA',
  desactiveFond: '#E9DCD2', desactiveTexte: '#4A4039',
};
const SOMBRE = {
  fond: '#17110E', surface: '#221A16', surfaceAlt: '#2A211C', encre: '#F7EFE8', secondaire: '#C2B5AA', bordure: '#3A2F29', contour: '#5C4D44', champBordure: '#A09084',
  rouge: '#FF7A6E', orange: '#FF9A4D', mangue: '#4D3B14',
  succes: '#8FD694', succesFond: '#1E3320', avertissement: '#FFC27A', avertissementFond: '#3A2A12', danger: '#FF8A80', dangerFond: '#3D1C1A',
  desactiveFond: '#3A2F29', desactiveTexte: '#D6CBC2',
};
/** Accent par base : action, texte posé dessus, fond teinté et texte sur ce fond teinté. */
const ACCENTS_PAR_BASE: Record<BaseApparence, Record<Accent, Pick<Palette, 'action' | 'surAction' | 'actionTeinte' | 'actionTeinteTexte'>>> = {
  clair: {
    rouge: { action: '#B82A20', surAction: '#FFFEFC', actionTeinte: '#FBE6E2', actionTeinteTexte: '#8E1F17' },
    mangue: { action: '#9A4A00', surAction: '#FFFEFC', actionTeinte: '#FCEBD7', actionTeinteTexte: '#7A3A00' },
    feuille: { action: '#2D6A30', surAction: '#FFFEFC', actionTeinte: '#E3F1E3', actionTeinteTexte: '#1F4D22' },
    lagune: { action: '#1F5F8B', surAction: '#FFFEFC', actionTeinte: '#E1EEF7', actionTeinteTexte: '#164A6E' },
  },
  sombre: {
    rouge: { action: '#FF8A7D', surAction: '#17110E', actionTeinte: '#3D201C', actionTeinteTexte: '#FFB4AA' },
    mangue: { action: '#FFB05C', surAction: '#17110E', actionTeinte: '#3A2812', actionTeinteTexte: '#FFC98F' },
    feuille: { action: '#8FD694', surAction: '#17110E', actionTeinte: '#1E3320', actionTeinteTexte: '#B5E6B8' },
    lagune: { action: '#8CC3F2', surAction: '#17110E', actionTeinte: '#16293A', actionTeinteTexte: '#B8DAF7' },
  },
};

export function palette(base: BaseApparence, accent: Accent): Palette {
  return { id: base + ':' + accent, sombre: base === 'sombre', ...(base === 'sombre' ? SOMBRE : CLAIR), ...ACCENTS_PAR_BASE[base][accent] };
}

/** Base et accent réellement appliqués. `systemeSombre` : ce qu'Android annonce (`null` = inconnu → clair). */
export function resoudre(p: PreferenceApparence, systemeSombre: boolean | null): { base: BaseApparence; accent: Accent } {
  if (p.mode === 'clair') return { base: 'clair', accent: 'rouge' };
  if (p.mode === 'sombre') return { base: 'sombre', accent: 'rouge' };
  if (p.mode === 'systeme') return { base: systemeSombre ? 'sombre' : 'clair', accent: 'rouge' };
  return { base: p.base, accent: p.accent };
}
export const paletteDe = (p: PreferenceApparence, systemeSombre: boolean | null): Palette => { const r = resoudre(p, systemeSombre); return palette(r.base, r.accent); };

/** Lecture tolérante du stockage : toute valeur illisible ou inconnue redonne la préférence par défaut (jamais d'écran cassé). */
export function lirePreference(texte: string | null | undefined): PreferenceApparence {
  if (!texte) return PREFERENCE_PAR_DEFAUT;
  try {
    const o = JSON.parse(texte) as Record<string, unknown>;
    const mode = MODES.includes(o.mode as ModeApparence) ? o.mode as ModeApparence : PREFERENCE_PAR_DEFAUT.mode;
    const base = o.base === 'sombre' ? 'sombre' : 'clair';
    const accent = ACCENTS.includes(o.accent as Accent) ? o.accent as Accent : 'rouge';
    return { mode, base, accent };
  } catch { return PREFERENCE_PAR_DEFAUT; }
}
export const ecrirePreference = (p: PreferenceApparence): string => JSON.stringify({ mode: p.mode, base: p.base, accent: p.accent });
export const CLE_APPARENCE = 'apparence_v1';

/** Contraste WCAG 2.x entre deux couleurs #RRGGBB. */
export function contraste(a: string, b: string): number {
  const lum = (h: string) => {
    const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
/** Couples texte/fond que l'interface utilise réellement : tous doivent atteindre 4,5:1 (texte courant), le contour des champs 3:1. */
export function couplesAControler(p: Palette): { nom: string; texte: string; fond: string; minimum: number }[] {
  return [
    { nom: 'encre/fond', texte: p.encre, fond: p.fond, minimum: 4.5 },
    { nom: 'encre/surface', texte: p.encre, fond: p.surface, minimum: 4.5 },
    { nom: 'secondaire/fond', texte: p.secondaire, fond: p.fond, minimum: 4.5 },
    { nom: 'secondaire/surface', texte: p.secondaire, fond: p.surface, minimum: 4.5 },
    { nom: 'surAction/action', texte: p.surAction, fond: p.action, minimum: 4.5 },
    { nom: 'action/surface', texte: p.action, fond: p.surface, minimum: 4.5 },
    { nom: 'action/fond', texte: p.action, fond: p.fond, minimum: 4.5 },
    { nom: 'actionTeinteTexte/actionTeinte', texte: p.actionTeinteTexte, fond: p.actionTeinte, minimum: 4.5 },
    { nom: 'succes/succesFond', texte: p.succes, fond: p.succesFond, minimum: 4.5 },
    { nom: 'avertissement/avertissementFond', texte: p.avertissement, fond: p.avertissementFond, minimum: 4.5 },
    { nom: 'danger/dangerFond', texte: p.danger, fond: p.dangerFond, minimum: 4.5 },
    { nom: 'danger/surface', texte: p.danger, fond: p.surface, minimum: 4.5 },
    { nom: 'desactiveTexte/desactiveFond', texte: p.desactiveTexte, fond: p.desactiveFond, minimum: 4.5 },
    { nom: 'encre/mangue', texte: p.encre, fond: p.mangue, minimum: 4.5 },
    { nom: 'champBordure/surface', texte: p.champBordure, fond: p.surface, minimum: 3 },
  ];
}
