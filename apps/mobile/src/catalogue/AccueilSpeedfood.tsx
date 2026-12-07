import CakeSlice from 'lucide-react-native/icons/cake-slice';
import ChefHat from 'lucide-react-native/icons/chef-hat';
import Coffee from 'lucide-react-native/icons/coffee';
import CookingPot from 'lucide-react-native/icons/cooking-pot';
import CupSoda from 'lucide-react-native/icons/cup-soda';
import Flame from 'lucide-react-native/icons/flame';
import Globe from 'lucide-react-native/icons/globe';
import Sandwich from 'lucide-react-native/icons/sandwich';
import Soup from 'lucide-react-native/icons/soup';
import { Pressable, ScrollView, Text, View } from 'react-native';
import type { RestaurantPublic } from '../../../../packages/shared/src/contracts/catalogue';
import type { CategoriePlats, CleCategoriePlats } from '../../../../packages/shared/src/site/categories-plats.ts';
import { polices } from '../design/tokens';
import { feuille, useCouleurs } from '../design/theme';
import { VignettePlat } from './MentionIllustrative';

/** Blocs de l'accueil du nouveau design, les mêmes que sur le site : la rangée « Ouvert maintenant » et les catégories de plats. */
const ICONES: Record<CleCategoriePlats, typeof Flame> = {
  'cuisine-guineenne': CookingPot, grillades: Flame, 'fast-food': Sandwich, 'petit-dejeuner': Coffee, 'cuisines-afrique': Soup,
  'cuisines-monde': Globe, patisseries: CakeSlice, boissons: CupSoda, traiteur: ChefHat,
};

export function RangeeOuverts({ restaurants, ouvrir }: { restaurants: RestaurantPublic[]; ouvrir(r: RestaurantPublic): void }) {
  const s = useS(); const c = useCouleurs();
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rangee}>
    {restaurants.map(r => {
      const image = r.photoUrl ?? r.logoUrl ?? r.couvertureUrl ?? null;
      return <Pressable key={r.id} accessibilityRole="button" accessibilityLabel={`Voir le menu de ${r.nom}. Ouvert, ${r.lieu}`} onPress={() => ouvrir(r)} style={s.proche}>
        <View style={s.image}>{image ? <VignettePlat url={image} nom={r.nom} taille={48} illustrative={image === r.couvertureUrl && r.couvertureIllustrative === true} repereInteractif={false} /> : <CookingPot size={24} color={c.secondaire} />}</View>
        <View style={{ flexShrink: 1 }}><Text style={s.nom} numberOfLines={1}>{r.nom}</Text><Text style={s.info} numberOfLines={1}><Text style={s.ouvert}>Ouvert</Text> · {r.lieu}</Text></View>
      </Pressable>;
    })}
  </ScrollView>;
}

export function GrilleCategories({ categories, choisir }: { categories: (CategoriePlats & { nombre: number })[]; choisir(cle: CleCategoriePlats): void }) {
  const s = useS(); const c = useCouleurs();
  return <View style={s.grille}>
    {categories.map(k => {
      const Icone = ICONES[k.cle];
      return <Pressable key={k.cle} accessibilityRole="button" accessibilityLabel={`${k.libelle}, ${k.nombre} établissement${k.nombre > 1 ? 's' : ''}`} onPress={() => choisir(k.cle)} style={s.tuile}>
        <View style={s.rond}><Icone size={24} color={c.actionTeinteTexte} /></View>
        <Text style={s.libelle} numberOfLines={2}>{k.court}</Text>
      </Pressable>;
    })}
  </View>;
}

const useS = feuille(c => ({
  rangee: { gap: 10, paddingVertical: 2 },
  proche: { width: 220, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 16, borderWidth: 1, borderColor: c.bordure, backgroundColor: c.surface },
  image: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceAlt, overflow: 'hidden' },
  nom: { color: c.encre, fontFamily: polices.texte, fontSize: 15, fontWeight: '700' },
  info: { color: c.secondaire, fontFamily: polices.texte, fontSize: 13 }, ouvert: { color: c.succes, fontWeight: '700' },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tuile: { width: '31%', flexGrow: 1, maxWidth: '33%', alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 16, borderWidth: 1, borderColor: c.bordure, backgroundColor: c.surface },
  rond: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.actionTeinte },
  libelle: { color: c.encre, fontFamily: polices.texte, fontSize: 12, fontWeight: '600', textAlign: 'center', lineHeight: 15 },
}));
