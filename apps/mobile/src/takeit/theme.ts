import { createContext, useContext } from 'react';
import { Platform, type TextStyle } from 'react-native';
import { themes, typo, type Theme } from '../../../../packages/shared/src/takeit/design.ts';
import { useCouleurs } from '../design/theme';

/**
 * Thème Take It de l'application (lot 2). Suit le réglage d'apparence déjà gardé sur l'appareil (clair, sombre, système) ;
 * un sous-arbre peut forcer un thème (vitrine) avec ThemeTakeItForce, sans toucher au réglage.
 */
export const ThemeTakeItForce = createContext<Theme | null>(null);
export function useTakeIt(): Theme {
  const sombre = useCouleurs().sombre;
  return useContext(ThemeTakeItForce) ?? themes[sombre ? 'sombre' : 'clair'];
}

type Famille = 'titre' | 'texte';
type Poids = 400 | 500 | 600 | 700;
/**
 * Police par rôle et graisse. Android : familles natives à graisses fixes (plugin expo-font, app.json), `fontWeight` choisit le fichier.
 * Ailleurs (aperçu web) : un nom par graisse, chargé par useFonts (POLICES_TAKEIT).
 */
export function police(famille: Famille, poids: Poids): TextStyle {
  const nom = famille === 'titre' ? 'Unbounded' : 'Figtree';
  return Platform.OS === 'android' ? { fontFamily: nom, fontWeight: String(poids) as TextStyle['fontWeight'] } : { fontFamily: `${nom}-${poids}` };
}

/** Fichiers à charger hors Android (useFonts). */
export const POLICES_TAKEIT = {
  'Unbounded-500': require('../../assets/fonts/unbounded_500.ttf'),
  'Unbounded-700': require('../../assets/fonts/unbounded_700.ttf'),
  'Figtree-400': require('../../assets/fonts/figtree_400.ttf'),
  'Figtree-500': require('../../assets/fonts/figtree_500.ttf'),
  'Figtree-600': require('../../assets/fonts/figtree_600.ttf'),
  'Figtree-700': require('../../assets/fonts/figtree_700.ttf'),
};

/** Styles de texte de l'échelle partagée (taille et interligne sur la grille de 4). */
const t = (s: { taille: number; interligne: number }): TextStyle => ({ fontSize: s.taille, lineHeight: s.interligne, includeFontPadding: false });
export const textes = {
  affiche: { ...t(typo.affiche), ...police('titre', 700), letterSpacing: -0.3 },
  titre1: { ...t(typo.titre1), ...police('titre', 700), letterSpacing: -0.24 },
  titre2: { ...t(typo.titre2), ...police('titre', 700), letterSpacing: -0.2 },
  titre3: { ...t(typo.titre3), ...police('titre', 500) },
  corps: { ...t(typo.corps), ...police('texte', 400) },
  petit: { ...t(typo.petit), ...police('texte', 400) },
  legende: { ...t(typo.legende), ...police('texte', 400) },
} satisfies Record<string, TextStyle>;
