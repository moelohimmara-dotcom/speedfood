/**
 * Design système Take It (lot 2 de la refonte, 03/12/2026) : source unique des jetons, partagée par le site et l'application.
 * Palette « Deep Flame », polices Unbounded (titres) et Figtree (texte), logo en Montserrat ExtraBold (voir l'Artifact « Identité Take It »).
 * Règle des paires : chaque fond porte la couleur du texte posé dessus, en clair comme en sombre. Contraste AA vérifié par les tests.
 * Rien ici n'est encore branché sur les écrans en ligne : la bascule se fera au lot 4.
 */

export type Paire = { fond: string; texte: string };
export type NomTheme = 'clair' | 'sombre';

export type Theme = {
  page: Paire;          // fond de l'écran et texte courant
  surface: Paire;       // cartes, feuilles, champs
  texteDoux: string;    // texte secondaire, sur page et surface
  bordure: string;      // séparateurs décoratifs (pas d'exigence de contraste)
  bordureChamp: string; // contour des champs et cases : 3:1 au moins sur page et surface
  focus: string;        // anneau de focus : 3:1 au moins sur page et surface
  action: Paire;        // action principale, liens, sélection
  actionDouce: Paire;   // badge « vérifié », fonds de catégories, bouton secondaire
  miseEnAvant: Paire;   // or : rayons, « de garde », promotions
  flamme: Paire;        // logo, illustrations, grands titres seulement
  succes: Paire;        // contacter, ouvert, disponible
  danger: Paire;        // erreur, fermé, suppression
  desactive: Paire;     // bouton désactivé lisible
  voile: string;        // fond derrière une feuille ou une fenêtre
  succesTexte: string;  // texte vert « ouvert », « disponible » posé sur page ou surface (variante D)
  actionTexte: string;  // lien ou action en texte seul, sur page ou surface (variante D)
  creux: string;        // fond en creux : réglette du comparateur, champ de recherche, zones groupées (variante D)
};

export const themes: Record<NomTheme, Theme> = {
  clair: {
    page: { fond: '#F7F1DF', texte: '#3D1F07' },
    surface: { fond: '#FFFDF7', texte: '#3D1F07' },
    texteDoux: '#6B4A2E',
    bordure: '#E6D9B8',
    bordureChamp: '#8C6B4A',
    focus: '#9B1315',
    action: { fond: '#9B1315', texte: '#FFF8E7' },
    actionDouce: { fond: '#F6E2C6', texte: '#7A0F11' },
    miseEnAvant: { fond: '#E4A518', texte: '#3D1F07' },
    flamme: { fond: '#DB5716', texte: '#3D1F07' },
    succes: { fond: '#17805A', texte: '#FFFFFF' },
    danger: { fond: '#B23F1C', texte: '#FFFFFF' },
    desactive: { fond: '#E6D9B8', texte: '#5A3E26' },
    voile: 'rgba(61, 31, 7, 0.45)',
    succesTexte: '#136B4B',
    actionTexte: '#9B1315',
    creux: '#EFE5CC',
  },
  sombre: {
    page: { fond: '#1A0D04', texte: '#F3E9C4' },
    surface: { fond: '#2A1609', texte: '#F3E9C4' },
    texteDoux: '#CDB58F',
    bordure: '#4A2C15',
    bordureChamp: '#9C7B58',
    focus: '#E4A518',
    action: { fond: '#DB5716', texte: '#1A0D04' },
    actionDouce: { fond: '#3B200D', texte: '#F5C79A' },
    miseEnAvant: { fond: '#E4A518', texte: '#1A0D04' },
    flamme: { fond: '#DB5716', texte: '#1A0D04' },
    succes: { fond: '#4CC08F', texte: '#06140D' },
    danger: { fond: '#F08A66', texte: '#1C0904' },
    desactive: { fond: '#4A2C14', texte: '#CDB58F' },
    voile: 'rgba(0, 0, 0, 0.6)',
    succesTexte: '#4CC08F',
    actionTexte: '#F08A55',
    creux: '#3B200D',
  },
};

/** Couleurs fixes de la marque (logo, icône), identiques dans les deux thèmes. */
export const marque = { brun: '#3D1F07', rouge: '#9B1315', flamme: '#DB5716', or: '#E4A518', creme: '#EFE3AF' };

/** Familles : noms CSS sur le site, noms des fichiers chargés par expo-font dans l'application. */
export const polices = { titre: 'Unbounded', texte: 'Figtree', logo: 'Montserrat' };

/** Graisses utilisées : titres 700 (500 pour les sous-titres), texte 400, libellés 600, prix et boutons 700. */
export const graisses = { texte: 400, moyen: 500, libelle: 600, fort: 700 } as const;

/** Échelle typographique en pixels (taille, interligne), interlignes sur la grille de 4. Unbounded est large : titres courts, 2 lignes au plus. */
export const typo = {
  affiche: { taille: 32, interligne: 40 },
  titre1: { taille: 24, interligne: 32 },
  titre2: { taille: 20, interligne: 28 },
  titre3: { taille: 16, interligne: 24 },
  corps: { taille: 16, interligne: 24 },
  petit: { taille: 14, interligne: 20 },
  legende: { taille: 12, interligne: 16 },
} as const;

export const espaces = { x1: 4, x2: 8, x3: 12, x4: 16, x5: 20, x6: 24, x8: 32, x10: 40, x12: 48 } as const;
export const rayons = { s: 8, m: 12, l: 20, pilule: 999 } as const;
export const durees = { rapide: 120, base: 200, max: 300 } as const;

/** Grille de 4 px. Cible tactile minimale 44 px (WCAG 2.5.5) ; champs et boutons à 48 px ; icônes 16, 20, 24 ou 32 px. */
export const cibleMin = 44;
export const controle = 48;
export const icones = { petite: 16, normale: 20, navigation: 24, grande: 32 } as const;

/** Contraste WCAG entre deux couleurs #RRGGBB. */
export function contraste(a: string, b: string): number {
  const lum = (h: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const v = parseInt(h.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Variables CSS d'un thème, pour le site (préfixe --ti-). */
export function variablesCss(t: Theme): Record<string, string> {
  const v: Record<string, string> = {
    '--ti-texte-doux': t.texteDoux,
    '--ti-bordure': t.bordure,
    '--ti-bordure-champ': t.bordureChamp,
    '--ti-focus': t.focus,
    '--ti-voile': t.voile,
    '--ti-succes-texte': t.succesTexte,
    '--ti-action-texte': t.actionTexte,
    '--ti-creux': t.creux,
  };
  for (const cle of ['page', 'surface', 'action', 'actionDouce', 'miseEnAvant', 'flamme', 'succes', 'danger', 'desactive'] as const) {
    const nom = cle.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
    v[`--ti-${nom}`] = t[cle].fond;
    v[`--ti-sur-${nom}`] = t[cle].texte;
  }
  return v;
}
