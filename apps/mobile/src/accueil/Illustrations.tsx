import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { couleurs as c, polices } from '../design/tokens';
import { useMouvementReduit } from '../design/mouvement';
import type { SceneAccueil } from './parcours-accueil';

/**
 * Illustrations animées du parcours d'accueil : dessins vectoriels aux couleurs de Speedfood, animés par couches (Animated, pilote natif).
 * Décoratives : cachées aux lecteurs d'écran (le titre et le texte de l'écran disent tout). En mouvement réduit : dessin immobile, état final.
 */
const L = 280;
const H = 220;

/** Valeur animée en boucle (0 → 1), ou figée à 1 en mouvement réduit. `retard` décale le départ, `pause` attend entre deux tours. */
function useBoucle(duree: number, retard = 0, pause = 0, aller_retour = false) {
  const reduit = useMouvementReduit();
  const v = useRef(new Animated.Value(reduit ? 1 : 0)).current;
  useEffect(() => {
    if (reduit) { v.setValue(1); return; }
    v.setValue(0);
    const pas = [Animated.timing(v, { toValue: 1, duration: duree, easing: Easing.inOut(Easing.cubic), useNativeDriver: true })];
    if (aller_retour) pas.push(Animated.timing(v, { toValue: 0, duration: duree, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }));
    if (pause > 0) pas.push(Animated.delay(pause));
    const boucle = Animated.sequence([Animated.delay(retard), Animated.loop(Animated.sequence(pas))]);
    boucle.start();
    return () => boucle.stop();
  }, [reduit, v, duree, retard, pause, aller_retour]);
  return v;
}

/** Valeur animée une fois (0 → 1) avec un léger rebond, ou à 1 en mouvement réduit. */
function useEntree(retard: number, duree = 520) {
  const reduit = useMouvementReduit();
  const v = useRef(new Animated.Value(reduit ? 1 : 0)).current;
  useEffect(() => {
    if (reduit) { v.setValue(1); return; }
    v.setValue(0);
    const a = Animated.sequence([Animated.delay(retard), Animated.spring(v, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true })]);
    a.start();
    return () => a.stop();
  }, [reduit, v, retard, duree]);
  return v;
}

function Couche({ x, y, l, h, style, children }: { x: number; y: number; l: number; h: number; style?: object; children: React.ReactNode }) {
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x, top: y, width: l, height: h }, style]}>{children}</Animated.View>;
}

/** Petit texte d'un dessin : il ne grossit pas avec les réglages du téléphone (le dessin garde ses proportions ; le titre et le texte de l'écran, eux, grossissent). */
function Mot({ style, children }: { style: object | object[]; children: React.ReactNode }) {
  return <Text allowFontScaling={false} numberOfLines={1} style={style}>{children}</Text>;
}

/** Assiette vue de dessus : poulet braisé, riz et crudités. */
function Assiette({ taille = 56 }: { taille?: number }) {
  return <Svg width={taille} height={taille} viewBox="0 0 60 60">
    <Circle cx={30} cy={30} r={29} fill={c.surface} stroke={c.bordure} strokeWidth={2} />
    <Circle cx={30} cy={30} r={21} fill="none" stroke={c.bordure} strokeWidth={1.5} />
    <Path d="M17 33c-3-10 6-18 14-14 6 3 6 10 1 14-4 4-13 5-15 0z" fill={c.orange} />
    <Path d="M31 20l8-7" stroke={c.encre} strokeWidth={3.5} strokeLinecap="round" />
    <Circle cx={39} cy={35} r={9} fill={c.mangue} />
    <Circle cx={26} cy={43} r={4} fill={c.succes} /><Circle cx={34} cy={45} r={3} fill={c.rouge} />
  </Svg>;
}

const glisse = (v: Animated.Value, d = 30) => ({ opacity: v, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [d, 0] }) }] });
const monte = (v: Animated.Value, d = 18) => ({ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [d, 0] }) }] });
const surgit = (v: Animated.Value) => ({ opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] });

/** 1. Trouver puis réserver : « poulet braisé » est tapé, deux tables le proposent, chacune avec « Réserver ». */
function SceneRecherche() {
  const saisie = useEntree(120); const o1 = useEntree(520); const o2 = useEntree(820);
  const offre = (nom: string, lieu: string, prix: string) => <View style={st.offre}>
    <Assiette taille={46} />
    <View style={st.offreCorps}><Mot style={st.offreNom}>{nom}</Mot><Mot style={st.offreLieu}>{lieu}</Mot><Mot style={st.offrePrix}>{prix}</Mot></View>
    <View style={st.bouton}><Mot style={st.boutonTexte}>Réserver</Mot></View>
  </View>;
  return <>
    <Couche x={10} y={6} l={L - 20} h={44} style={{ opacity: saisie }}>
      <View style={st.barre}><Svg width={18} height={18} viewBox="0 0 24 24"><Circle cx={10} cy={10} r={7} stroke={c.secondaire} strokeWidth={2.5} fill="none" /><Path d="M15 15l6 6" stroke={c.secondaire} strokeWidth={2.5} strokeLinecap="round" /></Svg><Mot style={st.barreTexte}>poulet braisé</Mot></View>
    </Couche>
    <Couche x={4} y={62} l={L - 8} h={72} style={glisse(o1)}>{offre('Poulet braisé', 'Kipé · près de vous', '40 000 GNF')}</Couche>
    <Couche x={4} y={142} l={L - 8} h={72} style={glisse(o2, 50)}>{offre('Poulet entier', 'Kaloum · plus loin', '75 000 GNF')}</Couche>
  </>;
}

