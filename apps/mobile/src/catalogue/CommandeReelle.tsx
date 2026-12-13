import { useEffect, useReducer, useRef, useState } from 'react';
import { libelleModeClient } from '../domaine/libelle-mode';
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { QuartierPublic } from '../../../../packages/shared/src/contracts/catalogue';
import { chiffrer, type PanierReel } from './panier-reel';
import type { PointLivraison } from './commande-reelle';
import { doitChargerQuartiers, estimationValable, filtrerQuartiers, fraisDeLEstimation, LIVRAISON_CLIENT_DISPONIBLE, TEXTE_PARTAGE_POSITION, totalEstime, validerSaisie } from './commande-reelle';
import { EXEMPLE_REPERE, PRECISIONS_MAX, REPERE_MAX } from '../../../../packages/shared/src/commande/adresse-livraison';
import { MESSAGE_POSITION_INDISPONIBLE, MESSAGE_POSITION_REFUSEE, lienCarte, situerClient } from '../connexion/position-client';
import { positionTelephoneAvecRepli } from '../connexion/position-telephone';
import { EnvoiCommande } from './envoi-commande';
import { COMMENTAIRE_PLATS_A_CONFIRMER, TEXTE_CONSENTEMENT, TITRE_PARCOURS, aideEnvoi, commandabilite, etapesParcours, nombreAConfirmer, phraseARegler } from './parcours-client';
import { creerLecteurCatalogue } from './client';
import { quartierDepuisZone } from './accueil';
import { manqueMinimumCommande, messageMinimumCommande } from '../../../../packages/shared/src/commande/regles-commande.ts';
import type { usePanierReel } from './usePanierReel';
import { gestion } from '../connexion/gestion';
import { useClavierFormulaire } from '../connexion/useClavierFormulaire';
import { polices } from '../design/tokens';
import { feuille, useCouleurs } from '../design/theme';
import { Bouton, type VarianteBouton } from '../design/Composants';
import type { NomIcone } from '../design/Icone';
import { VignettePlat } from './MentionIllustrative';
const gnf = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' GNF';
const lecteur = creerLecteurCatalogue();
const COLLATEUR_FR = new Intl.Collator('fr');
/** Bouton de l'écran de commande : le bouton canonique (cinq niveaux), comme partout ailleurs dans l'application. */
function Action({ titre, agir, disabled = false, secondaire = false, variante, icone, iconeSeule = false }: { titre: string; agir(): void; disabled?: boolean; secondaire?: boolean; variante?: VarianteBouton; icone?: NomIcone; iconeSeule?: boolean }) {
  return <Bouton titre={titre} onPress={agir} disabled={disabled} secondaire={secondaire} variante={variante} icone={icone} iconeSeule={iconeSeule} />;
}
function Choix({ titre, actif, desactive, agir, moitie = false }: { titre: string; actif: boolean; desactive: boolean; agir(): void; moitie?: boolean }) { const s = useSTheme();
  return <Pressable accessibilityRole="radio" accessibilityLabel={titre} accessibilityState={{ checked: actif, disabled: desactive }} disabled={desactive} onPress={agir} style={[s.choix, moitie ? s.choixMoitie : s.choixLigne, actif && s.choixActif, desactive && s.inactif]}><Text style={[s.choixTexte, !moitie && s.choixTexteLigne, actif && s.choixTexteActif]}>{titre}</Text></Pressable>;
}
type Quartiers = { etat: 'aucun' | 'chargement' | 'ok' | 'erreur'; liste: QuartierPublic[] };
/**
 * Validation d'une commande en RETRAIT (lot A) ou en LIVRAISON (lot B). Fenêtre du même type que le panier et le compte : l'application réelle ne monte pas de routeur.
 * Composant mince : toute la logique (clé d'idempotence, rejeu à l'identique, verrous, remise à zéro par compte, estimation de livraison) est dans `EnvoiCommande`.
 */
