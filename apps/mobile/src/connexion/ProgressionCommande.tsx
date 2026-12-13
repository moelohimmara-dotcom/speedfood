import { Text, View } from 'react-native';
import { polices } from '../design/tokens';
import { feuille } from '../design/theme';

/** Étapes montrées au client, dans l'ordre. Refusée ou annulée : pas de frise (le statut en toutes lettres suffit). */
export const ETAPES_PROGRESSION = ['Envoyée', 'Acceptée', 'Prête', 'Terminée'] as const;

/** Rang de l'étape atteinte (0 à 3) d'après le statut serveur ; `null` pour une commande refusée, annulée ou au statut inconnu. */
export function rangProgression(statut: string): number | null {
  switch (statut) {
    case 'en_attente': return 0;
    case 'acceptee': return 1;
    case 'prete': return 2;
    case 'terminee': return 3;
    default: return null;
  }
}

/**
 * Frise du suivi (refonte du 29/11/2026), comme dans les applis de livraison : quatre segments, l'étape atteinte en couleur d'action, son nom en gras.
 * TalkBack lit une seule phrase (« Étape 2 sur 4 : Acceptée ») ; les segments sont décoratifs.
 */
export function ProgressionCommande({ statut }: { statut: string }) { const s = useSTheme();
  const rang = rangProgression(statut);
  if (rang === null) return null;
  return <View accessible accessibilityLabel={`Étape ${rang + 1} sur ${ETAPES_PROGRESSION.length} : ${ETAPES_PROGRESSION[rang]}`} style={s.bloc}>
    <View style={s.barres}>{ETAPES_PROGRESSION.map((e, i) => <View key={e} style={[s.barre, i <= rang && s.barreFaite]} />)}</View>
    <View style={s.libelles}>{ETAPES_PROGRESSION.map((e, i) => <Text key={e} style={[s.libelle, i <= rang && s.libelleFait, i === rang && s.libelleActuel]} numberOfLines={1}>{e}</Text>)}</View>
  </View>;
}

const useSTheme = feuille(c => ({
  bloc: { gap: 8 },
  barres: { flexDirection: 'row', gap: 6 },
  barre: { flex: 1, height: 6, borderRadius: 3, backgroundColor: c.bordure },
  barreFaite: { backgroundColor: c.action },
  libelles: { flexDirection: 'row', gap: 6 },
  libelle: { flex: 1, color: c.secondaire, fontFamily: polices.texte, fontSize: 12 },
  libelleFait: { color: c.encre },
  libelleActuel: { fontWeight: '700' },
}));
