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

/** Repère de carte (goutte) de la couleur donnée. */
function Repere({ couleur, taille = 34 }: { couleur: string; taille?: number }) {
  return <Svg width={taille} height={taille * 1.25} viewBox="0 0 24 30"><Path d="M12 29c-1-2-10-11-10-17a10 10 0 0 1 20 0c0 6-9 15-10 17z" fill={couleur} /><Circle cx={12} cy={12} r={4} fill={c.surface} /></Svg>;
}

/** Scooter de livraison stylisé, coffre couleur mangue. */
function Scooter({ taille = 92 }: { taille?: number }) {
  return <Svg width={taille} height={taille * 0.72} viewBox="0 0 100 72">
    <Rect x={8} y={14} width={30} height={26} rx={6} fill={c.mangue} />
    <Path d="M14 22h18M14 30h12" stroke={c.encre} strokeWidth={3} strokeLinecap="round" />
    <Path d="M20 44h42l10-20h12" stroke={c.action} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <Path d="M38 44c4-10 18-10 22 0" fill={c.action} />
    <Circle cx={22} cy={56} r={11} fill={c.encre} /><Circle cx={22} cy={56} r={4} fill={c.surface} />
    <Circle cx={80} cy={56} r={11} fill={c.encre} /><Circle cx={80} cy={56} r={4} fill={c.surface} />
    <Circle cx={56} cy={16} r={8} fill={c.orange} />
  </Svg>;
}

/** 1. Recherche par article (29/11/2026) : « poulet braisé » est tapé, puis deux offres arrivent, une près de vous et une plus loin : tout le catalogue est cherché. */
function SceneRecherche() {
  const saisie = useEntree(120); const o1 = useEntree(520); const o2 = useEntree(820);
  const glisse = (v: Animated.Value, d = 30) => ({ opacity: v, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [d, 0] }) }] });
  return <>
    <Couche x={10} y={8} l={L - 20} h={44} style={{ opacity: saisie }}>
      <View style={st.barre}><Svg width={18} height={18} viewBox="0 0 24 24"><Circle cx={10} cy={10} r={7} stroke={c.secondaire} strokeWidth={2.5} fill="none" /><Path d="M15 15l6 6" stroke={c.secondaire} strokeWidth={2.5} strokeLinecap="round" /></Svg><Text style={st.barreTexte}>poulet braisé</Text></View>
    </Couche>
    <Couche x={10} y={66} l={L - 20} h={66} style={glisse(o1)}>
      <View style={st.offre}><View style={{ flex: 1 }}><Text style={st.offreNom}>Poulet braisé</Text><Text style={st.offreLieu}>Kipé · près de vous</Text></View><Text style={st.offrePrix}>40 000 GNF</Text><View style={[st.vignette, { backgroundColor: c.orange }]} /></View>
    </Couche>
    <Couche x={10} y={142} l={L - 20} h={66} style={glisse(o2, 50)}>
      <View style={st.offre}><View style={{ flex: 1 }}><Text style={st.offreNom}>Poulet braisé entier</Text><Text style={st.offreLieu}>Kaloum · plus loin</Text></View><Text style={st.offrePrix}>75 000 GNF</Text><View style={[st.vignette, { backgroundColor: c.mangue }]} /></View>
    </Couche>
  </>;
}

/** 2. Réservation : table demandée → confirmée par le restaurant → vous venez et payez sur place. */
function SceneCommande() {
  const e1 = useEntree(150); const e2 = useEntree(600); const e3 = useEntree(1050);
  const monte = (v: Animated.Value) => ({ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] });
  const etape = (n: string, titre: string, fond: string, texte = c.surface) => <View style={st.etape}><View style={[st.etapeRond, { backgroundColor: fond }]}><Text style={[st.etapeNum, { color: texte }]}>{n}</Text></View><Text style={st.etapeTitre}>{titre}</Text></View>;
  return <>
    <Couche x={0} y={4} l={L} h={52} style={monte(e1)}>{etape('1', 'Table demandée', c.encre)}</Couche>
    <Couche x={0} y={64} l={L} h={52} style={monte(e2)}>{etape('✓', 'Confirmée par le restaurant', c.succes)}</Couche>
    <Couche x={0} y={124} l={L} h={92} style={monte(e3)}>
      {etape('3', 'Vous venez', c.mangue, c.encre)}
      <Text style={st.exemples}>Vous payez sur place, au restaurant</Text>
    </Couche>
  </>;
}

