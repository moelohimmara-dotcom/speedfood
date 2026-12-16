import { useEffect, useRef, useState, type PropsWithChildren, type ReactNode } from 'react';
import { Animated, Image, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View, type LayoutChangeEvent, type TextProps, type ViewStyle } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { dureeMouvement, polices } from './tokens';
import { palette, type Palette } from './apparence';
import { useMouvementReduit } from './mouvement';
import { Icone, type NomIcone } from './Icone';
import { useApplication } from '../etat/Application';
import { feuille, useCouleurs } from './theme';
export function Texte({ style, ...props }: TextProps) { const s = useSTheme(); return <Text {...props} style={[s.texte, style]} />; }
export function Titre({ children, petit = false }: PropsWithChildren<{ petit?: boolean }>) { const s = useSTheme(); return <Texte accessibilityRole="header" style={[s.titre, petit && { fontSize: 26, lineHeight: 32 }]}>{children}</Texte>; }
/**
 * Les cinq niveaux d'un bouton (un seul « plein » par écran, comme dans les applications actuelles) :
 * `plein` (action principale), `teinte` (action secondaire, c'est le sens de `secondaire`), `contour` (choix neutre), `texte` (action légère),
 * `danger` (destructif : contour rouge, jamais le rempli de l'action principale).
 */
