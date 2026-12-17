import { useState } from 'react';
import { COMMANDE_EN_LIGNE_DANS_APPLI } from './mode-reservation';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { PlatCataloguePublic, RestaurantPublic } from '../../../../packages/shared/src/contracts/catalogue';
import { Bouton } from '../design/Composants';
import { Icone } from '../design/Icone';
import { polices } from '../design/tokens';
import { feuille, useCouleurs } from '../design/theme';
import type { Palette } from '../design/apparence';
import { VignettePlat } from './MentionIllustrative';
import { ZoomImage } from './ZoomImage';
import { adresseVignette } from '../../../../packages/shared/src/menu/vignette-photo.ts';
import { badgesAffichables, enPromo, libelleCoteRestaurant, libelleHoraire, libelleStatut, titreEtatRestaurant } from './menu-groupes';
import { commandabilite, etatPlat, moyensAffichables } from './parcours-client';
import { PHRASE_MODES_COMMANDE } from './commande-reelle';
/** Affichage riche du catalogue (parité Kotlin, tranche 10.1) : en-tête de la fiche et carte d'un plat. Les montants affichés sont indicatifs : le serveur recalcule tout à la commande. */
const gnf = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' GNF';
const tons = (c: Palette) => ({ succes: c.succes, neutre: c.secondaire, danger: c.danger, attention: c.avertissement } as const);

export function Pastille({ texte, ton }: { texte: string; ton: 'succes' | 'neutre' | 'danger' | 'attention' }) {
  const s = useS(); const couleur = tons(useCouleurs())[ton];
  return <View style={[s.pastille, { borderColor: couleur }]}><Text style={[s.pastilleTexte, { color: couleur }]}>{texte}</Text></View>;
}

/** Badge du score qualité : seulement le palier excellent, pour ne pas transformer chaque carte en tableau de bord. */
export function BadgeScore({ palier }: { palier?: string }) {
  if (palier !== 'excellent') return null;
  return <Pastille texte="Excellent" ton="succes" />;
}

/** État du restaurant, au-dessus de son nom (nouveau design) : « Ouvert jusqu'à 23h », « Fermé »… */
export function StatutFiche({ restaurant: r, maintenant = new Date() }: { restaurant: RestaurantPublic; maintenant?: Date }) {
  const s = useS(); const c = useCouleurs();
  const etat = titreEtatRestaurant(r, COMMANDE_EN_LIGNE_DANS_APPLI); const horaire = libelleHoraire(r, maintenant); const statut = libelleStatut(r, maintenant);
  const couleur = tons(c)[etat.ton];
  return <View style={s.statut} accessible accessibilityLabel={[etat.texte, horaire, statut].filter(Boolean).join('. ')}><Icone nom="horloge" taille={14} couleur={couleur} /><Text style={[s.statutTexte, { color: couleur }]}>{horaire ?? etat.texte}</Text></View>;
}

/** Sous le nom : cuisine, quartier et note, horaires et minimum, puis le bandeau quand on ne peut pas commander. Le reste va après le menu (voir `InfosPratiques`). */
export function EnteteFiche({ restaurant: r }: { restaurant: RestaurantPublic }) {
  const s = useS();
  const note = libelleCoteRestaurant(r); const dispo = commandabilite(r, COMMANDE_EN_LIGNE_DANS_APPLI);
  const meta = [r.categorie, r.lieu, note].filter(Boolean).join(' · ');
  const bref = [r.horaires, (r.minimumCommandeGnf ?? 0) > 0 ? `Minimum ${gnf(r.minimumCommandeGnf as number)} (plats)` : null].filter(Boolean).join(' · ');
  // Sans note, « Nouveau » reste un badge ; avec une note, le badge « Nouveau » n'apparaît que s'il est donné par le serveur.
  const badges = badgesAffichables(r.badges).filter(b => note || b !== 'Nouveau');
  return <View style={s.entete}>
    {meta !== '' && <Text style={s.meta}>{meta}</Text>}
    {bref !== '' && <Text style={s.secondaire}>{bref}</Text>}
    {badges.length > 0 && <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{badges.map(b => <Pastille key={b} texte={b} ton="neutre" />)}</View>}
    {!dispo.commandable && <View accessibilityRole="alert" style={s.bandeau}><Text style={s.bandeauTitre}>{dispo.titre}</Text><Text style={s.bandeauTexte}>{dispo.message}</Text></View>}
  </View>;
}