/** 3. La table est dressée : les plats choisis à l'avance attendent le client. */
function SceneTable() {
  const e1 = useEntree(150); const e2 = useEntree(500);
  const pose = (v: Animated.Value) => ({ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] }) }] });
  return <>
    <Svg width={L} height={H} viewBox={`0 0 ${L} ${H}`}>
      <Rect x={30} y={130} width={220} height={14} rx={7} fill={c.action} />
      <Path d="M60 144v52M220 144v52" stroke={c.encre} strokeWidth={5} strokeLinecap="round" />
    </Svg>
    <Couche x={58} y={88} l={70} h={42} style={pose(e1)}><Svg width={70} height={42} viewBox="0 0 70 42"><Path d="M6 30a29 24 0 0 1 58 0z" fill={c.mangue} /><Rect x={0} y={32} width={70} height={8} rx={4} fill={c.encre} /></Svg></Couche>
    <Couche x={152} y={88} l={70} h={42} style={pose(e2)}><Svg width={70} height={42} viewBox="0 0 70 42"><Path d="M6 30a29 24 0 0 1 58 0z" fill={c.succes} /><Rect x={0} y={32} width={70} height={8} rx={4} fill={c.encre} /></Svg></Couche>
  </>;
}

/** 4. Entrée dans Speedfood : la toque et l'auvent du restaurant se rejoignent (plats à explorer, ou espace pro). */
function SceneEntree() {
  const toque = useEntree(120); const auvent = useEntree(380);
  const flotte = useBoucle(1600, 900, 0, true);
  return <>
    <Couche x={22} y={70} l={110} h={120} style={{ opacity: auvent, transform: [{ scale: auvent.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }}>
      <Svg width={110} height={120} viewBox="0 0 110 120">
        <Rect x={8} y={44} width={94} height={72} rx={8} fill={c.surface} stroke={c.bordure} strokeWidth={2} />
        <Path d="M2 46l12-30h82l12 30z" fill={c.action} />
        <Path d="M2 46c9 10 18 10 27 0 9 10 18 10 27 0 9 10 18 10 27 0 9 10 18 10 25 0" fill={c.rouge} />
        <Rect x={40} y={74} width={30} height={42} rx={4} fill={c.mangue} />
      </Svg>
    </Couche>
    <Couche x={104} y={4} l={72} h={70} style={{ opacity: toque, transform: [{ translateY: Animated.add(toque.interpolate({ inputRange: [0, 1], outputRange: [-30, 0] }), flotte.interpolate({ inputRange: [0, 1], outputRange: [0, -6] })) }] }}>
      <Svg width={72} height={70} viewBox="0 0 72 70">
        <Path d="M14 40a16 16 0 0 1 8-30 18 18 0 0 1 28 0 16 16 0 0 1 8 30z" fill={c.surface} stroke={c.encre} strokeWidth={3} />
        <Rect x={16} y={40} width={40} height={20} rx={4} fill={c.surface} stroke={c.encre} strokeWidth={3} />
      </Svg>
    </Couche>
      </>;
}

export function IllustrationAccueil({ scene }: { scene: SceneAccueil }) {
  return <View style={st.cadre} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {scene === 'recherche' && <SceneRecherche />}
    {scene === 'commande' && <SceneCommande />}
    {scene === 'livraison' && <SceneTable />}
    {scene === 'entree' && <SceneEntree />}
  </View>;
}

const st = StyleSheet.create({
  cadre: { width: L, height: H, alignSelf: 'center' },
  disque: { flex: 1, borderRadius: 999 },
  puce: { flex: 1, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  puceTexte: { fontFamily: polices.texte, fontSize: 11, fontWeight: '700', color: c.surface },
  barre: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1.5, borderColor: c.contour, backgroundColor: c.surface },
  barreTexte: { fontFamily: polices.texte, fontSize: 15, color: c.encre },
  offre: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.bordure },
  offreNom: { fontFamily: polices.texte, fontSize: 14, fontWeight: '700', color: c.encre },
  offreLieu: { fontFamily: polices.texte, fontSize: 12, color: c.encre },
  offrePrix: { fontFamily: polices.texte, fontSize: 12, fontWeight: '700', color: c.encre },
  vignette: { width: 38, height: 38, borderRadius: 10 },
  etape: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20 },
  etapeRond: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  etapeNum: { fontFamily: polices.texte, fontSize: 17, fontWeight: '700' },
  etapeTitre: { fontFamily: polices.texte, fontSize: 16, fontWeight: '700', color: c.encre, flexShrink: 1 },
  exemples: { fontFamily: polices.texte, fontSize: 12.5, lineHeight: 17, color: c.encre, paddingLeft: 72, paddingRight: 12, marginTop: 4 },
});
