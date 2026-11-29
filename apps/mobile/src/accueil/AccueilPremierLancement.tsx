import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, ScrollView, StyleSheet, Text, View, findNodeHandle } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Bouton } from '../design/Composants';
import { couleurs as c, dureeMouvement, polices } from '../design/tokens';
import { useMouvementReduit } from '../design/mouvement';
import { gestion } from '../connexion/gestion';
import { restaurerSession } from '../connexion/CompteReel';
import { IllustrationAccueil } from './Illustrations';
import { demanderCompteVisiteur, signalerFinVisite } from './orientation';
import { CLE_ACCUEIL_VU, DIAPOS_ACCUEIL, LIEN_ESPACE_PRO, doitAfficherAccueil, etapeAccueil, etapePrecedente, libelleFinVisite } from './parcours-accueil';

async function marquerAccueilVu(): Promise<void> {
  try { await SecureStore.setItemAsync(CLE_ACCUEIL_VU, '1'); } catch { /* le parcours se reproposera au prochain lancement : sans gravité */ }
}

/** « Visite guidée » (accueil et Paramètres) rejoue CETTE visite de quatre écrans. */
let rejouer: (() => void) | null = null;
export function rejouerAccueil(): boolean { if (!rejouer) return false; rejouer(); return true; }

/**
 * Visite guidée en quatre écrans (révisée le 29/11/2026), par-dessus le catalogue déjà monté (il continue de charger dessous).
 *  - « Passer » sur chaque écran, « Précédent » dès le deuxième, le bouton principal toujours au même endroit.
 *  - Dernier écran : au premier lancement « Explorer les plats » (l'accueil, recherche visible, est juste dessous) ; visite rejouée : « Terminer la visite »
 *    (rend l'écran d'où elle a été lancée). Lien « Je suis restaurateur ou livreur » : « Mon compte » en visiteur, sélecteur d'espace en haut, rien de choisi.
 *  - « Passer » : premier lancement → l'accueil ; visite rejouée → l'écran d'origine. Toute fin remet « Mon compte » en haut pour la prochaine entrée.
 *  - Accessibilité : progression annoncée (« Écran 2 sur 4 »), focus du lecteur d'écran posé sur le titre à chaque changement, contenu défilant
 *    avec de grands caractères, transitions immédiates en mouvement réduit.
 * Jamais affichée d'office à une personne déjà connectée ; vue une fois par appareil.
 */
