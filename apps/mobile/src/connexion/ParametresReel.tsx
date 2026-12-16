import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import { Bouton, ChoixUnique, Fenetre, GroupeLignes, LigneInterrupteur, LigneNavigation, Rubrique } from '../design/Composants';
import { polices } from '../design/tokens';
import { ACCENTS, AIDES_MODES, ICONES_MODES, LIBELLES_ACCENTS, LIBELLES_MODES, MODES, PREFERENCE_PAR_DEFAUT, paletteDe, type PreferenceApparence } from '../design/apparence';
import { ApercuPalette, feuille, magasinTheme, useCouleurs, usePreferenceApparence } from '../design/theme';
import { preferenceAnimations, useMouvementReduitAndroid, usePreferenceAnimations } from '../design/mouvement';
import { adresseInstallation, lireVersionPubliee, miseAJourDisponible } from '../livraison/mise-a-jour';
import { gestion } from './gestion';
import { ErreurConnexion } from './client';
import { messageEssai, messageMiseAJour } from './parametres';
import { LIENS_AIDE } from './aide';
import { PreferencesReel } from './PreferencesReel';
import { stockagePreferences } from './stockage-preferences';
import { CLE_POSTE_FIXE_LIVREUR, CLE_POSTE_FIXE_RESTAURATEUR, CLE_SON_RESTAURATEUR, ecrirePreference, lireActifParDefaut, lireInactifParDefaut } from './preferences-poste';
import { etatSystemeDe, type EtatSysteme } from '../notifications/autorisation';
import { APPUIS_POUR_PILOTE, CLE_ESPACE_PARAMETRES, CLE_PILOTE_APPARENCE, espaceActif, espacesDisponibles, libellePortee, nomCourtEspace, rubriques, type ActionParametre, type EspaceParametres, type LigneParametre, type RolesParametres } from './parametres-espaces';

/**
 * Paramètres (29/11/2026) : une entrée « Paramètres » dans « Mon compte », qui ouvre une page plein écran.
 * - « Paramètres de l'application » : apparence, accessibilité et confort, notifications, autorisations du téléphone, aide, version, cet appareil.
 * - « Paramètres client / restaurant / livreur / équipe » : selon l'espace ACTIF, « Général » puis « Avancé ». Un compte multi-rôle choisit l'espace ;
 *   le restaurant ou la fonction d'équipe concernés sont nommés. Les droits restent ceux que le serveur reconnaît (`/api/v1/moi`), revérifiés à chaque route.
 * Reprend les réglages de la parité Kotlin (tranche 10.5, G16) : essai des notifications, mise à jour, visite guidée, oubli des commandes de l'appareil.
 * Rien n'est affiché qui ne fonctionne pas. Le sélecteur d'apparence reste réservé au PILOTE tant que tous les écrans ne sont pas migrés au thème.
 */
type Page = 'racine' | 'apparence' | 'confort' | 'notifications' | 'autorisations' | 'general' | 'avance';
const TITRES: Record<Page, string> = { racine: 'Paramètres', apparence: 'Apparence', confort: 'Accessibilité et confort', notifications: 'Notifications', autorisations: 'Autorisations du téléphone', general: 'Général', avance: 'Avancé' };
export interface OuverturesEspaces { profil(): void; restaurant(): void; livreur(): void; equipe(): void; suppression(): void; aide: (() => void) | null }
const lireSync = (cle: string): string | null => { if (Platform.OS === 'web') return null; try { return SecureStore.getItem(cle); } catch { return null; } };
const ecrireSync = (cle: string, v: string) => { if (Platform.OS === 'web') return; try { SecureStore.setItem(cle, v); } catch { /* le choix vaut jusqu'à la fermeture */ } };