export type VarianteBouton = 'plein' | 'teinte' | 'contour' | 'texte' | 'danger';
interface ApparenceBouton { fond: string; texte: string; bordure?: string; pression: string }
function apparence(c: Palette, v: VarianteBouton, disabled: boolean): ApparenceBouton {
  if (disabled) return { fond: v === 'texte' ? 'transparent' : c.desactiveFond, texte: c.desactiveTexte, pression: c.desactiveFond };
  switch (v) {
    case 'plein': return { fond: c.action, texte: c.surAction, pression: c.actionTeinteTexte };
    case 'teinte': return { fond: c.actionTeinte, texte: c.actionTeinteTexte, pression: c.bordure };
    case 'contour': return { fond: 'transparent', texte: c.encre, bordure: c.contour, pression: c.actionTeinte };
    case 'texte': return { fond: 'transparent', texte: c.action, pression: c.actionTeinte };
    case 'danger': return { fond: 'transparent', texte: c.danger, bordure: c.danger, pression: c.dangerFond };
  }
}
/** `libelle` : texte affiché quand il est plus court que le titre (le nom du plat est déjà au-dessus du bouton) ; le titre complet reste le nom accessible. */
export function Bouton({ titre, libelle, onPress, secondaire = false, variante, disabled = false, icone, iconeSeule = false, libelleCourt, testID, logo }: { titre: string; libelle?: string; onPress(): void; secondaire?: boolean; variante?: VarianteBouton; disabled?: boolean; icone?: NomIcone; iconeSeule?: boolean; libelleCourt?: string; testID?: string; /** Logo de marque (Google, Facebook) devant le texte, décoratif. */ logo?: ReactNode }) { const s = useSTheme(); const c = useCouleurs();
  // À certaines densités (440 ppp), Android perd une fraction de pixel sur la largeur mesurée : le dernier mot du libellé passait sur une ligne
  // invisible (« Ajouter au »). Une fois mesuré, le libellé reçoit 1 à 2 dp de marge.
  const texteAffiche = libelle ?? titre;
  const [mesure, setMesure] = useState<{ texte: string; minWidth: number } | null>(null);
  const mesurerLibelle = (e: LayoutChangeEvent) => { if (mesure?.texte !== texteAffiche) setMesure({ texte: texteAffiche, minWidth: Math.ceil(e.nativeEvent.layout.width) + 1 }); };
  const niveau: VarianteBouton = variante ?? (secondaire ? 'teinte' : 'plein');
  const a = apparence(c, niveau, disabled);
  if (libelleCourt && icone) {
    // Tuile d'accueil : icône au-dessus, mot court dessous ; le nom accessible reste le titre complet.
    return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} accessibilityLabel={titre} testID={testID} disabled={disabled} onPress={onPress}
      android_ripple={{ color: c.actionTeinte }}
      style={({ pressed }) => [s.boutonTuile, secondaire && s.boutonSecondaire, disabled && { backgroundColor: c.bordure }, pressed && { opacity: .85 }]}>
      <Icone nom={icone} couleur={c.action} taille={26} />
      <Texte style={{ color: c.encre, fontWeight: '700', fontSize: 12.5, textAlign: 'center' }}>{libelleCourt}</Texte>
    </Pressable>;
  }
  // Icône seule : le nom accessible reste le titre complet (jamais un bouton muet). Action principale : rond plein de 48 px (ajouter au panier) ;
  // sinon icône discrète sur zone de toucher de 48 px, qui se teinte au toucher (actualiser, retour, supprimer).
  const plein = niveau === 'plein';
  // Retour : flèche sombre, comme dans les applications courantes ; les autres icônes seules prennent la couleur de leur niveau.
  const couleurIcone = plein ? c.surAction : disabled ? c.desactiveTexte : niveau === 'danger' ? c.danger : niveau === 'teinte' || niveau === 'contour' || icone === 'retour' ? c.encre : c.action;
  // Une icône seule se place sans s'étirer : le retour à gauche, l'actualisation à droite.
  const placement = icone === 'actualiser' ? { alignSelf: 'flex-end' as const } : { alignSelf: 'flex-start' as const };
  if (iconeSeule && icone) {
    return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} accessibilityLabel={titre} testID={testID} disabled={disabled} onPress={onPress}
      android_ripple={{ color: a.pression, borderless: false }}
      style={({ pressed }) => [s.boutonIcone, placement, niveau === 'contour' && { borderWidth: 1.5, borderColor: disabled ? c.bordure : c.contour }, niveau === 'danger' && { borderWidth: 1.5, borderColor: disabled ? c.bordure : c.danger }, plein ? { backgroundColor: disabled ? c.desactiveFond : pressed ? a.pression : c.action } : { backgroundColor: pressed ? a.pression : niveau === 'teinte' && !disabled ? c.actionTeinte : 'transparent' }, pressed && { transform: [{ scale: .96 }] }]}>
      <Icone nom={icone} couleur={couleurIcone} taille={24} />
    </Pressable>;
  }
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} accessibilityLabel={titre} testID={testID} disabled={disabled} onPress={onPress}
    android_ripple={{ color: a.pression }}
    style={({ pressed }) => [s.bouton, { backgroundColor: pressed ? a.pression : a.fond }, a.bordure ? { borderWidth: 1.5, borderColor: a.bordure } : null, niveau === 'texte' && s.boutonTexte, niveau === 'texte' && icone === 'retour' && { alignSelf: 'flex-start' }, pressed && { transform: [{ scale: .985 }] }]}>
    {logo}{icone && <Icone nom={icone} couleur={a.texte} taille={22} />}
    <Texte onLayout={mesurerLibelle} style={[{ color: a.texte, fontWeight: '700', fontSize: 16, lineHeight: 22, textAlign: 'center', flexShrink: 1 }, mesure?.texte === texteAffiche && { minWidth: mesure.minWidth }]}>{libelle ?? titre}</Texte>
  </Pressable>;
}
/**
 * Ligne de navigation (écran Compte, réglages) : icône dans un rond teinté, titre, aide courte, flèche. Les lignes d'un même groupe se suivent dans une carte ;
 * `premiere` supprime le trait de séparation du haut. Remplace les gros boutons rouges qui ne sont pas des actions mais des destinations.
 */
