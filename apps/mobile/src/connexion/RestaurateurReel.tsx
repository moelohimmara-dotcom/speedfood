import { COMMANDE_EN_LIGNE_DANS_APPLI } from '../catalogue/mode-reservation';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Action } from './BoutonAction';
import { OngletsIcones } from '../design/Composants';
import { ServiceMenuReel } from './ServiceMenuReel';
import { ReservationsRestaurateurReel } from './ReservationsRestaurateurReel';
import { HistoriqueReel } from './HistoriqueReel';
import { ActiviteReel } from './ActiviteReel';
import { EtatPublicationReel } from './EtatPublicationReel';
import { ScoreRestaurateurReel } from './ScoreRestaurateurReel';
import { SurveillanceCommandes } from './surveillance-commandes';
import { veilleNative } from '../../modules/speedfood-veille/src/index';
import { ReglagesTelephone } from './ReglagesTelephone';
import {
  AIDE_ALERTE_ARRIERE_PLAN, BOUTON_ALERTE_NON, BOUTON_ALERTE_OUI, LIBELLE_ALERTE_ARRIERE_PLAN, TEXTE_QUESTION_ALERTE, TITRE_QUESTION_ALERTE,
  doitPoserQuestionAlerte, ecrireChoixAlerte, lireChoixAlerte, veilleDoitTourner,
} from './alerte-arriere-plan';
import { stockagePreferences } from './stockage-preferences';
import { AIDE_POSTE_FIXE_RESTAURATEUR, AIDE_SON, CLE_POSTE_FIXE_RESTAURATEUR, CLE_SON_RESTAURATEUR, LIBELLE_POSTE_FIXE_RESTAURATEUR, LIBELLE_SON, doitSonner, ecranRestaurateurAllume, ecrirePreference, lireActifParDefaut } from './preferences-poste';
import { VisiteGuidee } from './VisiteReel';
import { LIBELLES_SECTIONS, SECTIONS_RESTAURATEUR, peutChangerDeSection, type SectionRestaurateur } from './serviceRestaurateur';
import { ErreurConnexion } from './client';
import { gestion } from './gestion';
import {
  CONFIRMATIONS, ETAT_REPOS, MESSAGE_DEJA_PAYEE, actionLivraisonDe, annulationRefuseePourPaiement, chiffresDuCode, ErreurRestaurateur, actionVerrouillee, actionsAffichees, actionsPossibles, documentsDisponibles, evoluer, formaterGnf, formulaireOuvert, grouper, libelleDocument, libelleStatut, libellePaiement, ligneClient, ligneLivraison, lignesRecapProposition, preparerCodeLivraison,
  type ActionRestaurateur, type ChampProposition, type CommandeRestaurateur, type EtatAction, type EvenementAction, type ListeRestaurateur, type TypeDocument,
} from './restaurateur';
import { MOTIFS_ECHEC_APP, lireMotifEchecApp, type MotifEchecApp } from '../../../../packages/shared/src/contracts/restaurant-livraison.ts';
import { cibleDefilement, margeBasseClavier } from './clavier';
import { polices } from '../design/tokens';
import { libelleModeClient } from '../domaine/libelle-mode';
import { Icone, type NomIcone } from '../design/Icone';
import { feuille, useCouleurs } from '../design/theme';

/** Icône de chaque onglet de l'espace restaurateur (même famille visuelle que l'accueil client). */
export const ICONES_SECTIONS: Record<SectionRestaurateur, NomIcone> = {
  commandes: 'liste', service: 'engrenage', menu: 'plat', historique: 'horloge', activite: 'document',
};

/**
 * Espace restaurateur (lots D1 à D4a), trois sections en haut de l'écran : « Commandes » (ci-dessous), « Service » et « Menu » (voir ServiceMenuReel.tsx). Commandes : les commandes de MON restaurant en trois groupes (À traiter, En cours, Historique), actualisation MANUELLE (aucun rafraîchissement
 * automatique, aucune notification ici), boutons Accepter, Refuser, Marquer prête, Marquer terminée, et Paiement reçu / non reçu pour un paiement DÉCLARÉ par code marchand
 * Annuler la commande, et Proposer un autre prix (formulaire à trois champs, récapitulatif « ancien prix → nouveau prix », confirmation avant l'envoi). Le refus, l'annulation et le
 * « non reçu » demandent une confirmation. Aucun bouton « espèces » : Speedfood ne manipule jamais d'espèces. Depuis le lot D5, la LIVRAISON par le restaurant : « Parti livrer », « Livrée » (code à 4 chiffres du client,
 * clavier numérique, champ visible clavier ouvert) et « Annuler la livraison » (avec confirmation), selon l'état que le serveur a donné.
 * Toute règle (verrou, un seul essai, relecture après réponse incertaine) est dans `restaurateur.ts` ; cet écran n'envoie jamais le restaurant (le serveur le tire du compte).
 */
