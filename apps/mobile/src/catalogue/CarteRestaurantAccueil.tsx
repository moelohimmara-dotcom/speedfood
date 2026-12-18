import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COMMANDE_EN_LIGNE_DANS_APPLI } from './mode-reservation';
import type { RestaurantPublic } from '../../../../packages/shared/src/contracts/catalogue';
import { polices } from '../design/tokens';
import { Icone } from '../design/Icone';
import { CouvertureRestaurant } from './CouvertureRestaurant';
import { Vignette } from './Vignette';
import { badgesAffichables, libelleCoteRestaurant, libelleHoraire, titreEtatRestaurant } from './menu-groupes';
import { feuille, useCouleurs } from '../design/theme';

/**
 * Carte de restaurant de l'accueil (refonte du parcours client, 29/11/2026), inspirée des grandes cartes photo des applis de livraison :
 * - « grande » pour un restaurant ouvert : la photo d'un plat en vedette, le nom, cuisine et quartier, la cote en pastille, l'heure de fermeture ;
 * - « compacte » pour un restaurant fermé : une ligne avec une vignette et l'heure d'ouverture, pour qu'il ne passe jamais avant un restaurant ouvert.
 * Ni délai ni frais : ils dépendent du quartier de livraison et ne sont connus qu'à la commande (jamais d'estimation inventée).
 */
export function CarteRestaurantAccueil({ restaurant: r, ouvrir, maintenant, variante = 'grande' }: { restaurant: RestaurantPublic; ouvrir(): void; maintenant: Date; variante?: 'grande' | 'compacte' }) { const s = useSTheme(); const c = useCouleurs();
  const etat = titreEtatRestaurant(r, COMMANDE_EN_LIGNE_DANS_APPLI);
  const cote = libelleCoteRestaurant(r);
  const horaire = libelleHoraire(r, maintenant);
  const ligne = [r.categorie, r.lieu].filter(Boolean).join(' · ');
  // Preuve sociale RÉELLE seulement : les badges calculés par le serveur (très apprécié, valeur sûre, nouveau), deux au plus ; aucun chiffre inventé.
  const badges = badgesAffichables(r.badges);
  const nomAccessible = `Voir le menu de ${r.nom}`;
  if (variante === 'compacte') {
    return <Pressable accessibilityRole="button" accessibilityLabel={`${nomAccessible}. ${etat.texte}${horaire ? '. ' + horaire : ''}`} onPress={ouvrir} style={s.compacte}>
      <Vignette url={r.couvertureUrl ?? r.logoUrl ?? r.photoUrl} nom={r.nom} taille={56} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.nomCompact} numberOfLines={1}>{r.nom}</Text>
        <Text style={s.horaireFerme} numberOfLines={1}>{horaire ?? etat.texte}</Text>
      </View>
      <Text style={s.voir}>Voir le menu</Text>
    </Pressable>;
  }
  return <Pressable accessibilityRole="button" accessibilityLabel={`${nomAccessible}${cote ? '. ' + cote : ''}${horaire ? '. ' + horaire : ''}`} onPress={ouvrir} style={s.grande}>
    <View>
      {r.couvertureUrl
        ? <CouvertureRestaurant url={r.couvertureUrl} illustrative={r.couvertureIllustrative === true} hauteur={168} />
        : <View style={s.sansPhoto}><Icone nom="restaurant" taille={40} couleur={c.actionTeinteTexte} /></View>}
      {horaire && <View style={s.badgeHoraire}><Text style={s.badgeHoraireTexte} numberOfLines={1}>{horaire}</Text></View>}
      {r.aDesPromos ? <View style={s.badgePromo}><Text style={s.badgePromoTexte}>Promos</Text></View> : null}
    </View>
    <View style={s.ligneBas}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.nom} numberOfLines={2}>{r.nom}</Text>
        {ligne !== '' && <Text style={s.meta} numberOfLines={1}>{ligne}</Text>}
      </View>
      {cote && <View style={s.cote}><Text style={s.coteTexte} numberOfLines={1}>{cote}</Text></View>}
    </View>
    {badges.length > 0 && <View style={s.badges}>{badges.map(b => <View key={b} style={s.badge}><Text style={s.badgeTexte}>{b}</Text></View>)}</View>}
  </Pressable>;
}

const useSTheme = feuille(c => ({
  grande: { gap: 10 },
  sansPhoto: { height: 168, borderRadius: 14, backgroundColor: c.actionTeinte, alignItems: 'center', justifyContent: 'center' },
  badgeHoraire: { position: 'absolute', left: 10, top: 10, maxWidth: '70%', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: c.surface },
  badgeHoraireTexte: { color: c.succes, fontFamily: polices.texte, fontSize: 12, fontWeight: '700' },
  badgePromo: { position: 'absolute', right: 10, top: 10, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: c.mangue },
  badgePromoTexte: { color: c.encre, fontFamily: polices.texte, fontSize: 12, fontWeight: '700' },
  ligneBas: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  nom: { color: c.encre, fontFamily: polices.texte, fontSize: 17, fontWeight: '700', lineHeight: 22 },
  meta: { color: c.secondaire, fontFamily: polices.texte, fontSize: 14, lineHeight: 20 },
  cote: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: c.surfaceAlt, borderWidth: 1, borderColor: c.bordure, maxWidth: 140 },
  coteTexte: { color: c.encre, fontFamily: polices.texte, fontSize: 13, fontWeight: '700' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: c.actionTeinte },
  badgeTexte: { color: c.actionTeinteTexte, fontFamily: polices.texte, fontSize: 12, fontWeight: '700' },
  compacte: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, minHeight: 76, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.bordure },
  nomCompact: { color: c.encre, fontFamily: polices.texte, fontSize: 15, fontWeight: '700' },
  horaireFerme: { color: c.avertissement, fontFamily: polices.texte, fontSize: 13, fontWeight: '700' },
  voir: { color: c.secondaire, fontFamily: polices.texte, fontSize: 13, fontWeight: '600' },
}));
