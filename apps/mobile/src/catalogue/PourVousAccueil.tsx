import { useMemo } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { famillesAvecPhotos } from './familles-accueil';
import { brasDecouverte, suggestionsPourVous, type ProfilGouts, type Suggestion } from '../../../../packages/shared/src/menu/profil-gouts.ts';
import { facettesDe } from '../../../../packages/shared/src/menu/equivalences-plats.ts';
import { coefficientBandit } from '../../../../packages/shared/src/menu/apprentissage.ts';
import { noterToucher } from './mesure-appli';
import { useAffichageMesure, useStatsExploration } from './useMesure';
import type { CatalogueOffres } from '../../../../packages/shared/src/menu/offres-recherche.ts';
import { polices } from '../design/tokens';
import { feuille } from '../design/theme';
import { VignettePlat } from './MentionIllustrative';

const gnf = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' GNF';

/**
 * « Envie de… » (lots 1 et 2 de la recherche, 01/12/2026) : familles de plats en images, dans l'ordre du moment (bouillie le matin, riz sauce à midi,
 * braisés le soir). Toucher une famille lance une vraie recherche ; les plats voisins complètent les résultats.
 */
export function FamillesAccueil({ catalogue, maintenant, choisir }: { catalogue: CatalogueOffres | null; maintenant: Date; choisir(q: string): void }) { const s = useSTheme();
  const stats = useStatsExploration('familles');
  const familles = useMemo(() => famillesAvecPhotos(catalogue, maintenant, stats), [catalogue, maintenant.getUTCHours(), stats]);
  useAffichageMesure('familles', familles.map(f => f.cle));
  return <View style={{ gap: 8 }}>
    <Text accessibilityRole="header" style={s.titre}>Envie de…</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rangee}>
      {familles.map(f => <Pressable key={f.cle} accessibilityRole="button" accessibilityLabel={`Chercher : ${f.libelle}`} onPress={() => { noterToucher('familles', f.cle); choisir(f.q); }} style={s.famille}>
        <View style={s.rond}>{f.photo ? <Image source={{ uri: f.photo }} accessible={false} resizeMode="cover" style={s.photoRonde} /> : <Text style={s.initiale}>{f.libelle.charAt(0)}</Text>}</View>
        <Text style={s.nomFamille} numberOfLines={2}>{f.libelle}</Text>
      </Pressable>)}
    </ScrollView>
  </View>;
}

function CarteSuggestion({ s: x, ouvrir, toucher }: { s: Suggestion; ouvrir(restaurantId: string, articleId: string): void; toucher(): void }) { const s = useSTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={`${x.article.nom}, ${gnf(x.article.prixGnf)}, chez ${x.restaurant.nom}. ${x.raison}. Ouvrir ce plat.`} onPress={() => { toucher(); ouvrir(x.restaurant.id, x.article.id); }} style={({ pressed }) => [s.carte, pressed && { opacity: 0.85 }]}>
    {x.article.photo ? <VignettePlat url={x.article.photo} nom={x.article.nom} taille={132} illustrative={x.article.illustratif === true} repereInteractif={false} /> : <View style={s.sansPhoto} />}
    <Text style={s.plat} numberOfLines={2}>{x.article.nom}</Text>
    <Text style={s.resto} numberOfLines={1}>{x.restaurant.nom}{x.restaurant.lieu ? ` · ${x.restaurant.lieu}` : ''}</Text>
    <Text style={s.prix}>{gnf(x.article.prixGnf)}</Text>
    <Text style={s.raison} numberOfLines={2}>{x.raison}</Text>
  </Pressable>;
}

/**
 * « Pour vous » (lot 2, 01/12/2026) : plats préférés commandables maintenant, puis découvertes au goût du client, variées (MMR). Calculé sur le téléphone
 * à partir du profil de goûts ; rien sans compte, sans commande ou quand le client a coupé les suggestions personnalisées. « Vos habitudes » (commander
 * à nouveau) reste juste au-dessus.
 */
export function PourVousAccueil({ gouts, catalogue, ouvrir }: { gouts: ProfilGouts | null; catalogue: CatalogueOffres | null; ouvrir(restaurantId: string, articleId: string): void }) { const s = useSTheme();
  // Lot 3 : exploration (Thompson) sur la base des découvertes, comme sur le site ; neutre sans assez de données.
  const stats = useStatsExploration('pour_vous_decouvertes');
  const { preferes, decouvertes } = useMemo(() => (gouts && catalogue ? suggestionsPourVous(gouts, catalogue, { coefficient: bras => coefficientBandit(bras, stats, Math.random) }) : { preferes: [], decouvertes: [] }), [gouts, catalogue, stats]);
  const brasDe = (x: Suggestion) => brasDecouverte(facettesDe(x.article.nom));
  useAffichageMesure('pour_vous_preferes', preferes.length > 0 ? ['prefere'] : []);
  useAffichageMesure('pour_vous_decouvertes', decouvertes.map(brasDe));
  if (preferes.length === 0 && decouvertes.length === 0) return null;
  return <View style={{ gap: 10 }}>
    <Text accessibilityRole="header" style={s.titreSection}>Pour vous</Text>
    {preferes.length > 0 && <><Text accessibilityRole="header" style={s.titre}>Vos plats préférés, disponibles maintenant</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rangee}>{preferes.map(x => <CarteSuggestion key={x.article.id} s={x} ouvrir={ouvrir} toucher={() => noterToucher('pour_vous_preferes', 'prefere')} />)}</ScrollView></>}
    {decouvertes.length > 0 && <><Text accessibilityRole="header" style={s.titre}>À découvrir</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rangee}>{decouvertes.map(x => <CarteSuggestion key={x.article.id} s={x} ouvrir={ouvrir} toucher={() => noterToucher('pour_vous_decouvertes', brasDe(x))} />)}</ScrollView></>}
  </View>;
}

const useSTheme = feuille(c => ({
  titreSection: { color: c.encre, fontFamily: polices.titre, fontSize: 22 },
  titre: { color: c.encre, fontFamily: polices.texte, fontSize: 16, fontWeight: '700' },
  rangee: { gap: 12, paddingVertical: 2 },
  famille: { width: 84, alignItems: 'center', gap: 6, minHeight: 48 },
  rond: { width: 64, height: 64, borderRadius: 32, overflow: 'hidden', backgroundColor: c.actionTeinte, alignItems: 'center', justifyContent: 'center' },
  photoRonde: { width: 64, height: 64 },
  initiale: { color: c.actionTeinteTexte, fontFamily: polices.titre, fontSize: 24 },
  nomFamille: { color: c.encre, fontFamily: polices.texte, fontSize: 12.5, textAlign: 'center', lineHeight: 16 },
  carte: { width: 156, gap: 4, padding: 12, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: c.bordure },
  sansPhoto: { width: 132, height: 132, borderRadius: 14, backgroundColor: c.actionTeinte },
  plat: { color: c.encre, fontFamily: polices.texte, fontSize: 14.5, fontWeight: '700', lineHeight: 19 },
  resto: { color: c.secondaire, fontFamily: polices.texte, fontSize: 12.5 },
  prix: { color: c.encre, fontFamily: polices.texte, fontSize: 13.5, fontWeight: '700' },
  raison: { color: c.secondaire, fontFamily: polices.texte, fontSize: 12, fontStyle: 'italic', lineHeight: 16 },
}));