export function ParametresReel({ connectee, ouvrirVisite, oublierCommandes, sessionTerminee, roles = null, ouvrir = null }: { connectee: boolean; ouvrirVisite(): void; oublierCommandes(): Promise<void>; sessionTerminee(): void; roles?: RolesParametres | null; ouvrir?: OuverturesEspaces | null }) {
  const s = useSTheme(); const c = useCouleurs();
  const [ouvert, setOuvert] = useState(false);
  const [page, setPage] = useState<Page>('racine');
  const [message, setMessage] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [telechargeable, setTelechargeable] = useState(false);
  const [confirmerOubli, setConfirmerOubli] = useState(false);
  const [preferencesOuvertes, setPreferencesOuvertes] = useState(false);
  const [pilote, setPilote] = useState(() => lireSync(CLE_PILOTE_APPARENCE) === 'oui');
  const appuisVersion = useRef(0);
  const verrou = useRef(false);
  const nom = Constants.expoConfig?.version ?? 'inconnue';
  const code = Number(Constants.expoConfig?.android?.versionCode ?? 0);
  const r: RolesParametres = roles ?? { connectee, restaurant: null, livreur: false, equipe: null };
  const espaces = espacesDisponibles({ ...r, connectee });
  const [espaceGarde, setEspaceGarde] = useState<string | null>(() => lireSync(CLE_ESPACE_PARAMETRES));
  const actif = espaceActif(espaceGarde, espaces);
  const preference = usePreferenceApparence();

  useEffect(() => { setMessage(''); setConfirmerOubli(false); }, [page]);
  async function seul(tache: () => Promise<void>) { if (verrou.current) return; verrou.current = true; setOccupe(true); try { await tache(); } finally { verrou.current = false; setOccupe(false); } }
  const essayer = () => seul(async () => {
    setMessage('Essai en cours…');
    try { setMessage(messageEssai(await gestion.essaiNotification())); }
    catch (e) { if (e instanceof ErreurConnexion && e.definitive) { setMessage(''); setOuvert(false); sessionTerminee(); } else setMessage(messageEssai(null)); }
  });
  const verifier = () => seul(async () => {
    setMessage('Vérification en cours…'); setTelechargeable(false);
    const publiee = await lireVersionPubliee();
    setMessage(messageMiseAJour(publiee, code, nom)); setTelechargeable(miseAJourDisponible(code, publiee));
  });
  const oublier = () => seul(async () => {
    setConfirmerOubli(false);
    try { await oublierCommandes(); setMessage('Les commandes mémorisées sur cet appareil ont été oubliées.'); } catch { setMessage('Impossible d’oublier les commandes de cet appareil pour le moment. Réessayez.'); }
  });
  const ouvrirLien = (url: string, quoi: string) => { void Linking.openURL(url).catch(() => setMessage(`Impossible d’ouvrir ${quoi} sur cet appareil.`)); };
  const fermerTout = () => { setOuvert(false); setPage('racine'); };
  const retour = () => { if (page === 'racine') fermerTout(); else setPage('racine'); };
  function toucherVersion() {
    appuisVersion.current += 1;
    if (appuisVersion.current < APPUIS_POUR_PILOTE) return;
    appuisVersion.current = 0;
    const suivant = !pilote; setPilote(suivant); ecrireSync(CLE_PILOTE_APPARENCE, suivant ? 'oui' : 'non');
    setMessage(suivant ? 'Apparence (pilote) activée sur cet appareil.' : 'Apparence (pilote) désactivée sur cet appareil.');
  }
  function choisirEspace(e: EspaceParametres) { setEspaceGarde(e); ecrireSync(CLE_ESPACE_PARAMETRES, e); }
  function agir(cle: ActionParametre) {
    switch (cle) {
      case 'profil': fermerTout(); ouvrir?.profil(); return;
      case 'preferences': setPreferencesOuvertes(true); return;
      case 'alertes': setPage('notifications'); return;
      case 'autorisations': setPage('autorisations'); return;
      case 'confidentialite': ouvrirLien(LIENS_AIDE.confidentialite, 'la page de confidentialité'); return;
      case 'oublier-commandes': setConfirmerOubli(true); return;
      case 'supprimer-compte': fermerTout(); ouvrir?.suppression(); return;
      case 'espace-restaurant': fermerTout(); ouvrir?.restaurant(); return;
      case 'espace-livreur': fermerTout(); ouvrir?.livreur(); return;
      case 'espace-equipe': fermerTout(); ouvrir?.equipe(); return;
      default: return;
    }
  }

  return <View style={s.bloc}>
    <PreferencesReel ouvert={preferencesOuvertes} fermer={() => setPreferencesOuvertes(false)} sessionTerminee={() => { setPreferencesOuvertes(false); fermerTout(); sessionTerminee(); }} />
    <GroupeLignes>
      <LigneNavigation premiere titre="Paramètres" sousTitre={connectee && actif ? `Application et ${nomCourtEspace(actif).toLowerCase() === 'équipe speedfood' ? 'équipe' : nomCourtEspace(actif).toLowerCase()} · Général, Avancé` : 'Apparence, confort, notifications, aide'} icone="engrenage" onPress={() => { setPage('racine'); setOuvert(true); }} />
    </GroupeLignes>
    <Fenetre visible={ouvert} fermer={retour} titre={TITRES[page]} retourLibelle={page === 'racine' ? 'Fermer les paramètres' : 'Retour aux paramètres'}>
      {message !== '' && <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={s.texte}>{message}</Text>}
      {page === 'racine' && <>
        <Rubrique>Paramètres de l’application</Rubrique>
        <GroupeLignes>
          {pilote && <LigneNavigation premiere titre="Apparence" sousTitre={`${LIBELLES_MODES[preference.mode]} · Sur cet appareil`} icone={ICONES_MODES[preference.mode]} onPress={() => setPage('apparence')} />}
          <LigneNavigation premiere={!pilote} titre="Accessibilité et confort" sousTitre="Animations, taille du texte" icone="info" onPress={() => setPage('confort')} />
          <LigneNavigation titre="Notifications" sousTitre="Autorisation Android et préférences Speedfood" icone="cloche" onPress={() => setPage('notifications')} />
          <LigneNavigation titre="Autorisations du téléphone" sousTitre="Notifications et position" icone="cadenas" onPress={() => setPage('autorisations')} />
        </GroupeLignes>
        {connectee && actif ? <>
          {/* Essai émulateur 3.1.28 : le titre au-dessus du choix disait « Paramètres restaurant » alors qu'il liste tous les espaces. */}
          {espaces.length > 1 && <Rubrique>Mes espaces</Rubrique>}
          {espaces.length > 1 && <ChoixUnique libelle="Espace actif" valeur={actif} choisir={choisirEspace} options={espaces.map(e => ({ id: e.id, titre: nomCourtEspace(e.id), aide: e.perimetre }))} />}
          <Text accessibilityLiveRegion="polite" style={s.secondaire}>{`Espace actif : ${nomCourtEspace(actif)} · ${espaces.find(e => e.id === actif)?.perimetre ?? ''}`}</Text>
          <Rubrique>{`Paramètres ${actif === 'equipe' ? 'équipe' : actif === 'restaurant' ? 'restaurant' : actif}`}</Rubrique>
          <GroupeLignes>
            <LigneNavigation premiere titre="Général" sousTitre={rubriques(actif).general.map(l => l.titre).join(', ')} icone="liste" onPress={() => setPage('general')} />
            <LigneNavigation titre="Avancé" sousTitre={rubriques(actif).avance.map(l => l.titre).join(', ')} icone="engrenage" onPress={() => setPage('avance')} />
          </GroupeLignes>
        </> : <Text style={s.secondaire}>Pour régler votre espace client, restaurant, livreur ou équipe, connectez-vous dans « Mon compte ».</Text>}
        <Rubrique>Aide et informations</Rubrique>
        <GroupeLignes>
          <LigneNavigation premiere titre="Aide et contact" sousTitre="Questions fréquentes, appeler ou écrire à l’équipe" icone="aide" onPress={() => { if (ouvrir?.aide) { fermerTout(); ouvrir.aide(); } else ouvrirLien(LIENS_AIDE.centre, 'l’aide'); }} />
          <LigneNavigation titre="Revoir la visite guidée" sousTitre="Un tour rapide de l’application" icone="aide" disabled={occupe} onPress={() => { fermerTout(); ouvrirVisite(); }} />
          <LigneNavigation titre="Confidentialité" sousTitre="Vos données et vos droits" icone="externe" onPress={() => ouvrirLien(LIENS_AIDE.confidentialite, 'la page de confidentialité')} />
          <LigneNavigation titre="Conditions d’utilisation" sousTitre="Les règles du service" icone="externe" onPress={() => ouvrirLien(LIENS_AIDE.conditions, 'les conditions')} />
          <LigneNavigation titre="Crédits photos" sousTitre="Auteurs et licences des photos de plats" icone="externe" onPress={() => ouvrirLien(LIENS_AIDE.credits, 'la page des crédits')} />
          {connectee && <LigneNavigation titre="Tester les notifications" sousTitre="Envoie une notification d’essai à ce téléphone" icone="cloche" disabled={occupe} onPress={() => { void essayer(); }} />}
          {Platform.OS === 'android' && <LigneNavigation titre="Vérifier les mises à jour" sousTitre={'Version installée : ' + nom} icone="actualiser" disabled={occupe} onPress={() => { void verifier(); }} />}
        </GroupeLignes>
        {telechargeable && <Bouton titre="Télécharger la nouvelle version" icone="externe" disabled={occupe} onPress={() => ouvrirLien(adresseInstallation(), 'la page de téléchargement')} />}
        <Rubrique>Cet appareil</Rubrique>
        <Text style={s.secondaire}>Les commandes que vous envoyez sont gardées sur ce téléphone : leur suivi reste consultable sans connexion (la clé de suivi est dans le coffre du téléphone) et « Commander à nouveau » retrouve leurs plats et quantités.</Text>
        <Oubli confirmer={confirmerOubli} occupe={occupe} demander={() => setConfirmerOubli(true)} annuler={() => setConfirmerOubli(false)} oublier={() => { void oublier(); }} />
        <Pressable accessibilityRole="text" onPress={toucherVersion} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={s.secondaire}>Speedfood {nom} (code {code})</Text></Pressable>
      </>}
      {page === 'apparence' && <PageApparence fermer={() => setPage('racine')} informer={setMessage} />}
      {page === 'confort' && <PageConfort />}
      {page === 'notifications' && <PageNotifications espace={actif} connectee={connectee} occupe={occupe} essayer={() => { void essayer(); }} portee={libellePortee('appareil', r)} />}
      {page === 'autorisations' && <PageAutorisations />}
      {(page === 'general' || page === 'avance') && actif && <PageEspace lignes={page === 'general' ? rubriques(actif).general : rubriques(actif).avance} roles={{ ...r, connectee }} agir={agir}
        oubli={page === 'avance' && actif === 'client' ? <Oubli confirmer={confirmerOubli} occupe={occupe} demander={() => setConfirmerOubli(true)} annuler={() => setConfirmerOubli(false)} oublier={() => { void oublier(); }} masquerBouton /> : null} />}
    </Fenetre>
  </View>;
}