export function LigneNavigation({ titre, sousTitre, icone, onPress, disabled = false, premiere = false, actif = false, testID }: { titre: string; sousTitre?: string; icone: NomIcone; onPress(): void; disabled?: boolean; premiere?: boolean; actif?: boolean; testID?: string }) { const s = useSTheme(); const c = useCouleurs();
  return <Pressable accessibilityRole="button" accessibilityLabel={sousTitre ? titre + '. ' + sousTitre : titre} accessibilityState={{ disabled, selected: actif }} testID={testID} disabled={disabled} onPress={onPress}
    android_ripple={{ color: c.actionTeinte }}
    style={({ pressed }) => [s.ligneNav, !premiere && { borderTopWidth: 1, borderTopColor: c.bordure }, actif && { backgroundColor: c.actionTeinte }, pressed && { backgroundColor: c.surfaceAlt }, disabled && { opacity: .5 }]}>
    <View style={[s.rondNav, actif && { backgroundColor: c.surface }]}><Icone nom={icone} couleur={c.action} taille={22} /></View>
    <View style={{ flex: 1, gap: 2 }}>
      <Texte style={{ fontWeight: '700', fontSize: 16, lineHeight: 22 }}>{titre}</Texte>
      {sousTitre ? <Texte style={{ color: c.secondaire, fontSize: 13, lineHeight: 18 }}>{sousTitre}</Texte> : null}
    </View>
    <Icone nom="chevron" couleur={c.secondaire} taille={20} />
  </Pressable>;
}
/**
 * Onglets à icônes seules (commutateur segmenté) : une icône par section, la section active en plein, le nom accessible dit toujours la section en toutes lettres.
 * L'écran qui l'utilise affiche le titre de la section active juste dessous : l'icône seule suffit pour choisir, le mot confirme où l'on est.
 */
export function OngletsIcones<T extends string>({ onglets, actif, choisir, desactive = false }: { onglets: ReadonlyArray<{ id: T; libelle: string; icone: NomIcone }>; actif: T; choisir(id: T): void; desactive?: boolean }) { const s = useSTheme(); const c = useCouleurs();
  return <View accessibilityRole="tablist" style={s.segments}>
    {onglets.map(o => {
      const selectionne = o.id === actif;
      return <Pressable key={o.id} accessibilityRole="tab" accessibilityLabel={o.libelle} accessibilityState={{ selected: selectionne, disabled: desactive }} disabled={desactive}
        android_ripple={{ color: c.actionTeinte, borderless: false }} onPress={() => choisir(o.id)}
        style={({ pressed }) => [s.segment, selectionne && { backgroundColor: c.action }, !selectionne && pressed && { backgroundColor: c.actionTeinte }, desactive && !selectionne && { opacity: .5 }]}>
        <Icone nom={o.icone} taille={24} couleur={selectionne ? c.surAction : c.secondaire} />
      </Pressable>;
    })}
  </View>;
}
/**
 * Fenêtre plein écran partagée (Paramètres et sous-pages) : fond de la palette, zone sûre, défilement, retour Android = `fermer`.
 * Remplace les `Modal` + `SafeAreaView` écrits à la main dans chaque écran.
 */