export function CommandeReelle({ ouvert, fermer, etat, ouvrirCompte, verifierCommandes, apresSucces, surVerrou, ajouterPlats, zoneAccueil = null }: {
  ouvert: boolean; fermer(): void; etat: ReturnType<typeof usePanierReel>;
  /** Zone choisie à l'accueil (« Commander à … ») : préremplit le quartier de livraison quand il n'y a pas d'ambiguïté. */
  zoneAccueil?: string | null;
  /** « + Ajouter des plats » : retour au menu du restaurant, le panier gardé (refonte du 29/11/2026 : panier et validation sur un seul écran). */
  ajouterPlats?(): void;
  ouvrirCompte(): void; verifierCommandes(): void; apresSucces(reference: string, envoye: PanierReel): void;
  /** Signale à l'écran parent quand l'envoi verrouille la fermeture (envoi en cours ou état incertain). */
  surVerrou?(verrouille: boolean): void;
}) { const s = useSTheme(); const c = useCouleurs();
  const [, redessiner] = useReducer((n: number) => n + 1, 0);
  const machine = useRef<EnvoiCommande | null>(null);
  if (!machine.current) { machine.current = new EnvoiCommande({ envoyer: p => gestion.creerCommande(p), estimer: (r, q, t) => gestion.estimerLivraison(r, q, t), livraisonDisponible: LIVRAISON_CLIENT_DISPONIBLE }); machine.current.surChangement = redessiner; }
  const m = machine.current;
  m.lierCompte(gestion.identifiant, gestion.deconnexions);
  const [quartiers, setQuartiers] = useState<Quartiers>({ etat: 'aucun', liste: [] });
  const [recherche, setRecherche] = useState('');
  const [essaiQuartiers, setEssaiQuartiers] = useState(0);
  const [lecturePosition, setLecturePosition] = useState(false);
  const [messagePosition, setMessagePosition] = useState<string | null>(null);
  const plats = etat.menu?.plats ?? [];
  const bilan = chiffrer(etat.panier, plats);
  const connectee = gestion.connectee;
  const { erreurs } = validerSaisie({ nom: m.nom, telephone: m.telephone, consentement: m.consentement, mode: m.mode, adresse: m.adresse, quartierId: m.quartierId, position: m.position });
  const panierPret = !!etat.panier.lignes.length && bilan.total !== null && !etat.lecture && !etat.erreurLecture && !etat.erreur;
  const peutEnvoyer = m.peutEnvoyer(etat.panier, plats, connectee, panierPret);
  const verrouille = m.verrouille;
  useEffect(() => { surVerrou?.(verrouille); }, [verrouille]);
  const livraison = m.mode === 'livraison';
  const estimation = estimationValable(m.estimation, etat.panier.restaurantId, m.quartierId, bilan.total, m.position) ? m.estimation.estimation : null;
  const frais = fraisDeLEstimation(estimation);
  const total = totalEstime(bilan.total, livraison ? frais : 0);
  // Restaurant fermé ou en pause depuis l'ajout au panier : l'écran le dit et ne laisse pas envoyer (le serveur refuserait de toute façon).
  const dispo = etat.menu ? commandabilite(etat.menu.restaurant) : null;
  const bloque = dispo !== null && !dispo.commandable;
  // Minimum de commande du restaurant (règle du 29/11/2026) : affiché avant, l'envoi reste bloqué tant qu'il manque un montant (le serveur le revérifie).
  const minimumGnf = etat.menu?.restaurant.minimumCommandeGnf ?? 0;
  const manqueMinimum = bilan.total !== null ? manqueMinimumCommande(bilan.total, minimumGnf) : null;
  const aConfirmer = nombreAConfirmer(bilan.lignes.map(l => l.plat));
  const aRegler = phraseARegler(livraison ? total : bilan.total);
  const quartierChoisi = quartiers.liste.find(q => q.id === m.quartierId) ?? null;
  // Livraison : le quartier choisi à l'accueil est proposé d'office (une fois par ouverture), jamais par-dessus un choix ou une position.
  const zoneAppliquee = useRef(false);
  useEffect(() => { if (!ouvert) zoneAppliquee.current = false; }, [ouvert]);
  useEffect(() => {
    if (!ouvert || zoneAppliquee.current || m.mode !== 'livraison' || quartiers.etat !== 'ok' || m.quartierId || m.position || verrouille) return;
    zoneAppliquee.current = true;
    const q = quartierDepuisZone(quartiers.liste, zoneAccueil);
    if (q) m.saisir('quartierId', q.id);
  }, [ouvert, m.mode, quartiers.etat, zoneAccueil]);
  // Liste des quartiers : lue seulement au PREMIER passage en livraison (jamais en retrait) ; pas de cache entre deux ouvertures de l'écran la route étant `no-store` ; son échec n'empêche pas le retrait.
  useEffect(() => {
    if (!doitChargerQuartiers(ouvert, m.mode, quartiers.etat)) return;
    let actif = true; setQuartiers(q => ({ ...q, etat: 'chargement' }));
    lecteur.listerQuartiers().then(l => { if (actif) setQuartiers({ etat: 'ok', liste: [...l.quartiers].sort((a, b) => COLLATEUR_FR.compare(a.libelle, b.libelle)) }); }, () => { if (actif) setQuartiers({ etat: 'erreur', liste: [] }); });
    return () => { actif = false; setQuartiers(q => q.etat === 'chargement' ? { etat: 'aucun', liste: [] } : q); }; // lecture interrompue (écran fermé, retour au retrait) : à refaire au prochain passage en livraison
  }, [ouvert, livraison, essaiQuartiers]);
  // Frais de livraison : recalculés quand le quartier, le sous-total, le restaurant ou la connexion changent ; la dernière demande remplace les précédentes.
  useEffect(() => { if (ouvert) void m.actualiserEstimation(etat.panier, plats, connectee, panierPret); }, [ouvert, m.mode, m.quartierId, m.position?.latitude, m.position?.longitude, bilan.total, etat.panier.restaurantId, connectee, panierPret, m.etatEstimation, verrouille]);
  /** Demande la position au téléphone (autorisation « pendant l'utilisation », une seule lecture) : elle remplace le quartier. Refus ou panne : un message, le quartier reste possible. */
  async function utiliserMaPosition() {
    if (lecturePosition || verrouille) return;
    setLecturePosition(true); setMessagePosition(null);
    const r = await situerClient(positionTelephoneAvecRepli);
    setLecturePosition(false);
    if (r.genre === 'ok') m.saisirPosition(r.point);
    else setMessagePosition((r.genre === 'refusee' ? MESSAGE_POSITION_REFUSEE : MESSAGE_POSITION_INDISPONIBLE) + ' Vous pouvez aussi choisir votre quartier.');
  }
  async function envoyer() {
    const avant = etat.panier; // ce qui part : mémorisé pour « Commander à nouveau » (le panier est vidé juste après)
    const r = await m.envoyer(etat.panier, plats, etat.vider, connectee, panierPret);
    if (r.type === 'succes') { apresSucces(r.reference, avant); }
    else if (r.type === 'session_changee') verifierCommandes();
  }
  const fermerSiPossible = () => { if (m.peutFermer()) fermer(); };
  const k = useClavierFormulaire();
  const propositions = quartiers.etat === 'ok' ? filtrerQuartiers(quartiers.liste, recherche) : [];
  return <Modal visible={ouvert} onRequestClose={fermerSiPossible} animationType="slide"><SafeAreaView style={s.page}><ScrollView ref={k.defilement} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={[s.contenu, k.margeBasse(22)]}>
    <Action titre="Retour au panier" variante="texte" icone="retour" iconeSeule agir={fermerSiPossible} disabled={verrouille} />
    <Text accessibilityRole="header" style={s.titre}>Votre commande</Text>
    <Text style={s.texte}>{etat.menu?.restaurant.nom ?? 'Votre panier'} · {libelleModeClient(m.mode)}</Text>
    {!connectee && <View style={s.carte}><Text accessibilityRole="alert" style={s.texte}>Connectez-vous pour envoyer votre commande.</Text><Action titre="Ouvrir mon compte" agir={ouvrirCompte} /></View>}
    {LIVRAISON_CLIENT_DISPONIBLE ? <View accessibilityRole="radiogroup" style={s.rangee}>
      <Choix moitie titre="À emporter" actif={!livraison} desactive={verrouille} agir={() => m.saisir('mode', 'retrait')} />
      <Choix moitie titre="Livraison" actif={livraison} desactive={verrouille} agir={() => m.saisir('mode', 'livraison')} />
    </View> : <Text style={s.secondaire}>La livraison n’est pas encore disponible dans l’application : vous retirez votre commande au restaurant.</Text>}
    <View style={s.carte}>
      <Text accessibilityRole="header" style={s.nom}>Vos plats</Text>
      {bilan.lignes.map(l => <View key={'ligne-' + l.cle} style={s.lignePlat}>
        <VignettePlat url={l.plat?.photoUrl} nom={l.plat?.nom ?? 'Plat'} taille={48} illustrative={l.plat?.imageIllustrative === true} />
        <View style={{ flex: 1, gap: 2 }}><Text style={s.ligneNom}>{l.plat?.nom ?? 'Plat à vérifier'}</Text>{l.options.length > 0 && <Text style={s.secondaire}>Avec : {l.options.map(o => o.nom).join(', ')}</Text>}<Text style={s.prixLigne}>{l.prixUnitaire !== null ? gnf(l.prixUnitaire * l.quantite) : 'Prix à vérifier'}</Text></View>
        <View style={s.quantite}>
          <Action titre={`Retirer une portion de ${l.plat?.nom ?? 'ce plat'}`} icone="moins" iconeSeule variante="texte" disabled={verrouille || etat.lecture} agir={() => etat.quantite(l.cle, l.quantite - 1)} />
          <Text accessibilityLabel={`${l.quantite} portion${l.quantite > 1 ? 's' : ''}`} style={s.quantiteTexte}>{l.quantite}</Text>
          <Action titre={`Ajouter une portion de ${l.plat?.nom ?? 'ce plat'}`} icone="plus" iconeSeule variante="texte" disabled={verrouille || etat.lecture || !l.plat || l.plat.disponibilite === 'epuise' || l.quantite >= 30} agir={() => etat.quantite(l.cle, l.quantite + 1)} />
        </View>
      </View>)}
      {ajouterPlats && <Action titre="Ajouter des plats" icone="plus" variante="texte" disabled={verrouille} agir={ajouterPlats} />}
      <Text accessibilityRole="header" style={s.total}>{bilan.total === null ? 'Total à vérifier' : `Sous-total : ${gnf(bilan.total)}`}</Text>
      {livraison && bilan.total !== null && <>
        {m.etatEstimation === 'calcul' && <View accessibilityLiveRegion="polite" style={s.attente}><ActivityIndicator color={c.action} /><Text style={s.texte}>Calcul des frais de livraison…</Text></View>}
        {estimation?.statut === 'ok' && <Text accessibilityLiveRegion="polite" style={s.texte}>Frais de livraison estimés : {estimation.fraisGnf === 0 ? 'offerts' : gnf(estimation.fraisGnf)} · environ {estimation.dureeMinutes} min</Text>}
        {estimation?.statut === 'non_calcule' && <Text accessibilityLiveRegion="polite" style={s.texte}>Frais de livraison : à convenir avec le restaurant (non calculés par l’application).</Text>}
        {total !== null && <Text accessibilityRole="header" style={s.total}>Total estimé : {gnf(total)}</Text>}
      </>}
      <Text style={s.secondaire}>{livraison ? 'Livraison : frais estimés ; s’ils changent à l’envoi, on vous demande de confirmer.' : 'À emporter : pas de frais de livraison.'} Le restaurant confirmera le prix et la disponibilité à réception. Vous le réglez directement.</Text>
    </View>
    {bloque && <View accessibilityRole="alert" style={s.alerte}><Text style={s.alerteTitre}>{dispo.titre}</Text><Text style={s.alerteTexte}>{dispo.message} Votre panier est gardé.</Text></View>}
    <View style={s.carte}>
      <Text accessibilityRole="header" style={s.nom}>{TITRE_PARCOURS}</Text>
      {etapesParcours(etat.menu?.restaurant.moyensPaiement).map(e => <View key={e.numero} style={s.etape}>
        <View style={s.etapeNumero} accessibilityElementsHidden importantForAccessibility="no"><Text style={s.etapeNumeroTexte}>{e.numero}</Text></View>
        <View style={{ flex: 1, gap: 2 }}><Text style={s.etapeTitre}>{e.titre}</Text><Text style={s.etapeTexte}>{e.texte}</Text></View>
      </View>)}
      {aRegler && <Text style={s.etapeTitre}>{aRegler}</Text>}
      {aConfirmer > 0 && <Text style={s.secondaire}>{COMMENTAIRE_PLATS_A_CONFIRMER(aConfirmer)}</Text>}
    </View>
    {!panierPret && !verrouille && <Text accessibilityRole="alert" style={s.texte}>{etat.panier.lignes.length ? 'Les prix doivent être relus avant l’envoi. Retournez au panier et actualisez-le.' : 'Votre panier est vide.'}</Text>}
    <Text style={s.texte}>Votre nom</Text>
    <TextInput ref={k.reference('nom')} onFocus={k.auFocus('nom')} onBlur={k.auBlur} accessibilityLabel="Votre nom" value={m.nom} onChangeText={v => m.saisir('nom', v)} editable={!verrouille} autoComplete="name" returnKeyType="next" maxLength={120} style={s.champ} />
    {m.nom !== '' && erreurs.nom && <Text accessibilityRole="alert" style={s.secondaire}>{erreurs.nom}</Text>}
    <Text style={s.texte}>Téléphone</Text>
    <TextInput ref={k.reference('telephone')} onFocus={k.auFocus('telephone')} onBlur={k.auBlur} accessibilityLabel="Téléphone" placeholder="Exemple : 622 12 34 56" value={m.telephone} onChangeText={v => m.saisir('telephone', v)} editable={!verrouille} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={30} style={s.champ} />
    {m.telephone !== '' && erreurs.telephone && <Text accessibilityRole="alert" style={s.secondaire}>{erreurs.telephone}</Text>}
    {livraison && <>
      <Text accessibilityRole="header" style={s.nom}>Où livrer ?</Text>
      <View style={s.carte}>
        <Action titre={m.position ? 'Actualiser ma position' : 'Utiliser ma position'} secondaire disabled={verrouille || lecturePosition} agir={() => { void utiliserMaPosition(); }} />
        {lecturePosition && <View accessibilityLiveRegion="polite" style={s.attente}><ActivityIndicator color={c.action} /><Text style={s.texte}>Recherche de votre position…</Text></View>}
        {messagePosition && <Text accessibilityRole="alert" style={s.texte}>{messagePosition}</Text>}
        {m.position ? <>
          <Text accessibilityLiveRegion="polite" style={s.nom}>Position trouvée</Text>
          <Text style={s.texte}>Livraison à cet endroit, à environ 10 m près. Ce n’est pas le bon ? Actualisez votre position ou choisissez plutôt votre quartier.</Text>
          <Action titre="Vérifier sur la carte" secondaire agir={() => { void Linking.openURL(lienCarte(m.position as PointLivraison)).catch(() => undefined); }} />
          <Action titre="Retirer ma position" variante="texte" disabled={verrouille} agir={() => m.saisirPosition(null)} />
        </> : <Text style={s.secondaire}>{TEXTE_PARTAGE_POSITION}</Text>}
      </View>
      <Text style={s.texte}>{m.position ? 'Ou choisissez plutôt votre quartier' : 'Ou choisissez votre quartier'}</Text>
      {quartierChoisi && <Text accessibilityLiveRegion="polite" style={s.nom}>{quartierChoisi.libelle}</Text>}
      {quartiers.etat === 'chargement' && <View style={s.attente}><ActivityIndicator color={c.action} /><Text style={s.texte}>Chargement des quartiers…</Text></View>}
      {quartiers.etat === 'erreur' && <View style={s.carte}><Text accessibilityRole="alert" style={s.texte}>Impossible de charger la liste des quartiers. Vous pouvez partager votre position ou commander à emporter.</Text><Action titre="Réessayer la liste des quartiers" secondaire agir={() => { setQuartiers({ etat: 'aucun', liste: [] }); setEssaiQuartiers(n => n + 1); }} /></View>}
      {quartiers.etat === 'ok' && <>
        <TextInput ref={k.reference('quartier')} onFocus={k.auFocus('quartier')} onBlur={k.auBlur} accessibilityLabel="Rechercher votre quartier" placeholder="Rechercher votre quartier" value={recherche} onChangeText={setRecherche} editable={!verrouille} autoCorrect={false} style={s.champ} />
        {/* Quartier déjà choisi (ou position) : la liste se replie ; taper dans la recherche la rouvre pour changer. */}
        {((!m.position && !m.quartierId) || recherche.trim() !== '') && propositions.map(q => <Choix key={q.id} titre={q.libelle} actif={q.id === m.quartierId} desactive={verrouille} agir={() => { m.saisir('quartierId', q.id); setRecherche(''); }} />)}
        {recherche.trim() !== '' && propositions.length === 0 && <Text accessibilityRole="alert" style={s.secondaire}>Aucun quartier ne correspond. Essayez une autre orthographe.</Text>}
        {recherche.trim() === '' && !quartierChoisi && !m.position && <Text style={s.secondaire}>Saisissez le début du nom de votre quartier pour le trouver.</Text>}
      </>}
      {(m.quartierId || m.position) && m.etatEstimation === 'erreur' && <View style={s.carte}><Text accessibilityRole="alert" style={s.texte}>{m.messageEstimation}</Text><Action titre="Recalculer les frais de livraison" secondaire disabled={verrouille} agir={() => m.relancerEstimation()} /></View>}
      <Text style={s.texte}>{m.position ? 'Repère connu près de chez vous (facultatif)' : 'Repère connu près de chez vous'}</Text>
      <TextInput ref={k.reference('repere')} onFocus={k.auFocus('repere')} onBlur={k.auBlur} accessibilityLabel="Repère connu près de chez vous" placeholder={'Exemple : ' + EXEMPLE_REPERE} value={m.repere} onChangeText={v => m.saisir('repere', v)} editable={!verrouille} maxLength={REPERE_MAX} multiline style={s.champ} />
      {m.repere !== '' && m.erreursAdresse.repere ? <Text accessibilityRole="alert" style={s.secondaire}>{m.erreursAdresse.repere}</Text> : <Text style={s.secondaire}>{m.position ? 'Le livreur voit votre position sur la carte ; un repère l’aide à vous trouver plus vite.' : 'Un lieu que tout le monde connaît près de chez vous : c’est ce qui permet au livreur de vous trouver.'}</Text>}
      <Text style={s.texte}>Précisions (facultatif)</Text>
      <TextInput ref={k.reference('precisions')} onFocus={k.auFocus('precisions')} onBlur={k.auBlur} accessibilityLabel="Précisions pour le livreur" placeholder="Couleur du portail, étage, nom sur la porte" value={m.precisions} onChangeText={v => m.saisir('precisions', v)} editable={!verrouille} maxLength={PRECISIONS_MAX} multiline style={s.champ} />
      {m.erreursAdresse.precisions && <Text accessibilityRole="alert" style={s.secondaire}>{m.erreursAdresse.precisions}</Text>}
    </>}
    <Text style={s.texte}>Code promo (facultatif)</Text>
    <TextInput ref={k.reference('codePromo')} onFocus={k.auFocus('codePromo')} onBlur={k.auBlur} accessibilityLabel="Code promo" placeholder="Exemple : BIENVENUE10" value={m.codePromo} onChangeText={v => m.saisir('codePromo', v)} editable={!verrouille} autoCapitalize="characters" autoCorrect={false} maxLength={32} style={s.champ} />
    {m.codePromo.trim() !== '' && <Text style={s.secondaire}>La remise est vérifiée à l’envoi : si le code n’est pas valable, on vous dit pourquoi et rien n’est envoyé.</Text>}
    <Pressable accessibilityRole="checkbox" accessibilityLabel={TEXTE_CONSENTEMENT} accessibilityState={{ checked: m.consentement, disabled: verrouille }} disabled={verrouille} onPress={() => m.saisir('consentement', !m.consentement)} style={s.consentement}>
      <View style={[s.case, m.consentement && s.caseCochee]}>{m.consentement && <Text style={s.coche}>✓</Text>}</View>
      <Text style={s.consentementTexte}>{TEXTE_CONSENTEMENT}</Text>
    </Pressable>
    {m.phase === 'envoi' && <View accessibilityLiveRegion="polite" style={s.attente}><ActivityIndicator color={c.action} /><Text style={s.texte}>Envoi de votre commande…</Text></View>}
    {m.message && <Text accessibilityRole="alert" style={s.texte}>{m.message}</Text>}
    {m.phase === 'incertain' && <View style={s.carte}>
      <Text style={s.texte}>Si vous réessayez, la même demande est renvoyée : vous ne risquez pas de commande en double.</Text>
      <Action titre="Réessayer" agir={() => { void envoyer(); }} />
      <Action titre="Vérifier mes commandes" secondaire agir={verifierCommandes} />
      {!m.abandonDemande ? <Action titre="Modifier ma commande" secondaire agir={() => m.demanderAbandon()} /> : <>
        <Text accessibilityRole="alert" style={s.texte}>Si la commande précédente a été enregistrée, en envoyer une autre créerait un doublon. Vérifiez d’abord vos commandes.</Text>
        <Action titre="Je confirme : elle n’a pas été enregistrée" variante="danger" agir={() => m.confirmerAbandon()} />
        <Action titre="Non, garder mon envoi" secondaire agir={() => m.annulerAbandon()} /></>}
    </View>}
  </ScrollView>
    {m.phase !== 'incertain' && <View style={s.pied}>
      <Bouton titre={m.phase === 'envoi' ? 'Envoi en cours…' : 'Envoyer ma commande'} libelle={m.phase !== 'envoi' && (livraison ? total : bilan.total) !== null ? `Envoyer ma commande · ${gnf((livraison ? total : bilan.total) as number)}` : undefined} disabled={!peutEnvoyer || bloque || manqueMinimum !== null} onPress={() => { void envoyer(); }} />
      <Text accessibilityLiveRegion="polite" style={s.piedTexte}>{manqueMinimum !== null ? messageMinimumCommande(minimumGnf, manqueMinimum) : aideEnvoi({ connectee, bloque, consentement: m.consentement, peutEnvoyer })}</Text>
    </View>}
  </SafeAreaView></Modal>;
}
const useSTheme = feuille(c => ({
  page: { flex: 1, backgroundColor: c.fond }, contenu: { padding: 22, gap: 16, width: '100%', maxWidth: 620, alignSelf: 'center' },
  titre: { fontFamily: polices.titre, fontWeight: '700', fontSize: 28, lineHeight: 34, color: c.encre },
  lignePlat: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.bordure },
  ligneNom: { fontFamily: polices.texte, fontSize: 15, fontWeight: '700', color: c.encre },
  quantite: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: c.contour, borderRadius: 26 }, quantiteTexte: { minWidth: 22, textAlign: 'center', fontFamily: polices.texte, fontSize: 16, fontWeight: '700', color: c.encre },
  pied: { gap: 6, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, borderTopWidth: 1, borderTopColor: c.bordure, backgroundColor: c.surface }, piedTexte: { fontFamily: polices.texte, fontSize: 12, color: c.secondaire, textAlign: 'center' }, nom: { fontFamily: polices.titre, fontSize: 21, color: c.encre },
  // Montants : DM Sans 700, chiffres à largeur fixe demandés (les montants restent alignés quand les quantités changent, si la police les fournit).
  total: { fontFamily: polices.texte, fontWeight: '700', fontSize: 18, lineHeight: 24, color: c.encre, fontVariant: ['tabular-nums'] },
  prixLigne: { fontFamily: polices.texte, fontWeight: '600', fontSize: 14, lineHeight: 20, color: c.encre, fontVariant: ['tabular-nums'] },
  texte: { fontFamily: polices.texte, fontSize: 16, lineHeight: 24, color: c.encre }, secondaire: { fontFamily: polices.texte, fontSize: 12, lineHeight: 19, color: c.secondaire },
  carte: { padding: 18, gap: 12, backgroundColor: c.surface, borderRadius: 22, borderWidth: 1, borderColor: c.bordure },
  champ: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.champBordure, borderRadius: 16, padding: 16, minHeight: 54, fontFamily: polices.texte, fontSize: 16, color: c.encre },
  bouton: { backgroundColor: c.action, minHeight: 48, padding: 14, borderRadius: 26, alignItems: 'center', justifyContent: 'center' }, inactif: { opacity: 0.5 },
  boutonTexte: { fontFamily: polices.texte, color: c.surface, fontWeight: '700' },
  rangee: { flexDirection: 'row', gap: 12 },
  choixMoitie: { flex: 1 },
  // Liste de choix (quartiers) : des lignes, texte à gauche, pas des pilules d'action.
  choixLigne: { borderRadius: 14, alignItems: 'flex-start', paddingVertical: 12, paddingHorizontal: 16 },
  choixTexteLigne: { textAlign: 'left' },
  // Sélecteur (retrait ou livraison, quartier…) : un choix, pas une action. L'option retenue est teintée et cerclée ; le seul bouton plein de l'écran reste « Envoyer ma commande ».
  choix: { minHeight: 48, padding: 14, borderRadius: 26, borderWidth: 1.5, borderColor: c.contour, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }, choixActif: { backgroundColor: c.actionTeinte, borderColor: c.action },
  choixTexte: { fontFamily: polices.texte, color: c.encre, fontWeight: '700', textAlign: 'center' }, choixTexteActif: { color: c.actionTeinteTexte },
  consentement: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  case: { width: 28, height: 28, borderRadius: 8, borderWidth: 2, borderColor: c.action, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface }, caseCochee: { backgroundColor: c.action },
  coche: { color: c.surface, fontWeight: '700' }, consentementTexte: { flex: 1, fontFamily: polices.texte, fontSize: 14, lineHeight: 21, color: c.encre },
  attente: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  alerte: { padding: 16, gap: 4, backgroundColor: c.avertissementFond, borderRadius: 16 }, alerteTitre: { fontFamily: polices.texte, fontSize: 16, fontWeight: '700', color: c.avertissement }, alerteTexte: { fontFamily: polices.texte, fontSize: 14, lineHeight: 20, color: c.avertissement },
  etape: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' }, etapeNumero: { width: 28, height: 28, borderRadius: 14, backgroundColor: c.mangue, alignItems: 'center', justifyContent: 'center' }, etapeNumeroTexte: { fontFamily: polices.texte, fontWeight: '700', fontSize: 14, color: c.encre },
  etapeTitre: { fontFamily: polices.texte, fontWeight: '700', fontSize: 15, lineHeight: 22, color: c.encre }, etapeTexte: { fontFamily: polices.texte, fontSize: 14, lineHeight: 21, color: c.encre },
}));
