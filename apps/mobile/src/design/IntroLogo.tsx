import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { couleurs as c, dureeMouvement, polices } from './tokens';
import { useMouvementReduit } from './mouvement';
import { Texte } from './Composants';
import { LogoAnime } from './LogoSpeedfood';
import * as SplashScreen from 'expo-splash-screen';

/** Phrase d'accroche sous le nom, à l'ouverture. */
export const ACCROCHE_INTRO = 'Vos plats préférés, près de chez vous';
/**
 * Mesures COMMUNES avec l'écran de lancement Android (`scripts/generer-demarrage-logo.mjs`, image `demarrage-logo.png`, 288 dp) :
 * cadre 288 dp centré sur l'écran, halo extérieur 192 dp, halo intérieur 150 dp, logo 140 dp. Le logo ne saute pas d'un écran à l'autre.
 */
export const CADRE_DEMARRAGE = 288;
const HALO_EXT = 192;
const HALO_INT = 150;
export const TAILLE_LOGO = 140;

/**
 * Intro à l'ouverture (révisée le 29/11/2026) : l'écran de lancement Android montre DÉJÀ le symbole sur son halo (plus d'attente sur fond crème vide).
 * L'intro reprend exactement ce dessin, à la même place : la vapeur monte une fois, le nom et l'accroche apparaissent, puis tout s'efface vers
 * l'accueil ou la visite, qui se sont chargés dessous (le catalogue continue de charger sous la recherche). Environ 1,3 s ; garde-fou 2 s.
 * Toute la ligne de temps est sur le moteur natif : elle s'efface à l'heure même si le fil JavaScript est occupé ; elle ne capte jamais les touchers.
 * Mouvement réduit : logo fixe, puis la même transition (un fondu court).
 * Retour depuis l'arrière-plan : l'intro n'est montée qu'au démarrage du processus, elle ne se rejoue donc pas.
 */
export function IntroLogo({ onTerminee }: { onTerminee(): void }) {
  const reduit = useMouvementReduit();
  const nom = useRef(new Animated.Value(reduit ? 1 : 0)).current;
  const sortie = useRef(new Animated.Value(1)).current;
  const [visible, setVisible] = useState(true);
  const fin = useRef(onTerminee); fin.current = onTerminee;
  const fait = useRef(false);
  const terminer = () => { if (fait.current) return; fait.current = true; setVisible(false); fin.current(); };

  // L'intro est montée, identique à l'écran de lancement : on retire celui-ci sans changement visible.
  useEffect(() => { void SplashScreen.hideAsync().catch(() => undefined); }, []);

  useEffect(() => {
    const d = (ms: number) => dureeMouvement(reduit, ms);
    const t = (v: Animated.Value, vers: number, ms: number, courbe: (x: number) => number) => Animated.timing(v, { toValue: vers, duration: ms, easing: courbe, useNativeDriver: true });
    const a = reduit
      // Mouvement réduit : rien ne bouge ; seul le fondu de sortie (court) mène à l'écran suivant, comme sans réduction.
      ? Animated.sequence([Animated.delay(500), t(sortie, 0, 160, Easing.linear)])
      : Animated.parallel([
          Animated.sequence([Animated.delay(d(250)), t(nom, 1, d(320), Easing.out(Easing.cubic))]),
          Animated.sequence([Animated.delay(d(950)), t(sortie, 0, d(300), Easing.in(Easing.quad))]),
        ]);
    a.start(({ finished }) => { if (finished) terminer(); });
    // Garde-fou : quoi qu'il arrive à l'animation, l'écran principal n'est jamais masqué plus de 2 s.
    const garde = setTimeout(terminer, 2000);
    return () => { clearTimeout(garde); a.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduit]);

  if (!visible) return null;
  const monte = { opacity: nom, transform: [{ translateY: nom.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] };
  return <Animated.View pointerEvents="none" style={[s.voile, { opacity: sortie }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {/* Cadre de 288 dp centré, comme l'icône de l'écran de lancement : halos à leur état final, logo à sa place. */}
    <View style={s.cadre}>
      <View style={[s.halo, { width: HALO_EXT, height: HALO_EXT, borderRadius: HALO_EXT / 2, backgroundColor: c.mangue, opacity: 0.18 }]} />
      <View style={[s.halo, { width: HALO_INT, height: HALO_INT, borderRadius: HALO_INT / 2, backgroundColor: c.orange, opacity: 0.11 }]} />
      <LogoAnime taille={TAILLE_LOGO} reduit={reduit} mode="vapeur" />
    </View>
    {/* Nom et accroche SOUS le cadre, sans le déplacer. */}
    <Animated.View style={[s.textes, monte]}>
      <Texte style={s.marque}>Speedfood</Texte>
      <Texte style={s.accroche}>{ACCROCHE_INTRO}</Texte>
    </Animated.View>
  </Animated.View>;
}

const s = StyleSheet.create({
  voile: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.fond, zIndex: 50, alignItems: 'center', justifyContent: 'center' },
  cadre: { width: CADRE_DEMARRAGE, height: CADRE_DEMARRAGE, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute' },
  textes: { position: 'absolute', top: '50%', marginTop: CADRE_DEMARRAGE / 2 - 30, alignItems: 'center', gap: 4 },
  marque: { fontFamily: polices.titre, fontSize: 32, fontWeight: '700', color: c.encre },
  accroche: { fontFamily: polices.texte, fontSize: 15, color: c.secondaire },
});