/** 2. Réserver : l'heure et le nombre de personnes, puis le restaurant confirme. */
function SceneReservation() {
  const carte = useEntree(120); const heure = useEntree(520); const ok = useEntree(1100);
  const puce = (texte: string, choisie = false) => <View style={[st.puce, choisie && st.puceChoisie]}><Mot style={[st.puceTexte, choisie && st.puceTexteChoisi]}>{texte}</Mot></View>;
  return <>
    <Couche x={16} y={4} l={248} h={172} style={monte(carte)}>
      <View style={st.carte}>
        <Mot style={st.carteTitre}>Réserver une table</Mot>
        <View style={st.rangee}>{puce('Ven.')}{puce('Sam.', true)}{puce('Dim.')}</View>
        <Animated.View style={[st.rangee, surgit(heure)]}>{puce('12:30')}{puce('19:00', true)}{puce('20:30')}</Animated.View>
        <View style={st.personnes}>
          <View style={st.pas}><Mot style={st.pasTexte}>−</Mot></View><Mot style={st.nombre}>2 personnes</Mot><View style={st.pas}><Mot style={st.pasTexte}>+</Mot></View>
        </View>
      </View>
    </Couche>
    <Couche x={34} y={164} l={212} h={46} style={surgit(ok)}>
      <View style={st.confirme}>
        <Svg width={22} height={22} viewBox="0 0 24 24"><Circle cx={12} cy={12} r={11} fill={c.surface} /><Path d="M6.5 12.5l3.5 3.5 7.5-8" stroke={c.succes} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
        <Mot style={st.confirmeTexte}>Table confirmée</Mot>
      </View>
    </Couche>
  </>;
}

/** 3. Les plats choisis à l'avance attendent sur la table (vue de dessus) ; on paie au restaurant. */
function ScenePlats() {
  const table = useEntree(100); const a1 = useEntree(460); const a2 = useEntree(720); const mot = useEntree(1080);
  return <>
    <Couche x={40} y={0} l={200} h={172} style={surgit(table)}>
      <Svg width={200} height={172} viewBox="0 0 200 172">
        <Rect x={66} y={0} width={68} height={24} rx={11} fill={c.action} /><Rect x={66} y={148} width={68} height={24} rx={11} fill={c.action} />
        <Circle cx={100} cy={86} r={70} fill={c.mangue} />
        <Circle cx={100} cy={86} r={61} fill={c.surface} opacity={0.35} />
        {[46, 126].map(y => <G key={y}>
          <Path d={`M58 ${y - 14}v28M53 ${y - 14}v8a5 5 0 0 0 10 0v-8`} stroke={c.encre} strokeWidth={2.5} strokeLinecap="round" fill="none" />
          <Path d={`M142 ${y + 14}v-28c7 4 7 15 0 17`} stroke={c.encre} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </G>)}
        <Circle cx={44} cy={86} r={9} fill={c.surface} stroke={c.encre} strokeWidth={2} /><Circle cx={44} cy={86} r={4} fill={c.rouge} />
        <Circle cx={156} cy={86} r={9} fill={c.surface} stroke={c.encre} strokeWidth={2} /><Circle cx={156} cy={86} r={4} fill={c.rouge} />
      </Svg>
    </Couche>
    <Couche x={112} y={18} l={56} h={56} style={monte(a1, -26)}><Assiette /></Couche>
    <Couche x={112} y={98} l={56} h={56} style={monte(a2, 26)}><Assiette /></Couche>
    <Couche x={16} y={176} l={248} h={42} style={monte(mot)}>
      <View style={st.note}><Mot style={st.noteTitre}>Vos plats prêts à 19:00</Mot><Mot style={st.noteTexte}>Vous payez au restaurant</Mot></View>
    </Couche>
  </>;
}