export function RestaurateurReel({ fermer, signalerOccupe }: { fermer(): void; signalerOccupe?(occupe: boolean): void }) { const s = useSTheme(); const c = useCouleurs();
  const [liste, setListe] = useState<ListeRestaurateur | null>(null);
  const [luLe, setLuLe] = useState<string | null>(null);
  const [lecture, setLecture] = useState(0);
  const [etat, setEtat] = useState<EtatAction>(ETAT_REPOS);
  const [erreur, setErreur] = useState<string | null>(null);
  const [chargement, setChargement] = useState(true);
  const [section, setSection] = useState<SectionRestaurateur | 'reservations'>(COMMANDE_EN_LIGNE_DANS_APPLI ? 'commandes' : 'reservations');
  // Codes de remise TAPÉS (par commande) : uniquement dans l'écran, jamais dans la machine d'états ni dans un message ; effacés dès l'envoi et dès que la commande n'est plus « en route ».
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [erreursCode, setErreursCode] = useState<Record<string, string>>({});
  // Documents (lot 2, C5) : émission séparée de la machine des commandes — un seul essai, puis la liste est relue pour montrer le numéro attribué.
  const [docOccupe, setDocOccupe] = useState(false);
  const [docMessage, setDocMessage] = useState('');
  const docEnCours = useRef(false);
  async function emettreDocument(o: CommandeRestaurateur, type: TypeDocument) {
    if (docEnCours.current || envoiEnCours.current) return;
    docEnCours.current = true; setDocOccupe(true); setDocMessage('');
    try {
      await gestion.emettreDocumentRestaurateur(o.id, type);
      try { accepterListe(await gestion.commandesRestaurant()); setDocMessage((type === 'recu' ? 'Reçu établi' : 'Facture établie') + ' pour ' + o.reference + ' : la liste a été relue.'); }
      catch { setDocMessage((type === 'recu' ? 'Reçu établi' : 'Facture établie') + ' pour ' + o.reference + '. Actualisez la liste pour voir son numéro.'); }
    } catch (e) { setDocMessage(e instanceof ErreurRestaurateur || e instanceof ErreurConnexion ? e.message : 'Impossible d’établir ce document. Réessayez.'); }
    finally { docEnCours.current = false; if (actif.current) setDocOccupe(false); }
  }
  const [serviceOuvert, setServiceOuvert] = useState(false);
  const [historiqueOuvert, setHistoriqueOuvert] = useState(false);
  const [activiteOuverte, setActiviteOuverte] = useState(false);
  const [visiteOuverte, setVisiteOuverte] = useState(false);
  const [serviceOccupe, setServiceOccupe] = useState(false);
  const [reservationsOuvert, setReservationsOuvert] = useState(!COMMANDE_EN_LIGNE_DANS_APPLI);
  const [reservationsOccupe, setReservationsOccupe] = useState(false);
  const etatRef = useRef<EtatAction>(ETAT_REPOS);
  const lectureRef = useRef(0);
  const actif = useRef(true);
  const envoiEnCours = useRef(false);
  const lectureEnCours = useRef(false);
  // Clavier (lot D3b) : marge basse = hauteur du clavier sous Android, défilement vers le champ actif (voir clavier.ts).
  const defilement = useRef<ScrollView>(null);
  const champActif = useRef<TextInput | null>(null);
  const [hauteurClavier, setHauteurClavier] = useState(0);
  function defilerVersChampActif() {
    const champ = champActif.current; const zone = defilement.current;
    const contenu = zone && (zone as unknown as { getInnerViewRef?: () => unknown }).getInnerViewRef?.();
    if (!champ || !zone || !contenu) return;
    try { champ.measureLayout(contenu as never, (_x, y) => { zone.scrollTo({ y: cibleDefilement(y), animated: true }); }, () => {}); } catch { /* mesure impossible : l'écran reste utilisable en défilant à la main */ }
  }
  useEffect(() => {
    const montre = Keyboard.addListener('keyboardDidShow', e => { setHauteurClavier(e.endCoordinates?.height ?? 0); setTimeout(defilerVersChampActif, 80); });
    const cache = Keyboard.addListener('keyboardDidHide', () => setHauteurClavier(0));
    return () => { montre.remove(); cache.remove(); };
  }, []);
  const champs = useRef<Record<string, TextInput | null>>({});
  const auFocus = (nom: string) => () => { champActif.current = champs.current[nom] ?? null; setTimeout(defilerVersChampActif, 80); };
  const auBlur = () => { champActif.current = null; };
  const reference = (nom: string) => (t: TextInput | null) => { champs.current[nom] = t; };

  function appliquer(ev: EvenementAction) { const suivant = evoluer(etatRef.current, ev); etatRef.current = suivant; if (actif.current) setEtat(suivant); }
  /** Une liste relue qui montre la commande déjà proposée, traitée ou disparue ferme le formulaire de proposition : il ne reste jamais ouvert, invisible, à bloquer l'écran. */
  function fermerFormulaireSiPerime(l: ListeRestaurateur) {
    const e = etatRef.current;
    if (e.phase !== 'saisie' && e.phase !== 'recapitulatif') return;
    const o = l.commandes.find(x => x.id === e.commandeId);
    if (!o || !actionsPossibles(o).includes('proposer')) appliquer({ type: 'annuler_confirmation' });
  }
  function oublierCode(commandeId: string) { setCodes(x => { if (!(commandeId in x)) return x; const n = { ...x }; delete n[commandeId]; return n; }); setErreursCode(x => { if (!(commandeId in x)) return x; const n = { ...x }; delete n[commandeId]; return n; }); }
  /** Un code tapé pour une commande dont la livraison n'est plus « en route » n'a plus lieu d'être : il est effacé. */
  function purgerCodes(l: ListeRestaurateur) { const enRoute = new Set(l.commandes.filter(x => x.livraison?.statut === 'vers_client').map(x => x.id)); setCodes(x => Object.fromEntries(Object.entries(x).filter(([id]) => enRoute.has(id)))); setErreursCode(x => Object.fromEntries(Object.entries(x).filter(([id]) => enRoute.has(id)))); }
  // Alerte de nouvelle commande (C11, premier plan) : chaque liste lue passe par la surveillance portée de l'ancienne appli ; le bandeau ne parle que sur une vraie alerte.
  const surveillanceRef = useRef(new SurveillanceCommandes());
  const [alerteCommande, setAlerteCommande] = useState<string | null>(null);
  // Réglages du téléphone (G23) : son et poste fixe, actifs tant qu'on ne les coupe pas. Le son passe par une référence : la relecture de 15 s garde la fonction du premier rendu.
  const sonRef = useRef(true);
  const [sonActif, setSonActif] = useState(true);
  const [posteFixe, setPosteFixe] = useState(true);
  useEffect(() => {
    let vivant = true;
    void lireActifParDefaut(stockagePreferences, CLE_SON_RESTAURATEUR).then(v => { if (vivant) { sonRef.current = v; setSonActif(v); } });
    void lireActifParDefaut(stockagePreferences, CLE_POSTE_FIXE_RESTAURATEUR).then(v => { if (vivant) setPosteFixe(v); });
    return () => { vivant = false; };
  }, []);
  // Poste fixe : l'écran de la console reste allumé tant que l'espace est ouvert ; il est relâché à la fermeture.
  useEffect(() => {
    void veilleNative.garderEcranAllume(ecranRestaurateurAllume(posteFixe));
    return () => { void veilleNative.garderEcranAllume(false); };
  }, [posteFixe]);
  const [alerteFermee, setAlerteFermee] = useState<boolean | null>(null);
  const [choixAlerteLu, setChoixAlerteLu] = useState(false);
  useEffect(() => { let vivant = true; void lireChoixAlerte(stockagePreferences).then(v => { if (vivant) { setAlerteFermee(v); setChoixAlerteLu(true); } }); return () => { vivant = false; }; }, []);
  function choisirAlerte(v: boolean) { setAlerteFermee(v); void ecrireChoixAlerte(stockagePreferences, v); }
  function changerSon(v: boolean) { sonRef.current = v; setSonActif(v); void ecrirePreference(stockagePreferences, CLE_SON_RESTAURATEUR, v); }
  function changerPosteFixe(v: boolean) { setPosteFixe(v); void ecrirePreference(stockagePreferences, CLE_POSTE_FIXE_RESTAURATEUR, v); }
  function accepterListe(l: ListeRestaurateur) { lectureRef.current++; if (!actif.current) return; fermerFormulaireSiPerime(l); purgerCodes(l); setLecture(lectureRef.current); setListe(l); setLuLe(new Date().toLocaleTimeString('fr-FR')); setErreur(null);
    const tour = surveillanceRef.current.tourListe(l, Date.now());
    if (tour.genre === 'suite') {
      if (tour.alerter) {
        setAlerteCommande(tour.aTraiter.length === 1 ? 'Nouvelle commande à traiter : ' + tour.aTraiter[0].reference + '.' : tour.aTraiter.length + ' commandes à traiter, dont ' + tour.aTraiter[0].reference + '.');
        // Veille native (C11/C12, prototype) : sonnerie et écran allumé quand le module est présent ; sinon le bandeau ci-dessus suffit.
        if (COMMANDE_EN_LIGNE_DANS_APPLI && doitSonner(sonRef.current)) void veilleNative.alerterVeilleRestaurateur(tour.aTraiter.length, tour.aTraiter[0].reference);
      }
      else if (tour.aTraiter.length === 0) setAlerteCommande(null);
    }
  }
  function messageErreur(e: unknown) { return e instanceof ErreurRestaurateur || e instanceof ErreurConnexion ? e.message : 'Impossible de lire les commandes. Réessayez.'; }

  /** Lecture MANUELLE de la liste (ouverture de l'écran et bouton « Actualiser »). Un seul essai ; une panne laisse la liste précédente. */
  async function actualiser() {
    if (lectureEnCours.current || envoiEnCours.current) return;
    lectureEnCours.current = true; setChargement(true); setErreur(null);
    try { accepterListe(await gestion.commandesRestaurant()); }
    catch (e) { if (actif.current) setErreur(messageErreur(e)); }
    finally { lectureEnCours.current = false; if (actif.current) setChargement(false); }
  }
  /** Relecture silencieuse de la veille : même lecture, sans indicateur ; une panne laisse la liste affichée. */
  async function chargerSilencieux() {
    if (lectureEnCours.current || envoiEnCours.current) return;
    lectureEnCours.current = true;
    try { accepterListe(await gestion.commandesRestaurant()); } catch { /* la liste affichée reste la vérité de l'écran */ }
    finally { lectureEnCours.current = false; }
  }
  useEffect(() => { actif.current = true; void actualiser(); return () => { actif.current = false; }; }, []);
  // Veille au premier plan (C11/C12, prototype) : service natif démarré à l'ouverture, relecture silencieuse toutes les 15 secondes
  // (même discipline qu'ailleurs : un seul essai, une panne laisse la liste). Arrêt à la fermeture de l'espace.
  useEffect(() => {
    const minuteur = setInterval(() => { void chargerSilencieux(); }, 15_000);
    return () => { clearInterval(minuteur); void veilleNative.arreterVeilleRestaurateur(); };
  }, []);
  // Alerte application fermée (G24) : le service de veille ne tourne en permanence que si le restaurateur l'a demandé (choix gardé sur l'appareil) ;
  // sans cela, seule une vraie alerte le réveille, application ouverte. Dans tous les cas il s'arrête à la fermeture de l'espace.
  useEffect(() => {
    if (!veilleDoitTourner(alerteFermee)) return;
    void veilleNative.demarrerVeilleRestaurateur();
    return () => { void veilleNative.arreterVeilleRestaurateur(); };
  }, [alerteFermee]);

  /** UN SEUL essai. Ensuite la liste est relue pour savoir ce que le serveur a vraiment enregistré ; jamais de relance automatique. */
  async function envoyer(commande: CommandeRestaurateur, action: ActionRestaurateur, codeLivraison?: string, motifEchec?: MotifEchecApp) {
    if (envoiEnCours.current || lectureEnCours.current) return;
    const avant = etatRef.current;
    appliquer({ type: 'envoyer', commandeId: commande.id, action, lecture: lectureRef.current, paiementStatut: commande.paiementStatut, paiementMode: commande.paiementMode, codeValide: codeLivraison !== undefined, motifValide: lireMotifEchecApp(motifEchec) !== null });
    if (etatRef.current === avant || etatRef.current.phase !== 'envoi') return;
    envoiEnCours.current = true;
    oublierCode(commande.id);
    try {
      let echec: ErreurRestaurateur | null = null; let session: string | null = null;
      const enEnvoi = etatRef.current;
      try {
        if (action === 'proposer') {
          // Les montants envoyés sont ceux du récapitulatif confirmé, portés par l'état d'envoi ; le client les revérifie encore avant le réseau.
          if (enEnvoi.phase !== 'envoi' || !enEnvoi.valeurs) throw new ErreurRestaurateur('refus', 'La proposition n’a pas pu être préparée. Recommencez.');
          await gestion.proposerRestaurateur(commande.id, enEnvoi.valeurs);
        } else if (actionLivraisonDe(action) !== null) {
          // Livraison (lot D5) : l'identifiant vient de la livraison que le serveur a donnée pour CETTE commande ; le code, déjà validé, part une seule fois puis est effacé de l'écran.
          const demande = actionLivraisonDe(action); const livraison = commande.livraison;
          if (!demande || !livraison) throw new ErreurRestaurateur('local', 'La livraison de cette commande n’est pas lisible. Actualisez la liste.');
          await gestion.actionLivraisonRestaurateur(livraison.id, demande, demande === 'livree' ? codeLivraison : undefined, demande === 'non_aboutie' ? motifEchec : undefined);
        } else await gestion.actionRestaurateur(commande.id, action);
      }
      catch (e) { if (e instanceof ErreurRestaurateur) echec = e; else session = e instanceof ErreurConnexion ? e.message : 'Impossible de terminer cette opération. Réessayez.'; }
      appliquer({ type: 'repondre', erreur: echec, sessionTerminee: session });
      let relue: CommandeRestaurateur | null | undefined;
      if (session === null) {
        try { const l = await gestion.commandesRestaurant(); accepterListe(l); relue = l.commandes.find(x => x.id === commande.id) ?? null; }
        catch { relue = undefined; }
      }
      appliquer({ type: 'relire', relue, lecture: lectureRef.current });
    } finally { envoiEnCours.current = false; }
  }

  const verrou = actionVerrouillee(etat, lecture);
  const occupe = chargement || etat.phase === 'envoi' || etat.phase === 'relecture';
  // Le parent ignore le retour Android pendant l'envoi : l'écran ne doit pas être démonté avant le verdict.
  const envoiOuRelecture = etat.phase === 'envoi' || etat.phase === 'relecture';
  useEffect(() => { signalerOccupe?.(envoiOuRelecture || serviceOccupe || reservationsOccupe); return () => signalerOccupe?.(false); }, [envoiOuRelecture, serviceOccupe, reservationsOccupe]);
  const verdict = etat.phase === 'verdict' ? etat : null;

  const bloque = occupe || verrou || formulaireOuvert(etat);
  const saisir = (champ: ChampProposition) => (valeur: string) => appliquer({ type: 'saisir', champ, valeur });

  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
  <ScrollView ref={defilement} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets contentContainerStyle={[s.contenu, { paddingBottom: 22 + margeBasseClavier(hauteurClavier, Platform.OS) }]}>
    <View style={s.entete}>
      <Action titre="Retour au compte" variante="texte" icone="retour" iconeSeule agir={fermer} disabled={etat.phase === 'envoi' || etat.phase === 'relecture' || serviceOccupe || reservationsOccupe} />
      <Action titre="Visite guidée" variante="texte" icone="aide" iconeSeule agir={() => setVisiteOuverte(true)} />
    </View>
    <Text accessibilityRole="header" style={s.titre}>Espace restaurateur</Text>
    <VisiteGuidee ouvert={visiteOuverte} variante="restaurateur" fermer={() => setVisiteOuverte(false)} />
    <EtatPublicationReel />
    {COMMANDE_EN_LIGNE_DANS_APPLI && <ScoreRestaurateurReel />}
    <OngletsIcones desactive={!peutChangerDeSection(envoiOuRelecture, serviceOccupe || reservationsOccupe)} actif={section} onglets={[...SECTIONS_RESTAURATEUR.filter(x => COMMANDE_EN_LIGNE_DANS_APPLI || (x !== 'commandes' && x !== 'historique' && x !== 'activite')).map(x => ({ id: x as SectionRestaurateur | 'reservations', libelle: LIBELLES_SECTIONS[x], icone: ICONES_SECTIONS[x] })), { id: 'reservations' as const, libelle: 'Réservations', icone: 'horloge' as const }]}
      choisir={x => { setSection(x); if (x === 'service' || x === 'menu') setServiceOuvert(true); if (x === 'historique') setHistoriqueOuvert(true); if (x === 'activite') setActiviteOuverte(true); if (x === 'reservations') setReservationsOuvert(true); }} />
    <View style={s.ligneTitre}>
      <Text accessibilityRole="header" style={[s.nom, { flex: 1 }]}>{section === 'reservations' ? 'Réservations' : LIBELLES_SECTIONS[section]}</Text>
      {section === 'commandes' && <Action titre="Actualiser les commandes" variante="texte" icone="actualiser" iconeSeule agir={() => { void actualiser(); }} disabled={occupe} />}
    </View>
    {serviceOuvert && section !== 'historique' && section !== 'activite' && <View style={section === 'menu' || section === 'service' ? undefined : s.masque}><ServiceMenuReel section={section === 'menu' ? 'menu' : 'service'} clavier={{ reference, auFocus, auBlur }} allerAuMenu={() => setSection('menu')} signalerOccupe={setServiceOccupe} /></View>}
    {section === 'service' && <ReglagesTelephone titre="Réglages de ce téléphone" lignes={[
      ...(COMMANDE_EN_LIGNE_DANS_APPLI ? [{ cle: 'son', libelle: LIBELLE_SON, aide: AIDE_SON, actif: sonActif, changer: changerSon }] : []),
      { cle: 'poste-fixe', libelle: LIBELLE_POSTE_FIXE_RESTAURATEUR, aide: AIDE_POSTE_FIXE_RESTAURATEUR, actif: posteFixe, changer: changerPosteFixe },
      ...(COMMANDE_EN_LIGNE_DANS_APPLI ? [{ cle: 'alerte-fermee', libelle: LIBELLE_ALERTE_ARRIERE_PLAN, aide: AIDE_ALERTE_ARRIERE_PLAN, actif: alerteFermee === true, changer: choisirAlerte }] : []),
    ]} />}
    {section === 'historique' && historiqueOuvert && <HistoriqueReel />}
    {section === 'activite' && activiteOuverte && <ActiviteReel />}
    {reservationsOuvert && <View style={section === 'reservations' ? undefined : s.masque}><ReservationsRestaurateurReel session={gestion} clavier={{ reference, auFocus, auBlur }} signalerOccupe={setReservationsOccupe} /></View>}
    {section === 'commandes' && <>
    {doitPoserQuestionAlerte(alerteFermee, choixAlerteLu) && <View style={s.invite}>
      <Text accessibilityRole="header" style={s.nom}>{TITRE_QUESTION_ALERTE}</Text>
      <Text style={s.texte}>{TEXTE_QUESTION_ALERTE}</Text>
      <Action titre={BOUTON_ALERTE_OUI} agir={() => choisirAlerte(true)} />
      <Action titre={BOUTON_ALERTE_NON} secondaire agir={() => choisirAlerte(false)} />
    </View>}
    {liste?.restaurant && <Text style={s.texte}>{liste.restaurant.nom}{liste.restaurant.accepteCommandes ? '' : ' · n’accepte pas de commandes pour le moment'}</Text>}
    {alerteCommande && <Text accessibilityRole="alert" style={s.alerte}>{alerteCommande}</Text>}
    {occupe && <><ActivityIndicator color={c.action} /><Text accessibilityLiveRegion="polite" style={s.texte}>{etat.phase === 'envoi' ? 'Envoi de votre réponse…' : etat.phase === 'relecture' ? 'Relecture des commandes…' : 'Lecture des commandes…'}</Text></>}
    {erreur && <Text accessibilityRole="alert" style={s.texte}>{erreur}</Text>}
    {liste && liste.livraisonsIllisibles > 0 && <Text accessibilityRole="alert" style={s.texte}>{liste.livraisonsIllisibles === 1 ? 'La livraison d’une commande est illisible' : 'Les livraisons de ' + liste.livraisonsIllisibles + ' commandes sont illisibles'} : ses boutons de livraison sont masqués. Actualisez la liste ou ouvrez Speedfood sur le site.</Text>}
    {liste && liste.illisibles > 0 && <Text accessibilityRole="alert" style={s.texte}>{liste.illisibles === 1 ? '1 commande est illisible dans l’application' : liste.illisibles + ' commandes sont illisibles dans l’application'} : ouvrez Speedfood sur le site pour {liste.illisibles === 1 ? 'la' : 'les'} voir et {liste.illisibles === 1 ? 'la' : 'les'} traiter.</Text>}
    {luLe && <Text style={s.secondaire}>Liste lue à {luLe}. Elle ne se met pas à jour toute seule : actualisez pour voir les nouvelles commandes.</Text>}
    {verdict && <Text accessibilityRole={verdict.verdict.genre === 'confirme' ? undefined : 'alert'} accessibilityLiveRegion="polite" style={s.texte}>{verdict.verdict.message}</Text>}
    {docMessage !== '' && <Text accessibilityLiveRegion="polite" style={s.texte}>{docMessage}</Text>}
    {liste && grouper(liste.commandes).map(g => <View key={g.groupe} style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={s.nom}>{g.titre} ({g.commandes.length})</Text>
      {g.commandes.length === 0 && <Text style={s.secondaire}>Aucune commande.</Text>}
      {g.commandes.map(o => {
        const possibles = actionsAffichees(o, etat);
        const confirmation = etat.phase === 'confirmation' && etat.commandeId === o.id && possibles.includes(etat.action) ? etat : null;
        const formulaire = (etat.phase === 'saisie' || etat.phase === 'recapitulatif') && etat.commandeId === o.id && possibles.includes('proposer') ? etat : null;
        const paiement = libellePaiement(o);
        return <View key={o.id} style={s.carte}>
          <Text style={s.nom}>{o.reference}{o.estTest ? ' · TEST' : ''}</Text>
          <Text style={s.texte}>{libelleStatut(o)}</Text>
          <Text style={s.texte}>{libelleModeClient(o.mode, o.tableNumero)} · {new Date(o.creeLe).toLocaleString('fr-FR')}</Text>
          <Text selectable style={s.texte}>{ligneClient(o)}</Text>
          {o.clientAdresse && <Text style={s.texte}>{o.clientAdresse}</Text>}
          {o.lignes.map((l, i) => <Text key={i} style={s.texte}>{l.quantite} × {l.nom}{l.options.length > 0 ? ' (' + l.options.join(', ') + ')' : ''} · {(l.prixGnf * l.quantite).toLocaleString('fr-FR')} GNF</Text>)}
          <Text style={s.nom}>{o.totalGnf.toLocaleString('fr-FR')} GNF</Text>
          {ligneLivraison(o) && <Text style={s.texte}>{ligneLivraison(o)}</Text>}
          {libelleDocument('recu', o.documents.recu) && <Text style={s.texte}>{libelleDocument('recu', o.documents.recu)}</Text>}
          {libelleDocument('facture', o.documents.facture) && <Text style={s.texte}>{libelleDocument('facture', o.documents.facture)}</Text>}
          {!confirmation && !formulaire && documentsDisponibles(o).map(t => <Action key={t} titre={(t === 'recu' ? 'Établir le reçu numéroté ' : 'Établir une facture ') + o.reference} secondaire disabled={bloque || docOccupe} icone="document" agir={() => { void emettreDocument(o, t); }} />)}
          {paiement && <Text style={s.texte}>{paiement}</Text>}
          {paiement && possibles.includes('paiement_recu') && <Text style={s.secondaire}>Comparez avec le SMS de confirmation de votre opérateur avant de valider.</Text>}
          {confirmation && confirmation.action in CONFIRMATIONS && <>
            <Text accessibilityRole="alert" style={s.texte}>{CONFIRMATIONS[confirmation.action as keyof typeof CONFIRMATIONS].question}</Text>
            {confirmation.action === 'livraison_non_aboutie'
              ? (Object.keys(MOTIFS_ECHEC_APP) as MotifEchecApp[]).map(m => <Action key={m} titre={MOTIFS_ECHEC_APP[m]} disabled={occupe || verrou} agir={() => { void envoyer(o, 'livraison_non_aboutie', undefined, m); }} />)
              : <Action titre={CONFIRMATIONS[confirmation.action as keyof typeof CONFIRMATIONS].oui} disabled={occupe || verrou} agir={() => { void envoyer(o, confirmation.action); }} />}
            <Action titre={CONFIRMATIONS[confirmation.action as keyof typeof CONFIRMATIONS].non} secondaire disabled={occupe} agir={() => appliquer({ type: 'annuler_confirmation' })} />
          </>}
          {formulaire && formulaire.phase === 'saisie' && <View style={s.formulaire}>
            <Text accessibilityRole="header" style={s.nom}>Proposer un autre prix</Text>
            <Text style={s.secondaire}>Prix actuels : sous-total {formaterGnf(formulaire.actuel.sousTotalGnf)} GNF, frais de livraison {formaterGnf(formulaire.actuel.fraisGnf)} GNF. Le client devra accepter cette nouvelle version avant toute préparation. S’il refuse ou ne répond pas à temps, la commande sera annulée sans frais.</Text>
            <Text style={s.texte}>Nouveau sous-total (GNF)</Text>
            <TextInput ref={reference('sousTotal')} onFocus={auFocus('sousTotal')} onBlur={auBlur} accessibilityLabel={'Nouveau sous-total en GNF, commande ' + o.reference} style={s.champ} keyboardType="number-pad" autoCorrect={false} maxLength={14} value={formulaire.brouillon.sousTotal} onChangeText={saisir('sousTotal')} editable={!occupe} />
            {formulaire.erreurs.sousTotal && <Text accessibilityRole="alert" style={s.erreurChamp}>{formulaire.erreurs.sousTotal}</Text>}
            <Text style={s.texte}>Nouveaux frais de livraison (GNF)</Text>
            <TextInput ref={reference('frais')} onFocus={auFocus('frais')} onBlur={auBlur} accessibilityLabel={'Nouveaux frais de livraison en GNF, commande ' + o.reference} style={s.champ} keyboardType="number-pad" autoCorrect={false} maxLength={14} value={formulaire.brouillon.frais} onChangeText={saisir('frais')} editable={!occupe} />
            {formulaire.erreurs.frais && <Text accessibilityRole="alert" style={s.erreurChamp}>{formulaire.erreurs.frais}</Text>}
            <Text style={s.texte}>Conditions modifiées (facultatif)</Text>
            <TextInput ref={reference('conditions')} onFocus={auFocus('conditions')} onBlur={auBlur} accessibilityLabel={'Conditions modifiées, commande ' + o.reference} style={[s.champ, s.champLong]} multiline maxLength={500} value={formulaire.brouillon.conditions} onChangeText={saisir('conditions')} editable={!occupe} placeholder="Ex. : un plat est remplacé par…" />
            {formulaire.erreurs.conditions && <Text accessibilityRole="alert" style={s.erreurChamp}>{formulaire.erreurs.conditions}</Text>}
            {formulaire.erreurs.general && <Text accessibilityRole="alert" style={s.erreurChamp}>{formulaire.erreurs.general}</Text>}
            <Action titre="Continuer" disabled={occupe || verrou} agir={() => appliquer({ type: 'valider_saisie' })} />
            <Action titre="Fermer" secondaire disabled={occupe} agir={() => appliquer({ type: 'annuler_confirmation' })} />
          </View>}
          {formulaire && formulaire.phase === 'recapitulatif' && <View style={s.formulaire}>
            <Text accessibilityRole="header" style={s.nom}>Vérifiez la proposition</Text>
            {lignesRecapProposition(formulaire.recap).map(l => <Text key={l} style={s.texte}>{l}</Text>)}
            {formulaire.recap.conditions && <Text style={s.texte}>Conditions : {formulaire.recap.conditions}</Text>}
            <Text accessibilityRole="alert" style={s.texte}>La proposition sera envoyée au client, qui doit l’accepter avant toute préparation. Envoyer ?</Text>
            <Action titre="Envoyer la proposition" disabled={occupe || verrou} agir={() => { void envoyer(o, 'proposer'); }} />
            <Action titre="Modifier" secondaire disabled={occupe} agir={() => appliquer({ type: 'modifier_saisie' })} />
            <Action titre="Fermer" secondaire disabled={occupe} agir={() => appliquer({ type: 'annuler_confirmation' })} />
          </View>}
          {!confirmation && !formulaire && possibles.includes('accepter') && <Action titre={'Accepter ' + o.reference} disabled={bloque} agir={() => { void envoyer(o, 'accepter'); }} />}
          {!confirmation && !formulaire && possibles.includes('proposer') && <Action titre={'Proposer un autre prix ' + o.reference} secondaire disabled={bloque} agir={() => appliquer({ type: 'ouvrir_proposition', commandeId: o.id, actuel: { sousTotalGnf: o.sousTotalGnf, fraisGnf: o.fraisGnf }, lecture })} />}
          {!confirmation && !formulaire && possibles.includes('refuser') && <Action titre={'Refuser ' + o.reference} secondaire disabled={bloque} agir={() => appliquer({ type: 'demander_confirmation', commandeId: o.id, action: 'refuser', lecture })} />}
          {!confirmation && !formulaire && possibles.includes('prete') && <Action titre={'Marquer prête ' + o.reference} disabled={bloque} agir={() => { void envoyer(o, 'prete'); }} />}
          {!confirmation && !formulaire && possibles.includes('terminee') && <Action titre={'Marquer terminée ' + o.reference} disabled={bloque} agir={() => { void envoyer(o, 'terminee'); }} />}
          {!confirmation && !formulaire && possibles.includes('paiement_recu') && <Action titre={'Paiement reçu ' + o.reference} disabled={bloque} agir={() => { void envoyer(o, 'paiement_recu'); }} />}
          {!confirmation && !formulaire && possibles.includes('paiement_non_recu') && <Action titre={'Paiement non reçu ' + o.reference} secondaire disabled={bloque} agir={() => appliquer({ type: 'demander_confirmation', commandeId: o.id, action: 'paiement_non_recu', lecture })} />}
          {!confirmation && !formulaire && possibles.includes('livraison_partir') && <Action titre={'Parti livrer ' + o.reference} disabled={bloque} agir={() => { void envoyer(o, 'livraison_partir'); }} />}
          {!confirmation && !formulaire && possibles.includes('livraison_livree') && <View style={{ gap: 8 }}>
            <Text style={s.texte}>Code du client (4 chiffres)</Text>
            <Text style={s.secondaire}>Demandez ce code au client à la porte : il le voit sur son suivi. Le code n’est pas conservé.</Text>
            <TextInput ref={reference('code-' + o.id)} onFocus={auFocus('code-' + o.id)} onBlur={auBlur} accessibilityLabel={'Code du client, 4 chiffres, commande ' + o.reference} style={s.champ} keyboardType="number-pad" inputMode="numeric" maxLength={4} autoCorrect={false} autoComplete="off" importantForAutofill="no" textContentType="none" value={codes[o.id] ?? ''} onChangeText={v => { setCodes(x => ({ ...x, [o.id]: chiffresDuCode(v) })); setErreursCode(x => { if (!(o.id in x)) return x; const n = { ...x }; delete n[o.id]; return n; }); }} editable={!bloque} />
            {erreursCode[o.id] && <Text accessibilityRole="alert" style={s.erreurChamp}>{erreursCode[o.id]}</Text>}
            <Action titre={'Livrée ' + o.reference} disabled={bloque} agir={() => {
              // Validation LOCALE avant tout envoi : un code qui n'a pas 4 chiffres ne part jamais, ne verrouille rien et n'est jamais repris dans le message.
              const p = preparerCodeLivraison(codes[o.id]);
              if (!p.ok) { setErreursCode(x => ({ ...x, [o.id]: p.message })); return; }
              void envoyer(o, 'livraison_livree', p.code);
            }} />
          </View>}
          {!confirmation && !formulaire && possibles.includes('livraison_non_aboutie') && <Action titre={'Livraison non aboutie ' + o.reference} secondaire disabled={bloque} agir={() => appliquer({ type: 'demander_confirmation', commandeId: o.id, action: 'livraison_non_aboutie', lecture })} />}
          {!confirmation && !formulaire && possibles.includes('livraison_annuler') && <Action titre={'Annuler la livraison ' + o.reference} secondaire disabled={bloque} agir={() => appliquer({ type: 'demander_confirmation', commandeId: o.id, action: 'livraison_annuler', lecture })} />}
          {!confirmation && !formulaire && annulationRefuseePourPaiement(o) && <Text accessibilityRole="alert" style={s.texte}>{MESSAGE_DEJA_PAYEE}</Text>}
          {!confirmation && !formulaire && possibles.includes('annuler') && <Action titre={'Annuler la commande ' + o.reference} secondaire disabled={bloque} agir={() => appliquer({ type: 'demander_confirmation', commandeId: o.id, action: 'annuler', lecture, paiementStatut: o.paiementStatut, paiementMode: o.paiementMode })} />}
        </View>;
      })}
    </View>)}
    </>}
  </ScrollView>
  </KeyboardAvoidingView>;
}