function Oubli({ confirmer, occupe, demander, annuler, oublier, masquerBouton = false }: { confirmer: boolean; occupe: boolean; demander(): void; annuler(): void; oublier(): void; masquerBouton?: boolean }) {
  const s = useSTheme();
  if (confirmer) return <><Text accessibilityRole="alert" style={s.texte}>Oublier les commandes de cet appareil ? Elles disparaissent de ce téléphone, avec leur clé de suivi ; vos commandes restent dans votre compte.</Text>
    <Bouton titre="Oublier" variante="danger" icone="corbeille" disabled={occupe} onPress={oublier} /><Bouton titre="Retour" secondaire disabled={occupe} onPress={annuler} /></>;
  return masquerBouton ? null : <Bouton titre="Oublier les commandes de cet appareil" variante="danger" icone="corbeille" disabled={occupe} onPress={demander} />;
}

/** Éditeur d'apparence : le brouillon ne touche que l'aperçu ; « Appliquer » l'impose à toute l'appli et l'enregistre, « Annuler » garde l'apparence d'avant. */
function PageApparence({ fermer, informer }: { fermer(): void; informer(m: string): void }) {
  const s = useSTheme();
  const appliquee = usePreferenceApparence();
  const [brouillon, setBrouillon] = useState<PreferenceApparence>(appliquee);
  const androidSombre = magasinTheme.systemeSombre();
  const apercu = paletteDe(brouillon, androidSombre);
  const change = brouillon.mode !== appliquee.mode || (brouillon.mode === 'personnalise' && (brouillon.base !== appliquee.base || brouillon.accent !== appliquee.accent));
  function appliquer(p: PreferenceApparence) {
    const ok = magasinTheme.appliquer(p);
    informer(ok ? `Apparence « ${LIBELLES_MODES[p.mode]} » appliquée sur cet appareil.` : 'Apparence appliquée, mais elle n’a pas pu être enregistrée : elle reviendra au prochain lancement.');
  }
  return <>
    <Text style={s.secondaire}>Sur cet appareil. Disponible hors connexion ; elle suit votre compte d’un espace à l’autre sur ce téléphone.</Text>
    <ChoixUnique libelle="Apparence" valeur={brouillon.mode} choisir={m => setBrouillon({ ...brouillon, mode: m })} options={MODES.map(m => ({ id: m, titre: LIBELLES_MODES[m], icone: ICONES_MODES[m], aide: m === 'systeme' && androidSombre !== null ? `${AIDES_MODES[m]} Android est en ce moment en mode ${androidSombre ? 'sombre' : 'clair'}.` : AIDES_MODES[m] }))} />
    {brouillon.mode === 'personnalise' && <>
      <Rubrique>Base</Rubrique>
      <ChoixUnique libelle="Base" valeur={brouillon.base} choisir={b => setBrouillon({ ...brouillon, base: b })} options={[{ id: 'clair', titre: 'Claire' }, { id: 'sombre', titre: 'Sombre' }]} />
      <Rubrique>Couleur d’accent</Rubrique>
      <ChoixUnique libelle="Couleur d’accent" valeur={brouillon.accent} choisir={a => setBrouillon({ ...brouillon, accent: a })} options={ACCENTS.map(a => ({ id: a, titre: LIBELLES_ACCENTS[a] }))} />
    </>}
    <Rubrique>Aperçu</Rubrique>
    <ApercuPalette palette={apercu}><Apercu /></ApercuPalette>
    <Bouton titre="Appliquer" icone="coche" disabled={!change} onPress={() => appliquer(brouillon)} />
    <Bouton titre="Annuler" variante="contour" onPress={() => { setBrouillon(appliquee); fermer(); }} />
    <Bouton titre="Réinitialiser le thème" variante="texte" onPress={() => { setBrouillon(PREFERENCE_PAR_DEFAUT); appliquer(PREFERENCE_PAR_DEFAUT); }} />
  </>;
}
/** Aperçu : un bouton, une carte, du texte et un état d'erreur, dessinés avec la palette du brouillon. */
function Apercu() {
  const s = useSTheme(); const c = useCouleurs();
  // Essai TalkBack 3.1.28 : le bouton d'exemple se lisait comme un vrai « Ajouter au panier » et l'erreur d'exemple s'annonçait comme une alerte.
  // L'aperçu est un seul élément décrit en une phrase ; son contenu est masqué pour TalkBack et ne réagit pas au toucher.
  return <View accessible accessibilityLabel="Aperçu de l’apparence choisie : une carte de plat, un bouton et un message d’erreur dans ces couleurs" style={[s.apercu, { backgroundColor: c.fond, borderColor: c.bordure }]}>
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none" style={{ gap: 12 }}>
    <View style={[s.carte, { backgroundColor: c.surface, borderColor: c.bordure }]}>
      <Text style={[s.titreApercu, { color: c.encre }]}>Poulet braisé</Text>
      <Text style={[s.texte, { color: c.secondaire }]}>Kipé · 25 min</Text>
      <Text style={[s.texte, { color: c.encre, fontWeight: '700' }]}>40 000 GNF</Text>
    </View>
    <Bouton titre="Ajouter au panier" icone="plus" onPress={() => undefined} />
    <Text style={[s.erreur, { color: c.danger, backgroundColor: c.dangerFond }]}>Erreur : ce plat n’est plus disponible.</Text>
    </View>
  </View>;
}
function PageConfort() {
  const s = useSTheme();
  const android = useMouvementReduitAndroid();
  const appli = usePreferenceAnimations();
  return <>
    <GroupeLignes>
      <LigneInterrupteur premiere titre="Réduire les animations" valeur={appli || android} disabled={android} portee="Sur cet appareil"
        aide={android ? 'Android supprime déjà les animations : Speedfood les réduit partout (lancement, transitions, visite guidée).' : 'Logo du lancement fixe, transitions sans mouvement, visite guidée sans glissement.'}
        changer={v => { preferenceAnimations.changer(v); }} />
    </GroupeLignes>
    <Rubrique>Taille du texte</Rubrique>
    <Text style={s.texte}>Speedfood suit la taille du texte choisie dans Android. Les écrans s’agrandissent avec elle ; rien n’est coupé.</Text>
    {Platform.OS === 'android' && <Bouton titre="Ouvrir les réglages d’affichage d’Android" icone="externe" variante="contour" onPress={() => { void Linking.sendIntent('android.settings.DISPLAY_SETTINGS').catch(() => Linking.openSettings()); }} />}
  </>;
}