export function Fenetre({ visible, fermer, titre, children, retourLibelle = 'Fermer' }: PropsWithChildren<{ visible: boolean; fermer(): void; titre: string; retourLibelle?: string }>) {
  const s = useSTheme(); const c = useCouleurs();
  // Plein écran : la fenêtre couvre aussi la barre d'état et la barre de navigation d'Android (sinon la barre d'onglets de l'appli transparaît en bas),
  // avec ses propres zones sûres (une Modal est une racine à part : le fournisseur de l'appli ne l'atteint pas).
  return <Modal visible={visible} onRequestClose={fermer} animationType="slide" statusBarTranslucent navigationBarTranslucent><SafeAreaProvider><SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: c.fond }}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.fenetre}>
      <Bouton titre={retourLibelle} icone="retour" iconeSeule variante="texte" onPress={fermer} />
      <Texte accessibilityRole="header" style={s.titre}>{titre}</Texte>
      {children}
    </ScrollView>
  </SafeAreaView></SafeAreaProvider></Modal>;
}
/** Titre de groupe dans une page de réglages (« Général », « Avancé »…) : annoncé comme en-tête par TalkBack. */
export function Rubrique({ children }: PropsWithChildren) { const s = useSTheme(); return <Texte accessibilityRole="header" style={s.rubrique}>{children}</Texte>; }
/** Réglage simple et réversible : effet immédiat. L'état est annoncé (« activé ») ; la portée dit où il est gardé. */
export function LigneInterrupteur({ titre, aide, portee, valeur, changer, premiere = false, disabled = false }: { titre: string; aide?: string; portee?: string; valeur: boolean; changer(v: boolean): void; premiere?: boolean; disabled?: boolean }) {
  const s = useSTheme(); const c = useCouleurs();
  // Essai TalkBack 3.1.28 : seul le petit interrupteur réagissait (cible sous 48 dp) et la ligne se lisait en morceaux. Toute la ligne est
  // maintenant l'interrupteur : un seul élément pour TalkBack (titre, état, puis explication et portée), et un toucher n'importe où sur la ligne.
  const indication = [aide, portee].filter(Boolean).join('. ');
  return <Pressable accessibilityRole="switch" accessibilityLabel={titre} accessibilityHint={indication || undefined} accessibilityState={{ checked: valeur, disabled }}
    disabled={disabled} onPress={() => changer(!valeur)} android_ripple={{ color: c.actionTeinte }}
    style={({ pressed }) => [s.ligneReglage, !premiere && { borderTopWidth: 1, borderTopColor: c.bordure }, pressed && { backgroundColor: c.surfaceAlt }]}>
    <View style={{ flex: 1, gap: 2 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Texte style={{ fontWeight: '700', fontSize: 16, lineHeight: 22 }}>{titre}</Texte>
      {aide ? <Texte style={{ color: c.secondaire, fontSize: 14, lineHeight: 20 }}>{aide}</Texte> : null}
      {portee ? <Texte style={s.portee}>{portee}</Texte> : null}
    </View>
    <Switch importantForAccessibility="no-hide-descendants" accessibilityElementsHidden value={valeur} disabled={disabled} onValueChange={changer} trackColor={{ true: c.action, false: c.contour }} thumbColor={c.surface} />
  </Pressable>;
}
/** Choix unique (boutons radio) : le choix actif est coché ET marqué d'une coche, jamais par la seule couleur. */
export function ChoixUnique<T extends string>({ libelle, options, valeur, choisir }: { libelle: string; options: ReadonlyArray<{ id: T; titre: string; aide?: string; icone?: NomIcone }>; valeur: T; choisir(v: T): void }) {
  const s = useSTheme(); const c = useCouleurs();
  return <View accessibilityRole="radiogroup" accessibilityLabel={libelle} style={s.groupeNav}>
    {options.map((o, i) => { const actif = o.id === valeur;
      return <Pressable key={o.id} accessibilityRole="radio" accessibilityState={{ checked: actif }} accessibilityLabel={o.aide ? o.titre + '. ' + o.aide : o.titre} onPress={() => choisir(o.id)}
        android_ripple={{ color: c.actionTeinte }} style={({ pressed }) => [s.ligneReglage, i > 0 && { borderTopWidth: 1, borderTopColor: c.bordure }, actif && { backgroundColor: c.actionTeinte }, pressed && { backgroundColor: c.surfaceAlt }]}>
        <View style={[s.radio, { borderColor: actif ? c.action : c.champBordure }]}>{actif && <View style={[s.radioPoint, { backgroundColor: c.action }]} />}</View>
        {o.icone && <Icone nom={o.icone} couleur={actif ? c.actionTeinteTexte : c.encre} taille={22} />}
        <View style={{ flex: 1, gap: 2 }}>
          <Texte style={{ fontWeight: '700', fontSize: 16, lineHeight: 22, color: actif ? c.actionTeinteTexte : c.encre }}>{o.titre}</Texte>
          {o.aide ? <Texte style={{ color: actif ? c.actionTeinteTexte : c.secondaire, fontSize: 14, lineHeight: 20 }}>{o.aide}</Texte> : null}
        </View>
        {actif && <Icone nom="coche" couleur={c.actionTeinteTexte} taille={22} />}
      </Pressable>; })}
  </View>;
}
/** Carte qui regroupe des lignes de navigation. */
export function GroupeLignes({ children }: PropsWithChildren) { const s = useSTheme(); return <View style={s.groupeNav}>{children}</View>; }
export function Ecran({ children, retour = false, style }: PropsWithChildren<{ retour?: boolean; style?: ViewStyle }>) { const s = useSTheme(); const c = useCouleurs();
  const { statutSauvegarde, reessayerSauvegarde } = useApplication();
  return <View style={s.ecran}>
    <View style={s.entete}>
      {retour && <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace('/')} accessibilityRole="button" accessibilityLabel="Retour" style={s.touche}><Icone nom="retour" /></Pressable>}
      <Image source={require('../../assets/images/speedfood.png')} style={{ width: 34, height: 34, borderRadius: 10 }} accessibilityIgnoresInvertColors />
      <Texte style={{ fontFamily: polices.titre, fontSize: 25, fontWeight: '700' }}>Speedfood</Texte>
      <View style={{ flex: 1 }} /><View style={s.badge}><Texte style={{ fontSize: 11, fontWeight: '700' }}>DÉMO</Texte></View>
    </View>
    <View style={{ paddingHorizontal: 22, paddingVertical: 5, backgroundColor: statutSauvegarde === 'erreur' ? c.avertissementFond : c.fond }}>
      <Texte accessibilityLiveRegion="polite" style={{ color: statutSauvegarde === 'erreur' ? c.avertissement : c.secondaire, fontSize: 11, lineHeight: 17 }}>
        {{ pret: 'Données locales prêtes', enregistrement: 'Enregistrement sur cet appareil…', enregistre: 'Enregistré sur cet appareil', erreur: 'Non enregistré : vos changements restent en mémoire.' }[statutSauvegarde]}
      </Texte>
      {statutSauvegarde === 'erreur' && <Pressable onPress={reessayerSauvegarde} accessibilityRole="button" accessibilityLabel="Réessayer la sauvegarde" style={{ minHeight: 44, justifyContent: 'center' }}><Texte style={{ color: c.action, fontWeight: '700' }}>Réessayer la sauvegarde</Texte></Pressable>}
    </View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.contenu, style]}>
      {children}
      <Texte style={s.noteFin}>Version de démonstration · données fictives.{ '\n' }Aucune commande réelle ni paiement.</Texte>
    </ScrollView>
  </View>;
}
/**
 * Squelette de chargement : des barres qui respirent en opacité pendant une lecture (charte animations).
 * En mouvement réduit, le squelette est statique ; il ne remplace jamais un message d'état annoncé.
 */
