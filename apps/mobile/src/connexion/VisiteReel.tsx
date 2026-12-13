import { useEffect, useState } from 'react';
import { Modal, Text, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Bouton } from '../design/Composants';
import { CLE_VISITE_VUE, DIAPOS_CLIENT, DIAPOS_RESTAURATEUR, etapeSuivante } from './visite';
import { polices } from '../design/tokens';
import { feuille, useCouleurs } from '../design/theme';

/** Marque la visite comme vue (valeur non secrète). Un échec d'écriture est sans conséquence. */
export async function marquerVisiteVue(): Promise<void> {
  try { await SecureStore.setItemAsync(CLE_VISITE_VUE, '1'); } catch { /* la visite se reproposera, rien de grave */ }
}

/**
 * Visite guidée (parité Kotlin, lot 4, ligne A10) : deux écrans, « Passer » à tout moment, « Suivant » puis « C'est parti ».
 * Rouvrable depuis l'accueil et l'espace restaurateur. Aucune permission demandée.
 */
export function VisiteGuidee({ ouvert, variante, fermer }: { ouvert: boolean; variante: 'client' | 'restaurateur'; fermer(): void }) { const s = useSTheme(); const c = useCouleurs();
  const diapos = variante === 'restaurateur' ? DIAPOS_RESTAURATEUR : DIAPOS_CLIENT;
  const [page, setPage] = useState(0);
  useEffect(() => { if (ouvert) setPage(0); }, [ouvert, variante]);
  function terminer() { void marquerVisiteVue(); fermer(); }
  function suivant() {
    const e = etapeSuivante(page, diapos.length);
    if (e.terminee) terminer(); else setPage(e.page);
  }
  const diapo = diapos[Math.min(page, diapos.length - 1)];
  return <Modal visible={ouvert} onRequestClose={terminer} animationType="slide"><SafeAreaView style={{ flex: 1, backgroundColor: c.fond }}>
    <View style={s.contenu}>
      <Text style={s.progression}>{Math.min(page + 1, diapos.length)} / {diapos.length}</Text>
      <Text accessibilityRole="header" style={s.titre}>{diapo.titre}</Text>
      <Text style={s.texte}>{diapo.texte}</Text>
      <View style={s.points}>{diapos.map((d, i) => <View key={d.titre} style={[s.point, i === page && s.pointActif]} />)}</View>
      <Bouton titre={page >= diapos.length - 1 ? "C’est parti" : 'Suivant'} onPress={suivant} />
      <Bouton titre="Passer la visite" secondaire onPress={terminer} />
    </View>
  </SafeAreaView></Modal>;
}

const useSTheme = feuille(c => ({
  contenu: { flex: 1, padding: 24, gap: 20, justifyContent: 'center', width: '100%', maxWidth: 620, alignSelf: 'center' },
  progression: { fontFamily: polices.texte, fontSize: 13, color: c.secondaire, textAlign: 'center' },
  titre: { fontFamily: polices.titre, fontWeight: '700', fontSize: 28, lineHeight: 34, color: c.encre, textAlign: 'center' },
  texte: { fontFamily: polices.texte, fontSize: 17, lineHeight: 26, color: c.encre, textAlign: 'center' },
  points: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  point: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.bordure },
  pointActif: { width: 26, borderRadius: 5, backgroundColor: c.action },
}));
