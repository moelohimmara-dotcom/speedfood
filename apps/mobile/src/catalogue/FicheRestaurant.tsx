import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { PlatCataloguePublic, RestaurantPublic } from '../../../../packages/shared/src/contracts/catalogue';
import { Bouton } from '../design/Composants';
import { Icone } from '../design/Icone';
import { couleurs as c, polices } from '../design/tokens';
import { VignettePlat } from './MentionIllustrative';
import { ZoomImage } from './ZoomImage';
import { badgesAffichables, enPromo, libelleAllergenesPlat, libelleCoteRestaurant, libelleHoraire, libelleStatut, libelleSupplements, titreEtatRestaurant } from './menu-groupes';
import { commandabilite, etatPlat, moyensAffichables } from './parcours-client';
import { PHRASE_MODES_COMMANDE } from './commande-reelle';
/** Affichage riche du catalogue (parité Kotlin, tranche 10.1) : en-tête de la fiche et carte d'un plat. Les montants affichés sont indicatifs : le serveur recalcule tout à la commande. */
const gnf = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' GNF';
const COULEUR_TON = { succes: '#1E7A46', neutre: c.secondaire, danger: '#B3261E', attention: c.avertissement } as const;

export function Pastille({ texte, ton }: { texte: string; ton: 'succes' | 'neutre' | 'danger' | 'attention' }) {
  return <View style={[s.pastille, { borderColor: COULEUR_TON[ton] }]}><Text style={[s.pastilleTexte, { color: COULEUR_TON[ton] }]}>{texte}</Text></View>;
}

/** Badge du score qualité : seulement le palier excellent, pour ne pas transformer chaque carte en tableau de bord. */
export function BadgeScore({ palier }: { palier?: string }) {
  if (palier !== 'excellent') return null;
  return <Pastille texte="Excellent" ton="succes" />;
}

/**
 * En-tête de la fiche (refonte du 29/11/2026) : cuisine et quartier, puis trois tuiles lisibles d'un coup d'œil (cote, ouverture, paiement), le bandeau quand on ne peut
 * pas commander, et en petit les horaires et consignes. La grande photo est en tête de page (voir `HeroFiche`), plus dans cette carte.
 */
export function EnteteFiche({ restaurant: r, maintenant = new Date() }: { restaurant: RestaurantPublic; maintenant?: Date }) {
  const etat = titreEtatRestaurant(r); const note = libelleCoteRestaurant(r); const horaire = libelleHoraire(r, maintenant); const statut = libelleStatut(r, maintenant); const dispo = commandabilite(r); const moyens = moyensAffichables(r.moyensPaiement);
  const meta = [r.categorie, r.lieu].filter(Boolean).join(' · ');
  // Essai du 29/11/2026 : la fraîcheur du statut va dans la tuile d'état (« Ouvert / à confirmer »), plus dans la ligne du lieu où elle contredisait « Ouvert ».
  const sousEtat = horaire ?? (statut ? (statut.startsWith('Statut confirmé') ? statut.replace('Statut confirmé', 'confirmé') : 'à confirmer') : null);
  // « Nouveau » est déjà dans la tuile de note : pas de second badge identique.
  const badges = badgesAffichables(r.badges).filter(b => note || b !== 'Nouveau');
  return <View style={s.entete}>
    {meta !== '' && <Text style={s.meta}>{meta}</Text>}
    <View style={s.tuiles}>
      <View style={s.tuile} accessible accessibilityLabel={note ? `Note ${note.replace('★', '').trim()}` : 'Pas encore de note'}><Text style={s.tuileValeur} numberOfLines={1}>{note ?? 'Nouveau'}</Text><Text style={s.tuileLibelle}>{note ? 'note' : 'pas encore d’avis'}</Text></View>
      <View style={s.tuile} accessible accessibilityLabel={[etat.texte, horaire, statut].filter(Boolean).join('. ')}><Text style={[s.tuileValeur, { color: COULEUR_TON[etat.ton] }]} numberOfLines={1}>{etat.texte}</Text><Text style={s.tuileLibelle} numberOfLines={2}>{sousEtat ?? ' '}</Text></View>
      <View style={s.tuile} accessible accessibilityLabel={moyens.length ? `Paiement accepté : ${moyens.join(', ')}` : 'Paiement à convenir avec le restaurant'}><Text style={s.tuileValeur} numberOfLines={1}>Paiement</Text><Text style={s.tuileLibelle} numberOfLines={2}>{moyens.length ? moyens.join(', ') : 'à convenir'}</Text></View>
    </View>
    {badges.length > 0 && <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{badges.map(b => <Pastille key={b} texte={b} ton="neutre" />)}</View>}
    {!dispo.commandable && <View accessibilityRole="alert" style={s.bandeau}><Text style={s.bandeauTitre}>{dispo.titre}</Text><Text style={s.bandeauTexte}>{dispo.message}</Text></View>}
    {dispo.commandable && <Text style={s.secondaire}>Commande {PHRASE_MODES_COMMANDE}.</Text>}
    {(r.minimumCommandeGnf ?? 0) > 0 && <Text style={s.secondaire}>Minimum de commande : {new Intl.NumberFormat('fr-FR').format(r.minimumCommandeGnf as number)} GNF (plats, hors livraison).</Text>}
    {r.horaires && dispo.raison !== 'ferme' ? <Text style={s.secondaire}>Horaires : {r.horaires}</Text> : null}
    {r.consignes ? <Text style={s.secondaire}>{r.consignes}</Text> : null}
  </View>;
}