export function Squelette({ lignes = 3 }: { lignes?: number }) { const c = useCouleurs();
  const reduit = useMouvementReduit();
  const opacite = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduit) { opacite.setValue(0.8); return; }
    const boucle = Animated.loop(Animated.sequence([
      Animated.timing(opacite, { toValue: 0.45, duration: dureeMouvement(reduit, 700), useNativeDriver: true }),
      Animated.timing(opacite, { toValue: 1, duration: dureeMouvement(reduit, 700), useNativeDriver: true }),
    ]));
    boucle.start();
    return () => boucle.stop();
  }, [reduit, opacite]);
  return <Animated.View accessibilityLabel="Chargement en cours" style={{ gap: 10, opacity: opacite }}>
    {Array.from({ length: lignes }, (_, i) => <View key={i} style={{ height: 16, borderRadius: 8, backgroundColor: c.bordure, width: i === lignes - 1 ? '55%' : '100%' }} />)}
  </Animated.View>;
}
export function EtatVide({ titre, message, action = 'Découvrir les restaurants', onPress = () => router.push('/') }: { titre: string; message: string; action?: string; onPress?: () => void }) { const s = useSTheme(); const c = useCouleurs();
  return <View style={{ gap: 18, paddingVertical: 36 }}><View style={s.pastille}><Icone nom="panier" taille={30} /></View><Titre>{titre}</Titre><Texte style={{ color: c.secondaire, lineHeight: 24 }}>{message}</Texte><Bouton titre={action} onPress={onPress} /></View>;
}
const fabriqueS = (c: Palette) => ({
  texte: { fontFamily: polices.texte, color: c.encre, fontSize: 16, lineHeight: 24 },
  titre: { fontFamily: polices.titre, fontWeight: '700', fontSize: 28, lineHeight: 34, color: c.encre },
  ecran: { flex: 1, backgroundColor: c.fond },
  entete: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 20, minHeight: 68, borderBottomColor: c.bordure, borderBottomWidth: 1 },
  contenu: { padding: 22, gap: 22, width: '100%', maxWidth: 660, alignSelf: 'center', paddingBottom: 30 },
  touche: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  bouton: { minHeight: 52, paddingHorizontal: 22, paddingVertical: 13, borderRadius: 26, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  boutonTexte: { minHeight: 48, paddingHorizontal: 14 },
  boutonSecondaire: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.encre },
  boutonIcone: { width: 48, height: 48, borderRadius: 24, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  ligneNav: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12 },
  rondNav: { width: 42, height: 42, borderRadius: 21, backgroundColor: c.actionTeinte, alignItems: 'center', justifyContent: 'center' },
  segments: { flexDirection: 'row', gap: 4, padding: 4, backgroundColor: c.surface, borderWidth: 1, borderColor: c.bordure, borderRadius: 28 },
  segment: { flex: 1, minHeight: 48, borderRadius: 24, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  groupeNav: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.bordure, borderRadius: 20, overflow: 'hidden' },
  boutonTuile: { flex: 1, minHeight: 76, backgroundColor: c.surface, borderWidth: 1, borderColor: c.bordure, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, paddingHorizontal: 4 },
  carte: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.bordure, borderRadius: 22, overflow: 'hidden' },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: { backgroundColor: c.mangue, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  note: { backgroundColor: c.avertissementFond, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: c.bordure },
  noteFin: { textAlign: 'center', fontSize: 12, lineHeight: 18, color: c.secondaire, paddingTop: 10 },
  pastille: { backgroundColor: c.mangue, borderRadius: 24, padding: 20, alignSelf: 'flex-start' },
  fenetre: { padding: 22, gap: 16, width: '100%', maxWidth: 660, alignSelf: 'center', paddingBottom: 48 },
  rubrique: { fontFamily: polices.texte, fontSize: 14, lineHeight: 20, fontWeight: '700', color: c.secondaire, letterSpacing: .3, paddingLeft: 4, marginTop: 6 },
  ligneReglage: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: c.surface },
  portee: { fontFamily: polices.texte, fontSize: 12, lineHeight: 17, fontWeight: '600', color: c.secondaire },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioPoint: { width: 10, height: 10, borderRadius: 5 },
} as const);
/** Feuille thémable : chaque composant ci-dessus se redessine au changement d'apparence. */
export const useSTheme = feuille(c => fabriqueS(c) as unknown as ReturnType<typeof fabriqueS>);
/** Ancienne feuille, CLAIRE et figée : seulement pour les écrans de démonstration non montés et les écrans pas encore migrés. */
export const s = StyleSheet.create(fabriqueS(palette('clair', 'rouge')));