function useEtatsAutorisations() {
  const [notif, setNotif] = useState<EtatSysteme | null>(null);
  const [position, setPosition] = useState<'accordee' | 'refusee' | 'non_demandee' | null>(null);
  async function relire() {
    try { const p = await Notifications.getPermissionsAsync(); setNotif(etatSystemeDe(p)); } catch { setNotif(null); }
    try { const p = await Location.getForegroundPermissionsAsync(); setPosition(p.granted ? 'accordee' : p.canAskAgain ? 'non_demandee' : 'refusee'); } catch { setPosition(null); }
  }
  useEffect(() => { void relire(); }, []);
  return { notif, position, relire };
}
const LIBELLES_ETAT = { accordee: 'Autorisées', refusee: 'Bloquées par Android', non_demandee: 'Pas encore demandées' } as const;

function PageNotifications({ espace, connectee, occupe, essayer, portee }: { espace: EspaceParametres | null; connectee: boolean; occupe: boolean; essayer(): void; portee: string }) {
  const s = useSTheme();
  const { notif, relire } = useEtatsAutorisations();
  const [son, setSon] = useState<boolean | null>(null);
  useEffect(() => { if (espace === 'restaurant') void lireActifParDefaut(stockagePreferences, CLE_SON_RESTAURATEUR).then(setSon); }, [espace]);
  return <>
    <Rubrique>Autorisation Android</Rubrique>
    <Text accessibilityLiveRegion="polite" style={s.texte}>{notif ? `Notifications de Speedfood : ${LIBELLES_ETAT[notif.statut].toLowerCase()}.` : 'État des notifications inconnu sur cet appareil.'}</Text>
    {notif?.statut === 'refusee' && <Text style={s.secondaire}>Android bloque les notifications de Speedfood : vous ne serez pas prévenu des étapes de vos commandes. Pour les réactiver, ouvrez les réglages d’Android, puis Notifications, et autorisez Speedfood.</Text>}
    {Platform.OS === 'android' && <Bouton titre="Ouvrir les réglages Android de Speedfood" icone="externe" variante="contour" onPress={() => { void Linking.openSettings().then(() => undefined); }} />}
    <Bouton titre="Relire l’état" icone="actualiser" variante="texte" onPress={() => { void relire(); }} />
    <Rubrique>Préférences Speedfood</Rubrique>
    <Text style={s.secondaire}>Speedfood vous prévient à chaque étape de votre commande. Ces réglages s’ajoutent à l’autorisation d’Android, ils ne la remplacent pas.</Text>
    {espace === 'restaurant' && son !== null && <GroupeLignes><LigneInterrupteur premiere titre="Son des nouvelles commandes" portee={portee} aide="Le volume reste celui de votre téléphone." valeur={son} changer={v => { setSon(v); void ecrirePreference(stockagePreferences, CLE_SON_RESTAURATEUR, v); }} /></GroupeLignes>}
    {connectee ? <Bouton titre="Tester les notifications" icone="cloche" variante="contour" disabled={occupe} onPress={essayer} /> : <Text style={s.secondaire}>Connectez-vous pour tester les notifications.</Text>}
  </>;
}