const useSTheme = feuille(c => ({
  alerte: { fontFamily: polices.texte, fontSize: 16, lineHeight: 24, fontWeight: '700', color: c.action },
  entete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ligneTitre: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  masque: { display: 'none' },
  formulaire: { gap: 8, padding: 12, borderWidth: 1, borderColor: c.action, borderRadius: 14 },
  invite: { gap: 12, padding: 16, borderWidth: 1, borderColor: c.bordure, borderRadius: 18, backgroundColor: c.surface },
  champ: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: c.champBordure, borderRadius: 12, backgroundColor: c.surface, color: c.encre, fontFamily: polices.texte, fontSize: 16 },
  champLong: { minHeight: 90, textAlignVertical: 'top' },
  erreurChamp: { fontFamily: polices.texte, fontSize: 13, lineHeight: 19, color: c.action, fontWeight: '700' },
  carte: { gap: 8, padding: 16, borderWidth: 1, borderColor: c.bordure, borderRadius: 18, backgroundColor: c.surface },
  contenu: { padding: 22, gap: 18, width: '100%', maxWidth: 620, alignSelf: 'center' },
  titre: { fontFamily: polices.titre, fontWeight: '700', fontSize: 28, lineHeight: 34, color: c.encre },
  nom: { fontFamily: polices.titre, fontSize: 20, color: c.encre },
  texte: { fontFamily: polices.texte, fontSize: 15, lineHeight: 23, color: c.encre },
  secondaire: { fontFamily: polices.texte, fontSize: 12, lineHeight: 19, color: c.secondaire },
}));
