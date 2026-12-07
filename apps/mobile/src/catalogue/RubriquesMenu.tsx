import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import type { RubriqueMenu } from '../../../../packages/shared/src/menu/affichage.ts';
import { Icone } from '../design/Icone';
import { polices } from '../design/tokens';
import { feuille, useCouleurs } from '../design/theme';

/** Rubriques du menu d'une fiche : rangée à faire glisser, avec en tête « Toutes les rubriques » qui ouvre la liste complète (comme le site). */
interface Choix { rubriques: RubriqueMenu[]; total: number; active: string | null; choisir(titre: string | null): void }

function Puce({ nom, nombre, actif, appuyer }: { nom: string; nombre: number; actif: boolean; appuyer(): void }) {
  const s = useS();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: actif }} accessibilityLabel={`${nom}, ${nombre} plat${nombre > 1 ? 's' : ''}`} onPress={appuyer} style={[s.puce, actif && s.puceActive]}>
    <Text style={[s.texte, actif && s.texteActif]}>{nom}</Text><Text style={[s.nombre, actif && s.texteActif]}>{nombre}</Text>
  </Pressable>;
}

export function RubriquesMenu({ rubriques, total, active, choisir, ouvrirListe }: Choix & { ouvrirListe(): void }) {
  const s = useS(); const c = useCouleurs();
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rangee}>
    <Pressable accessibilityRole="button" onPress={ouvrirListe} style={s.puce}><Icone nom="liste" taille={16} couleur={c.encre} /><Text style={s.texte}>Toutes les rubriques</Text></Pressable>
    <Puce nom="Tout le menu" nombre={total} actif={active === null} appuyer={() => choisir(null)} />
    {rubriques.map(r => <Puce key={r.id} nom={r.nom} nombre={r.plats} actif={active === r.id} appuyer={() => choisir(r.id)} />)}
  </ScrollView>;
}

export function ListeRubriques({ visible, rubriques, total, active, choisir, fermer }: Choix & { visible: boolean; fermer(): void }) {
  const s = useS(); const c = useCouleurs();
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={fermer}>
    <View style={s.voile}><View style={s.feuilleListe}>
      <Pressable accessibilityRole="button" onPress={fermer} style={[s.puce, s.fermer]}><Icone nom="fermer" taille={16} couleur={c.encre} /><Text style={s.texte}>Fermer la liste</Text></Pressable>
      <ScrollView contentContainerStyle={s.colonne}>
        <Puce nom="Tout le menu" nombre={total} actif={active === null} appuyer={() => choisir(null)} />
        {rubriques.map(r => <Puce key={r.id} nom={r.nom} nombre={r.plats} actif={active === r.id} appuyer={() => choisir(r.id)} />)}
      </ScrollView>
    </View></View>
  </Modal>;
}

const useS = feuille(c => ({
  rangee: { gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  puce: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: c.contour, backgroundColor: c.surface },
  puceActive: { backgroundColor: c.encre, borderColor: c.encre },
  texte: { color: c.encre, fontFamily: polices.texte, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  nombre: { color: c.secondaire, fontFamily: polices.texte, fontSize: 13 },
  texteActif: { color: c.fond },
  voile: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  feuilleListe: { maxHeight: '85%', padding: 16, gap: 8, borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: c.fond },
  fermer: { justifyContent: 'center' },
  colonne: { gap: 6, paddingBottom: 8 },
}));