function PageAutorisations() {
  const s = useSTheme();
  const { notif, position, relire } = useEtatsAutorisations();
  return <>
    <Text style={s.secondaire}>État réel des autorisations accordées à Speedfood par Android. Pour les changer, passez par les réglages d’Android.</Text>
    <Text style={s.texte}>{`Notifications : ${notif ? LIBELLES_ETAT[notif.statut].toLowerCase() : 'état inconnu'}.`}</Text>
    <Text style={s.texte}>{`Position : ${position ? LIBELLES_ETAT[position].toLowerCase() : 'état inconnu'}.`}</Text>
    <Text style={s.secondaire}>La position sert à trier les restaurants par distance et, pour un livreur, à montrer au client où en est sa course en cours. Sans elle, la course continue, mais le client ne voit plus le livreur avancer.</Text>
    {Platform.OS === 'android' && <Bouton titre="Ouvrir les réglages Android de Speedfood" icone="externe" variante="contour" onPress={() => { void Linking.openSettings(); }} />}
    <Bouton titre="Relire l’état" icone="actualiser" variante="texte" onPress={() => { void relire(); }} />
  </>;
}

/** Général ou Avancé d'un espace : chaque ligne dit sa portée ; les réglages simples sont des interrupteurs à effet immédiat. */
function PageEspace({ lignes, roles, agir, oubli }: { lignes: readonly LigneParametre[]; roles: RolesParametres; agir(c: ActionParametre): void; oubli: ReactNode }) {
  const s = useSTheme();
  const [valeurs, setValeurs] = useState<Partial<Record<ActionParametre, boolean>>>({});
  useEffect(() => {
    let vivant = true;
    void Promise.all([
      lireActifParDefaut(stockagePreferences, CLE_SON_RESTAURATEUR), lireActifParDefaut(stockagePreferences, CLE_POSTE_FIXE_RESTAURATEUR), lireInactifParDefaut(stockagePreferences, CLE_POSTE_FIXE_LIVREUR),
    ]).then(([son, posteResto, posteLivreur]) => { if (vivant) setValeurs({ 'son-commandes': son, 'poste-fixe-restaurant': posteResto, 'poste-fixe-livreur': posteLivreur }); });
    return () => { vivant = false; };
  }, []);
  const cles: Partial<Record<ActionParametre, string>> = { 'son-commandes': CLE_SON_RESTAURATEUR, 'poste-fixe-restaurant': CLE_POSTE_FIXE_RESTAURATEUR, 'poste-fixe-livreur': CLE_POSTE_FIXE_LIVREUR };
  return <>
    <GroupeLignes>
      {lignes.map((l, i) => l.interrupteur
        ? <LigneInterrupteur key={l.cle + i} premiere={i === 0} titre={l.titre} aide={l.sousTitre} portee={libellePortee(l.portee, roles)} valeur={valeurs[l.cle] ?? false} disabled={valeurs[l.cle] === undefined}
          changer={v => { setValeurs({ ...valeurs, [l.cle]: v }); void ecrirePreference(stockagePreferences, cles[l.cle]!, v); }} />
        : <LigneNavigation key={l.cle + i} premiere={i === 0} titre={l.titre} sousTitre={`${l.sousTitre} · ${libellePortee(l.portee, roles)}`} icone={l.cle === 'supprimer-compte' ? 'corbeille' : l.cle === 'confidentialite' ? 'externe' : 'chevron'} onPress={() => agir(l.cle)} />)}
    </GroupeLignes>
    {oubli}
    <Text style={s.secondaire}>« Sur cet appareil » : gardé sur ce téléphone seulement. « Pour votre compte » ou « Pour le restaurant » : enregistré par Speedfood ; le succès n’est annoncé qu’une fois l’enregistrement confirmé.</Text>
  </>;
}

const useSTheme = feuille(c => ({
  bloc: { gap: 12, marginTop: 12 },
  texte: { fontFamily: polices.texte, fontSize: 15, lineHeight: 23, color: c.encre },
  secondaire: { fontFamily: polices.texte, fontSize: 13, lineHeight: 19, color: c.secondaire },
  apercu: { gap: 12, padding: 14, borderWidth: 1, borderRadius: 20 },
  carte: { gap: 4, padding: 14, borderWidth: 1, borderRadius: 16 },
  titreApercu: { fontFamily: polices.titre, fontWeight: '700', fontSize: 20, lineHeight: 26 },
  erreur: { fontFamily: polices.texte, fontSize: 14, lineHeight: 20, padding: 12, borderRadius: 12, overflow: 'hidden' },
}));