export function AccueilPremierLancement() {
  const [visible, setVisible] = useState(false);
  const [rejouee, setRejouee] = useState(false);
  const [page, setPage] = useState(0);
  const reduit = useMouvementReduit();
  const apparition = useRef(new Animated.Value(1)).current;
  const titre = useRef<Text>(null);

  useEffect(() => {
    rejouer = () => { setPage(0); setRejouee(true); apparition.setValue(1); setVisible(true); };
    return () => { rejouer = null; };
  }, [apparition]);

  useEffect(() => {
    let actif = true;
    void (async () => {
      let vu: string | null = null;
      try { vu = await SecureStore.getItemAsync(CLE_ACCUEIL_VU); } catch { vu = null; }
      try { await restaurerSession(); } catch { /* session illisible : traitée par « Mon compte » */ }
      if (actif && doitAfficherAccueil(vu, gestion.connectee)) { setRejouee(false); setVisible(true); }
      else if (gestion.connectee) void marquerAccueilVu();
    })();
    return () => { actif = false; };
  }, []);

  // Lecteur d'écran : à chaque écran, le focus va au titre (la progression est lue juste avant, dans l'ordre de l'écran).
  useEffect(() => {
    if (!visible) return;
    const m = setTimeout(() => { const n = titre.current ? findNodeHandle(titre.current) : null; if (n) AccessibilityInfo.setAccessibilityFocus(n); }, 350);
    return () => clearTimeout(m);
  }, [page, visible]);

  /** Chaque changement d'écran : fondu et léger glissement (immédiat en mouvement réduit). */
  function changer(f: () => void) {
    const d = dureeMouvement(reduit, 200);
    Animated.timing(apparition, { toValue: 0, duration: d, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => {
      f();
      Animated.timing(apparition, { toValue: 1, duration: dureeMouvement(reduit, 300), easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    });
  }
  function fermer() { void marquerAccueilVu(); setVisible(false); signalerFinVisite(); }
  function suivant() {
    const e = etapeAccueil(page, DIAPOS_ACCUEIL.length);
    if (e.versChoix) { fermer(); return; }
    changer(() => setPage(e.page));
  }
  function precedent() { changer(() => setPage(p => etapePrecedente(p))); }
  function espacePro() { fermer(); demanderCompteVisiteur(); }

  if (!visible) return null;
  const glisse = { opacity: apparition, transform: [{ translateY: apparition.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] };
  const diapo = DIAPOS_ACCUEIL[page];
  const derniere = page >= DIAPOS_ACCUEIL.length - 1;
  // Retour Android : écran précédent, ou fermeture depuis le premier écran (comme « Passer »).
  return <Modal visible transparent={false} animationType="fade" onRequestClose={() => (page > 0 ? precedent() : fermer())}>
    <SafeAreaView style={st.page}>
      <View style={st.visite}>
        <View style={st.haut}>
          <Text style={st.progression} accessibilityLabel={`Écran ${page + 1} sur ${DIAPOS_ACCUEIL.length}`}>{page + 1} / {DIAPOS_ACCUEIL.length}</Text>
          <Bouton titre="Passer" variante="texte" onPress={fermer} />
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={st.defile} showsVerticalScrollIndicator={false}>
          <Animated.View key={diapo.scene} style={[st.centre, glisse]}>
            <IllustrationAccueil scene={diapo.scene} />
            <Text ref={titre} accessibilityRole="header" style={st.titre}>{diapo.titre}</Text>
            <Text style={st.texte}>{diapo.texte}</Text>
            {/* Lien « espace pro » DANS le contenu, sous le texte : le bouton principal ne bouge pas d'un écran à l'autre. */}
            {derniere && <View style={st.lienPro}><Bouton titre={LIEN_ESPACE_PRO} variante="texte" onPress={espacePro} /></View>}
          </Animated.View>
        </ScrollView>
        <View style={st.bas}>
          <View style={st.points} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {DIAPOS_ACCUEIL.map((d, i) => <View key={d.scene} style={[st.point, i === page && st.pointActif]} />)}
          </View>
          <Bouton titre={derniere ? libelleFinVisite(rejouee) : 'Suivant'} onPress={suivant} />
          <View style={st.secondaires}>
            {page > 0 && <Bouton titre="Précédent" variante="texte" icone="retour" onPress={precedent} />}
          </View>
        </View>
      </View>
    </SafeAreaView>
  </Modal>;
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.fond },
  visite: { flex: 1, paddingHorizontal: 24, paddingVertical: 8, width: '100%', maxWidth: 620, alignSelf: 'center' },
  haut: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // Contraste renforcé (29/11/2026) : compteur et texte en encre, plus en gris secondaire.
  progression: { fontFamily: polices.texte, fontSize: 15, fontWeight: '700', color: c.encre },
  // Moins de vide au-dessus de l'illustration : le bloc est centré un peu plus haut.
  defile: { flexGrow: 1, justifyContent: 'center', paddingTop: 4, paddingBottom: 32 },
  centre: { gap: 18 },
  titre: { fontFamily: polices.titre, fontSize: 28, lineHeight: 34, color: c.encre, textAlign: 'center' },
  // Texte explicatif renforcé : un cran plus grand, en encre, en police système normale (400). Manrope n'est embarquée qu'en variable,
  // ouverte à 200 (ExtraLight) sur Android, où les graisses 500 et 600 ne s'appliquent pas : trop pâle pour un paragraphe.
  texte: { fontSize: 17, lineHeight: 26, color: c.encre, textAlign: 'center' },
  lienPro: { alignItems: 'center' },
  bas: { gap: 12, paddingBottom: 6 },
  points: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  point: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.contour },
  pointActif: { width: 28, backgroundColor: c.action },
  // Hauteur fixe : avec ou sans « Précédent », le bouton principal reste au même endroit.
  secondaires: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', height: 52 },
});