/** Informations pratiques, après le menu : consignes, modes de commande, paiement. */
export function InfosPratiques({ restaurant: r }: { restaurant: RestaurantPublic }) {
  const s = useS();
  const moyens = moyensAffichables(r.moyensPaiement);
  const lignes: [string, string][] = [
    ...(r.consignes ? [['À savoir', r.consignes] as [string, string]] : []),
    ['Commande', `Commande ${PHRASE_MODES_COMMANDE}.`],
    ['Paiement', `${moyens.length ? moyens.join(', ') : 'À convenir avec le restaurant'}. Speedfood n’encaisse rien.`],
  ];
  return <View style={s.faits}>{lignes.map(([titre, texte], i) => <View key={titre} style={[s.fait, i > 0 && s.faitSuivant]}><Text accessibilityRole="header" style={s.faitTitre}>{titre}</Text><Text style={s.faitTexte}>{texte}</Text></View>)}</View>;
}

/**
 * Haut de fiche : la photo avec le retour et le partage par-dessus. Sans photo, il ne reste que la hauteur des boutons : le menu remonte (nouveau design).
 * L'image est décorative (le nom est écrit juste dessous) ; le bouton de retour garde son nom accessible « Retour aux restaurants ».
 */
export function HeroFiche({ url, nom, retour, partager }: { url?: string | null; nom: string; retour(): void; partager(): void }) {
  const s = useS(); const c = useCouleurs();
  const [echec, setEchec] = useState<string | null>(null);
  const [zoom, setZoom] = useState(false);
  const photo = url && echec !== url ? url : null;
  return <View style={photo ? s.hero : s.heroVide}>
    {photo ? <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Photo de ${nom}. Touchez pour agrandir.`} onPress={() => setZoom(true)}><Image source={{ uri: adresseVignette(photo) }} accessible={false} accessibilityIgnoresInvertColors resizeMode="cover" onError={() => setEchec(photo)} style={s.heroImage} /></Pressable> : null}
    {/* La photo du restaurant s'agrandit au toucher, avec le même zoom que les plats. */}
    <ZoomImage url={photo} nom={nom} visible={zoom} fermer={() => setZoom(false)} onErreur={() => setEchec(photo)} />
    <Pressable accessibilityRole="button" accessibilityLabel="Retour aux restaurants" onPress={retour} hitSlop={8} style={s.heroRetour}><Icone nom="retour" taille={22} couleur={c.encre} /></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={`Partager ${nom}`} onPress={partager} hitSlop={8} style={s.heroPartage}><Icone nom="partage" taille={22} couleur={c.encre} /></Pressable>
  </View>;
}

/**
 * Ligne d'un plat (nouveau design) : la photo à gauche, le texte au milieu, le « + » à droite. Le « + » reste HORS de la zone qui ouvre le détail, avec son nom
 * accessible « Ajouter X au panier » ; un plat épuisé ou non commandable est grisé. Les allergènes et suppléments se lisent dans le détail du plat.
 */
export function CartePlat({ plat: p, ajouter, desactive, maintenant = new Date(), commandable = true, motif = null, ouvrirDetail }: { plat: PlatCataloguePublic; ajouter(): void; desactive: boolean; maintenant?: Date; commandable?: boolean; motif?: string | null; ouvrirDetail?: () => void }) {
  const s = useS(); const c = useCouleurs();
  const promo = enPromo(p);
  const { detail, ...etatBrut } = etatPlat(p, maintenant);
  // Restaurant fermé ou en pause : le plat reste « au menu », mais on ne peut pas le commander ; « Disponible » à côté d'un « + » grisé se contredisait.
  const etat = !commandable && p.disponibilite === 'disponible' ? { texte: 'Au menu', ton: 'neutre' as typeof etatBrut.ton } : etatBrut;
  const bloque = desactive || !commandable || p.disponibilite === 'epuise';
  return <View style={s.plat}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={s.photoPlat}>{p.photoUrl ? <VignettePlat url={p.photoUrl} nom={p.nom} taille={64} illustrative={p.imageIllustrative === true} repereInteractif={!ouvrirDetail} /> : <Icone nom="plat" taille={24} couleur={c.secondaire} />}</View>
      <Pressable accessibilityRole={ouvrirDetail ? 'button' : undefined} accessibilityLabel={ouvrirDetail ? `Voir le détail de ${p.nom}${p.photoUrl ? ', photo agrandissable' : ''}` : undefined} disabled={!ouvrirDetail} onPress={ouvrirDetail} style={{ flex: 1, gap: 2 }}>
        <Text style={s.nom}>{p.nom}</Text>
        {p.description !== '' && <Text style={s.description} numberOfLines={2}>{p.description}</Text>}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={[s.prix, promo && { color: c.action }]}>{gnf(p.prixGnf)}</Text>
          {promo && <Text accessibilityLabel={`au lieu de ${gnf(p.prixNormalGnf!)}`} style={s.barre}>{gnf(p.prixNormalGnf!)}</Text>}
          {etat.texte !== 'Disponible' && <Pastille texte={etat.texte} ton={etat.ton} />}
        </View>
        {detail && <Text style={s.secondaire}>{detail}</Text>}
      </Pressable>
      {COMMANDE_EN_LIGNE_DANS_APPLI && <Bouton titre={p.disponibilite === 'epuise' ? `${p.nom} épuisé` : !commandable ? `${p.nom} : ${motif ?? 'commande indisponible'}` : `Ajouter ${p.nom} au panier`} icone="plus" iconeSeule variante={bloque ? 'contour' : 'plein'} disabled={bloque} onPress={ajouter} />}
    </View>
    {COMMANDE_EN_LIGNE_DANS_APPLI && !commandable && p.disponibilite !== 'epuise' && motif && <View style={s.motif} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Icone nom="horloge" taille={16} couleur={c.avertissement} /><Text style={s.motifTexte}>{motif}</Text></View>}
  </View>;
}
const useS = feuille(c => ({
  entete: { gap: 6 },
  statut: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: c.surfaceAlt },
  statutTexte: { fontFamily: polices.texte, fontSize: 13, fontWeight: '700' },
  meta: { color: c.secondaire, fontFamily: polices.texte, fontSize: 14, lineHeight: 20 },
  secondaire: { color: c.secondaire, fontFamily: polices.texte, fontSize: 13, lineHeight: 18 },
  hero: { height: 180, marginHorizontal: -16, marginTop: -16 },
  heroImage: { width: '100%', height: 180, backgroundColor: c.bordure },
  heroVide: { height: 48, marginBottom: -4 },
  heroRetour: { position: 'absolute', left: 14, top: 0, width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface },
  heroPartage: { position: 'absolute', right: 14, top: 0, width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface },
  plat: { paddingVertical: 12, gap: 8, borderBottomWidth: 1, borderBottomColor: c.bordure },
  photoPlat: { width: 64, height: 64, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceAlt, overflow: 'hidden' },
  nom: { color: c.encre, fontFamily: polices.texte, fontSize: 16, fontWeight: '700', lineHeight: 21 },
  description: { color: c.secondaire, fontFamily: polices.texte, fontSize: 14, lineHeight: 19 },
  prix: { color: c.encre, fontFamily: polices.texte, fontSize: 15, fontWeight: '700' },
  barre: { color: c.secondaire, fontFamily: polices.texte, fontSize: 13, textDecorationLine: 'line-through' },
  bandeau: { backgroundColor: c.avertissementFond, borderRadius: 14, padding: 12, gap: 4 }, bandeauTitre: { color: c.avertissement, fontFamily: polices.texte, fontSize: 15, fontWeight: '700' }, bandeauTexte: { color: c.avertissement, fontFamily: polices.texte, fontSize: 14, lineHeight: 20 },
  motif: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-end' }, motifTexte: { color: c.avertissement, fontFamily: polices.texte, fontSize: 13, fontWeight: '700' },
  faits: { borderWidth: 1, borderColor: c.bordure, borderRadius: 16, backgroundColor: c.surface, paddingHorizontal: 16 },
  fait: { paddingVertical: 12, gap: 4 }, faitSuivant: { borderTopWidth: 1, borderTopColor: c.bordure },
  faitTitre: { color: c.encre, fontFamily: polices.texte, fontSize: 15, fontWeight: '700' }, faitTexte: { color: c.secondaire, fontFamily: polices.texte, fontSize: 14, lineHeight: 20 },
  pastille: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 2, alignSelf: 'flex-start' }, pastilleTexte: { fontFamily: polices.texte, fontSize: 12, fontWeight: '700' },
}));