/** 4. Entrée dans Speedfood : le restaurant est ouvert, une table est réservée ; la toque accueille aussi les restaurateurs. */
function SceneEntree() {
  const facade = useEntree(120); const toque = useEntree(420); const panneau = useEntree(760);
  const flotte = useBoucle(1600, 1100, 0, true);
  return <>
    <Couche x={30} y={56} l={220} h={162} style={surgit(facade)}>
      <Svg width={220} height={162} viewBox="0 0 220 162">
        <Rect x={12} y={34} width={196} height={122} rx={10} fill={c.surface} stroke={c.bordure} strokeWidth={2} />
        <Path d="M4 38l18-34h176l18 34z" fill={c.action} />
        <Path d="M4 38c9 13 26 13 35 0 9 13 26 13 35 0 9 13 26 13 35 0 9 13 26 13 35 0 9 13 26 13 35 0 9 13 26 13 37 0" fill={c.rouge} />
        <Rect x={28} y={68} width={104} height={70} rx={8} fill={c.mangue} opacity={0.35} />
        <Path d="M56 112h48M80 112v24M66 136h28" stroke={c.encre} strokeWidth={4} strokeLinecap="round" />
        <Path d="M46 96v24h12v16M46 120v16M114 96v24h-12v16M114 120v16" stroke={c.action} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Rect x={146} y={68} width={46} height={88} rx={6} fill={c.encre} />
        <Circle cx={156} cy={114} r={3.5} fill={c.mangue} />
        <Path d="M2 156h216" stroke={c.encre} strokeWidth={4} strokeLinecap="round" />
      </Svg>
    </Couche>
    <Couche x={82} y={142} l={56} h={24} style={surgit(panneau)}><View style={st.reserve}><Mot style={st.reserveTexte}>Réservé</Mot></View></Couche>
    <Couche x={110} y={0} l={60} h={54} style={{ opacity: toque, transform: [{ translateY: Animated.add(toque.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }), flotte.interpolate({ inputRange: [0, 1], outputRange: [0, -5] })) }] }}>
      <Svg width={60} height={54} viewBox="0 0 72 66">
        <Path d="M14 40a16 16 0 0 1 8-30 18 18 0 0 1 28 0 16 16 0 0 1 8 30z" fill={c.surface} stroke={c.encre} strokeWidth={3} />
        <Rect x={16} y={40} width={40} height={20} rx={4} fill={c.surface} stroke={c.encre} strokeWidth={3} />
      </Svg>
    </Couche>
  </>;
}

export function IllustrationAccueil({ scene }: { scene: SceneAccueil }) {
  return <View style={st.cadre} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {scene === 'recherche' && <SceneRecherche />}
    {scene === 'reservation' && <SceneReservation />}
    {scene === 'plats' && <ScenePlats />}
    {scene === 'entree' && <SceneEntree />}
  </View>;
}

const st = StyleSheet.create({
  cadre: { width: L, height: H, alignSelf: 'center' },
  barre: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1.5, borderColor: c.contour, backgroundColor: c.surface },
  barreTexte: { fontFamily: polices.texte, fontSize: 15, color: c.encre },
  offre: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.bordure },
  offreCorps: { flex: 1, gap: 1 },
  offreNom: { fontFamily: polices.texte, fontSize: 14, fontWeight: '700', color: c.encre },
  offreLieu: { fontFamily: polices.texte, fontSize: 11.5, color: c.encre },
  offrePrix: { fontFamily: polices.texte, fontSize: 12, fontWeight: '700', color: c.encre },
  bouton: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, backgroundColor: c.action },
  boutonTexte: { fontFamily: polices.texte, fontSize: 12, fontWeight: '700', color: c.surface },
  carte: { flex: 1, gap: 10, padding: 14, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: c.bordure },
  carteTitre: { fontFamily: polices.texte, fontSize: 15, fontWeight: '700', color: c.encre },
  rangee: { flexDirection: 'row', gap: 8 },
  puce: { flex: 1, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: c.contour },
  puceChoisie: { backgroundColor: c.action, borderColor: c.action },
  puceTexte: { fontFamily: polices.texte, fontSize: 12, fontWeight: '700', color: c.encre },
  puceTexteChoisi: { color: c.surface },
  personnes: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 },
  pas: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.mangue },
  pasTexte: { fontFamily: polices.texte, fontSize: 17, fontWeight: '700', color: c.encre },
  nombre: { fontFamily: polices.texte, fontSize: 14, fontWeight: '700', color: c.encre },
  confirme: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 23, backgroundColor: c.succes },
  confirmeTexte: { fontFamily: polices.texte, fontSize: 15, fontWeight: '700', color: c.surface },
  note: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.bordure },
  noteTitre: { fontFamily: polices.texte, fontSize: 14, fontWeight: '700', color: c.encre },
  noteTexte: { fontFamily: polices.texte, fontSize: 11.5, color: c.encre },
  reserve: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 6, backgroundColor: c.surface, borderWidth: 2, borderColor: c.encre },
  reserveTexte: { fontFamily: polices.texte, fontSize: 11, fontWeight: '700', color: c.encre },
});