/**
 * Grande photo en tête de fiche, avec le retour par-dessus (comme les applis de livraison). Sans photo : un aplat de la teinte d'action, jamais un trou.
 * L'image est décorative (le nom est écrit juste dessous) ; le bouton de retour garde son nom accessible « Retour aux restaurants ».
 */
export function HeroFiche({ url, nom, retour }: { url?: string | null; nom: string; retour(): void }) {
  const [echec, setEchec] = useState<string | null>(null);
  const [zoom, setZoom] = useState(false);
  const photo = url && echec !== url ? url : null;
  return <View style={s.hero}>
    {photo ? <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Photo de ${nom}. Touchez pour agrandir.`} onPress={() => setZoom(true)}><Image source={{ uri: photo }} accessible={false} accessibilityIgnoresInvertColors resizeMode="cover" onError={() => setEchec(photo)} style={s.heroImage} /></Pressable> : <View style={[s.heroImage, s.heroVide]}><Icone nom="restaurant" taille={44} couleur={c.actionTeinteTexte} /></View>}
    {/* La photo du restaurant s'agrandit au toucher, avec le même zoom que les plats. */}
    <ZoomImage url={photo} nom={nom} visible={zoom} fermer={() => setZoom(false)} onErreur={() => setEchec(photo)} />
    <Pressable accessibilityRole="button" accessibilityLabel="Retour aux restaurants" onPress={retour} hitSlop={8} style={s.heroRetour}><Icone nom="retour" taille={22} couleur={c.encre} /></Pressable>
  </View>;
}

/**
 * Carte d'un plat (refonte du 29/11/2026) : le texte à gauche (nom, description, prix, disponibilité), la photo à droite avec le « + » posé sur son coin, comme dans les
 * applis de livraison. Le « + » reste HORS de la zone qui ouvre le détail, avec son nom accessible « Ajouter X au panier » ; un plat épuisé ou non commandable est grisé.
 */
export function CartePlat({ plat: p, ajouter, desactive, maintenant = new Date(), commandable = true, motif = null, ouvrirDetail }: { plat: PlatCataloguePublic; ajouter(): void; desactive: boolean; maintenant?: Date; commandable?: boolean; motif?: string | null; ouvrirDetail?: () => void }) {
  const promo = enPromo(p); const supp = libelleSupplements(p.options);
  const { detail, ...etatBrut } = etatPlat(p, maintenant);
  // Restaurant fermé ou en pause : le plat reste « au menu », mais on ne peut pas le commander ; « Disponible » à côté d'un « + » grisé se contredisait.
  const etat = !commandable && p.disponibilite === 'disponible' ? { texte: 'Au menu', ton: 'neutre' as typeof etatBrut.ton } : etatBrut;
  const bloque = desactive || !commandable || p.disponibilite === 'epuise';
  return <View style={s.plat}>
    <View style={{ flexDirection: 'row', gap: 14 }}>
      <Pressable accessibilityRole={ouvrirDetail ? 'button' : undefined} accessibilityLabel={ouvrirDetail ? `Voir le détail de ${p.nom}${p.photoUrl ? ', photo agrandissable' : ''}` : undefined} disabled={!ouvrirDetail} onPress={ouvrirDetail} style={{ flex: 1, gap: 4 }}>
        <Text style={s.nom}>{p.nom}</Text>
        {p.description !== '' && <Text style={s.description} numberOfLines={2}>{p.description}</Text>}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
          <Text style={[s.prix, promo && { color: c.action }]}>{gnf(p.prixGnf)}</Text>
          {promo && <Text accessibilityLabel={`au lieu de ${gnf(p.prixNormalGnf!)}`} style={s.barre}>{gnf(p.prixNormalGnf!)}</Text>}
        </View>
        {supp && <Text style={s.secondaire}>{supp}</Text>}
        <Text style={s.secondaire}>{libelleAllergenesPlat(p.allergenes)}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}><Pastille texte={etat.texte} ton={etat.ton} />{detail && <Text style={s.secondaire}>{detail}</Text>}</View>
      </Pressable>
      {/* Essai du 29/11/2026 : sans photo, plus de grosse initiale ; le « + » seul, à droite du texte (comme les applis de livraison). */}
      <View style={p.photoUrl ? s.photoPlat : s.plusSeul}>
        {p.photoUrl ? <VignettePlat url={p.photoUrl} nom={p.nom} taille={104} illustrative={p.imageIllustrative === true} repereInteractif={!ouvrirDetail} /> : null}
        {/* Le « + » posé sur le coin de la photo : rond, contrasté, 44 px au moins. */}
        <View style={p.photoUrl ? s.plus : undefined}><Bouton titre={p.disponibilite === 'epuise' ? `${p.nom} épuisé` : !commandable ? `${p.nom} : ${motif ?? 'commande indisponible'}` : `Ajouter ${p.nom} au panier`} icone="plus" iconeSeule variante={bloque ? 'contour' : 'plein'} disabled={bloque} onPress={ajouter} /></View>
      </View>
    </View>
    {!commandable && p.disponibilite !== 'epuise' && motif && <View style={s.motif} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Icone nom="horloge" taille={16} couleur={c.avertissement} /><Text style={s.motifTexte}>{motif}</Text></View>}
  </View>;
}
const s = StyleSheet.create({
  entete: { gap: 12 },
  meta: { color: c.secondaire, fontFamily: polices.texte, fontSize: 14, lineHeight: 20 },
  tuiles: { flexDirection: 'row', gap: 8 },
  tuile: { flex: 1, minHeight: 64, padding: 10, gap: 2, borderRadius: 14, borderWidth: 1, borderColor: c.bordure, backgroundColor: c.surface },
  tuileValeur: { color: c.encre, fontFamily: polices.texte, fontSize: 15, fontWeight: '700' },
  tuileLibelle: { color: c.secondaire, fontFamily: polices.texte, fontSize: 12, lineHeight: 16 },
  hero: { height: 200, marginHorizontal: -16, marginTop: -16 },
  heroImage: { width: '100%', height: 200, backgroundColor: c.bordure },
  heroVide: { backgroundColor: c.actionTeinte, alignItems: 'center', justifyContent: 'center' },
  heroRetour: { position: 'absolute', left: 14, top: 14, width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface },
  plat: { paddingVertical: 14, gap: 10, borderBottomWidth: 1, borderBottomColor: c.bordure },
  photoPlat: { width: 104, height: 104 },
  plus: { position: 'absolute', right: -6, bottom: -6, borderRadius: 999, backgroundColor: c.surface }, plusSeul: { justifyContent: 'center' },
  nom: { color: c.encre, fontFamily: polices.texte, fontSize: 16, fontWeight: '700', lineHeight: 21 },
  description: { color: c.secondaire, fontFamily: polices.texte, fontSize: 14, lineHeight: 20 },
  prix: { color: c.encre, fontFamily: polices.texte, fontSize: 15, fontWeight: '700' },
  barre: { color: c.secondaire, fontFamily: polices.texte, fontSize: 13, textDecorationLine: 'line-through' },
  texte: { color: c.encre, fontFamily: polices.texte, fontSize: 15, lineHeight: 22 }, secondaire: { color: c.secondaire, fontFamily: polices.texte, fontSize: 12, lineHeight: 18 },
  bandeau: { backgroundColor: c.avertissementFond, borderRadius: 14, padding: 12, gap: 4 }, bandeauTitre: { color: c.avertissement, fontFamily: polices.texte, fontSize: 15, fontWeight: '700' }, bandeauTexte: { color: c.avertissement, fontFamily: polices.texte, fontSize: 14, lineHeight: 20 },
  motif: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-end' }, motifTexte: { color: c.avertissement, fontFamily: polices.texte, fontSize: 13, fontWeight: '700' },
  pastille: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 , alignSelf: 'flex-start' }, pastilleTexte: { fontFamily: polices.texte, fontSize: 12, fontWeight: '700' },
});
