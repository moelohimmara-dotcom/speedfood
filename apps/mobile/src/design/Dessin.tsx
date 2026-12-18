import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { ILLUSTRATIONS, PALETTES, dessiner, type NomIllustration } from '../../../../packages/shared/src/illustrations/catalogue.ts';
import { useCouleurs } from './theme';

/** Illustration de la bibliothèque partagée. Décorative : le titre et le texte de l'écran disent l'information. Thème clair ou sombre selon l'apparence. */
export function Dessin({ nom, largeur = 180 }: { nom: NomIllustration; largeur?: number }) {
  const theme = useCouleurs().sombre ? 'sombre' : 'clair';
  const hauteur = ILLUSTRATIONS[nom].viewBox === '0 0 96 96' ? largeur : largeur * 0.75;
  return <View style={[st.cadre, { width: largeur, height: hauteur }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <SvgXml xml={dessiner(nom, PALETTES[theme])} width="100%" height="100%" />
  </View>;
}
const st = StyleSheet.create({ cadre: { alignSelf: 'center' } });
