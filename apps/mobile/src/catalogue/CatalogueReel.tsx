import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, AppState, BackHandler, Image, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import type { PageMenu, PlatCataloguePublic, RestaurantIndexPublic, RestaurantPublic } from '../../../../packages/shared/src/contracts/catalogue';
import { creerLecteurCatalogue, validerPageMenu, validerPageRestaurants } from './client';
import { creerCacheCatalogue, libelleAgeCache, ouvrirCacheOuVide } from './cache-catalogue';
import { ouvrirStockageCacheCatalogue } from './cache-catalogue-natif';
import { chiffrer, type PanierReel } from './panier-reel';
import { libelleRecommande, trouverMemo, type MemoCommande } from './recommande';
import * as SecureStore from 'expo-secure-store';
import { CLE_ZONE_ACCUEIL, filtresVisibles, filtrerRestaurants, lieuLivraison, nombreParZone, repartirAccueil, restaurantsDansZone, zoneEffective, zonesDisponibles, type IdFiltre } from './accueil';
import { ChoixZone } from './ChoixZone';
import { ouvrirCommandesEnvoyees } from '../stockage/commandes-envoyees';
import { dureeMouvement, durees, polices } from '../design/tokens';
import { useMouvementReduit } from '../design/mouvement';
import { dateLisible } from '../design/format';
import { Bouton, Squelette } from '../design/Composants';
import { Icone, type NomIcone } from '../design/Icone';
import { usePanierReel } from './usePanierReel';
import { PanierReelVue } from './PanierReelVue';
import { CompteReel } from '../connexion/CompteReel';
import { ReserverTableReel } from '../connexion/ReserverTableReel';
import { gestion } from '../connexion/gestion';
import { AideReelle } from '../connexion/AideReelle';
import { FavoriFiche } from '../connexion/FavoriFiche';
import { verrouPro } from '../connexion/verrou-natif';
import { CommandeReelle } from './CommandeReelle';
import { CarteRestaurantAccueil } from './CarteRestaurantAccueil';
import { RECHERCHE_LONGUEUR_MAX, saisieRechercheSure } from '../../../../packages/shared/src/commande/regles-commande.ts';
import { BUDGETS_GNF, ETAT_OFFRES_INITIAL, ResultatsBudget, ResultatsOffres, catalogueDepuisIndex, repereDepuisZone, type EtatOffres } from './ResultatsOffres';
import { FamillesAccueil, PourVousAccueil } from './PourVousAccueil';
import { useViderMesuresEnArrierePlan } from './useMesure';
import { useRechercheArticles } from './useRechercheArticles';
import { usePersonnalisation } from './usePersonnalisation';
import { personnaliser } from './recherche-perso';
import { CartePlat, EnteteFiche, HeroFiche, InfosPratiques, StatutFiche } from './FicheRestaurant';
import { ListeRubriques, RubriquesMenu } from './RubriquesMenu';
import { correspondRecherche, decisionMenu } from '../../../../packages/shared/src/menu/affichage.ts';
import { texteBandeauDemonstration } from '../../../../packages/shared/src/demonstration/bandeau.ts';
import { CATEGORIES_PLATS, categorieDePlats, categoriesNonVides, listeDeCategorie, type CleCategoriePlats } from '../../../../packages/shared/src/site/categories-plats.ts';
import { GrilleCategories, RangeeOuverts } from './AccueilSpeedfood';
import { SITE_WEB } from '../connexion/aide';
import { DetailPlat } from './DetailPlat';
import { adresseWhatsApp, lireAide } from '../connexion/aide';
import { grouperMenu } from './menu-groupes';
import { ChangerRestaurant, ChoixSupplements } from './ChoixSupplements';
import { BarreOnglets } from './BarreOnglets';
import { etatPourOnglet, ongletActif, ongletMisEnAvant, type IdOnglet } from './onglets';
import { COMMANDE_EN_LIGNE_DANS_APPLI } from './mode-reservation';
import { lireLienProfond } from '../connexion/liens-profonds';
import { abonnerLienEnAttente, prendreLienEnAttente } from '../connexion/lien-en-attente';
import { VisiteGuidee } from '../connexion/VisiteReel';
import { rejouerAccueil } from '../accueil/AccueilPremierLancement';
import { commandabilite, legendeAConfirmer, motifNonCommandable, ordonnerPlats, ordonnerRestaurants } from './parcours-client';
import { CandidatureReel } from '../connexion/CandidatureReel';
import { useMaintenant } from './useMaintenant';
import { abonnerCompteVisiteur, abonnerFinVisite, abonnerOrientation, prendreOrientation } from '../accueil/orientation';
import type { OrientationAccueil } from '../accueil/parcours-accueil';
import { enteteAccueil } from './accueil-vivant';
import { useCommandeEnCours } from './useCommandeEnCours';
import { CarteCommandeEnCours } from './CarteCommandeEnCours';
import { brancherOuvertureReservations, brancherOuvertureRestaurateur, brancherOuvertureSuivi, notifications } from '../notifications';
import { creerOuvertureDifferee } from '../notifications/ouverture';
import { MESSAGES_ETAT } from '../notifications/autorisation';
import { feuille, useCouleurs } from '../design/theme';
import { Dessin } from '../design/Dessin';
const lecteur = creerLecteurCatalogue();
/** Restaurants lus d'office, page après page, au chargement de l'accueil (au-delà : bouton « Charger plus de restaurants »). */
const PLAFOND_LECTURE_AUTO = 200;
const Action = ({ titre, agir, disabled = false, secondaire = false, icone, libelleCourt, iconeSeule = false }: { titre: string; agir(): void; disabled?: boolean; secondaire?: boolean; icone?: NomIcone; libelleCourt?: string; iconeSeule?: boolean }) => <Bouton titre={titre} onPress={agir} disabled={disabled} secondaire={secondaire} icone={icone} libelleCourt={libelleCourt} iconeSeule={iconeSeule} />;
export function CatalogueReel() { const s = useSTheme(); const c = useCouleurs();
  const panier = usePanierReel();
  const mouvementReduit = useMouvementReduit();
  const echelleBarrePanier = useRef(new Animated.Value(1)).current;
  const articlesPrecedents = useRef<number | null>(null);
  const enCours = useCommandeEnCours();
  const [panierOuvert, setPanierOuvert] = useState(false);
  const [compteOuvert, setCompteOuvert] = useState(false);
  const [commandeOuverte, setCommandeOuverte] = useState(false);
  const [aideOuverte, setAideOuverte] = useState(false);
  const [visiteOuverte, setVisiteOuverte] = useState(false);
  /** La visite de bienvenue (quatre écrans) ; l'ancienne visite ne sert plus que si elle n'est pas montée. */
  function ouvrirVisite() { if (!rejouerAccueil()) setVisiteOuverte(true); }
  const [candidatureOuverte, setCandidatureOuverte] = useState(false);
  // Orientation choisie à l'accueil (« Qui êtes-vous ? ») : ouvre « Mon compte » sur la création de compte ou la connexion ; gardée jusqu'à ce que « Mon compte » l'ait traitée (confirmation d'e-mail comprise).
  const [orientation, setOrientation] = useState<OrientationAccueil | null>(null);
  // Chaque retour de la visite guidée ramène « Mon compte » en haut (question et menu d'espace visibles sans défiler).
  const [remonterCompte, setRemonterCompte] = useState(0);
  useEffect(() => {
    const ouvrir = (o: OrientationAccueil) => { prendreOrientation(); setOrientation(o); setDemandeCompte(null); setCompteOuvert(true); };
    const deja = prendreOrientation(); if (deja) ouvrir(deja);
    return abonnerOrientation(ouvrir);
  }, []);
  // Visite guidée (29/11/2026) : « Je suis restaurateur ou livreur » ouvre « Mon compte » en visiteur, sélecteur en haut, sans espace choisi ;
  // toute fin de visite remet « Mon compte » en haut pour la prochaine entrée.
  useEffect(() => {
    const finCompte = abonnerCompteVisiteur(() => { setOrientation(null); setDemandeCompte(null); setPanierOuvert(false); setCompteOuvert(true); setRemonterCompte(n => n + 1); });
    const finVisite = abonnerFinVisite(() => setRemonterCompte(n => n + 1));
    return () => { finCompte(); finVisite(); };
  }, []);
  const [demandeCompte, setDemandeCompte] = useState<{ reference: string | null; espaceRestaurateur?: boolean } | null>(null);
  const [messagePanier, setMessagePanier] = useState('');
  // Essai du 29/11/2026 : « X ajouté à votre panier » est un avis passager (la barre rouge reste) ; il ne doit pas rester en haut de l'accueil.
  useEffect(() => { if (messagePanier === '') return; const t = setTimeout(() => setMessagePanier(''), 5000); return () => clearTimeout(t); }, [messagePanier]);
  const [messageNotifications, setMessageNotifications] = useState('');
  function voirPanier() { setPanierOuvert(true); void panier.recharger(); }
  /** Refonte du 29/11/2026 : depuis le menu, la barre rouge ouvre directement « Votre commande » (plats modifiables, adresse, paiement, envoi) après relecture des prix. */
  function validerCommande() { setPanierOuvert(false); setCommandeOuverte(true); void panier.recharger(); }
  const [restaurants, setRestaurants] = useState<RestaurantPublic[]>([]);
  const [suivant, setSuivant] = useState<string | null>(null);
  const [selection, setSelection] = useState<RestaurantPublic | null>(null);
  const [menu, setMenu] = useState<PageMenu | null>(null);
  // Heure de Conakry relue chaque minute et au retour au premier plan (en-tête, horaires, motif « Commandable dès… »).
  const maintenant = useMaintenant();
  // Lot 3 : les compteurs anonymes en attente partent quand l'appli passe en arrière-plan.
  useViderMesuresEnArrierePlan();
  const [lectureLe, setLectureLe] = useState<string | null>(null);
  const [ageHorsLigne, setAgeHorsLigne] = useState<number | null>(null);
  const [charge, setCharge] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [recherche, setRecherche] = useState('');
  const generation = useRef(0);
  const defilementCatalogue = useRef<ScrollView>(null);
  /** Position de la rangée de rubriques dans la fiche : au-delà, une copie reste collée en haut. */
  const yRubriques = useRef(0);
  async function charger(r: RestaurantPublic | null, apres: string | null = null) {
    const numero = ++generation.current;
    setCharge(true); setErreur(null);
    let suite: string | null = null;
    try {
      // Cache hors ligne (B13) : chaque lecture réussie est gardée ; hors ligne, la dernière lecture valable (7 jours au plus) est rendue avec son âge.
      const cache = creerCacheCatalogue(await ouvrirCacheOuVide(ouvrirStockageCacheCatalogue));
      if (r) {
        const res = await cache.lire('menu:' + r.id + ':' + (apres ?? ''), () => lecteur.menu(r.id, apres), validerPageMenu);
        if (numero !== generation.current) return;
        setAgeHorsLigne(res.ageMs);
        const page = res.donnees;
        if (page.suivant && (apres ? menuRef.current?.plats.length ?? 0 : 0) + page.plats.length < PLAFOND_LECTURE_AUTO) suite = page.suivant;
        setMenu(ancien => ({ ...page, sections: page.sections ?? (apres ? ancien?.sections : undefined), plats: apres && ancien ? [...ancien.plats, ...page.plats.filter(p => !ancien.plats.some(a => a.id === p.id))] : page.plats }));
      } else {
        const res = await cache.lire('restaurants:' + (apres ?? ''), () => lecteur.restaurants(apres), validerPageRestaurants);
        if (numero !== generation.current) return;
        setAgeHorsLigne(res.ageMs);
        const page = res.donnees;
        setRestaurants(anciens => apres ? [...anciens, ...page.restaurants.filter(r => !anciens.some(a => a.id === r.id))] : page.restaurants);
        setSuivant(page.suivant); setLectureLe(page.luLe);
        // Essai du 29/11/2026 : « Charger plus » pour un seul restaurant de plus n'avait pas de sens ; le catalogue (une soixantaine de restaurants)
        // se lit en entier, page après page, jusqu'à PLAFOND_LECTURE_AUTO ; au-delà, le bouton revient.
        if (page.suivant && (apres ? restaurantsRef.current.length : 0) + page.restaurants.length < PLAFOND_LECTURE_AUTO) suite = page.suivant;
      }
    } catch (e) {
      if (numero === generation.current) setErreur(e instanceof Error && e.message === 'CATALOGUE_INTROUVABLE' ? 'Ce restaurant ne figure plus au catalogue public.' : 'Le catalogue est indisponible pour le moment. Réessayez dans un instant.');
    } finally { if (numero === generation.current) setCharge(false); }
    if (suite && numero === generation.current) void charger(r, suite);
  }
  useEffect(() => { void charger(null); return () => { generation.current++; }; }, []);
  const restaurantsRef = useRef<RestaurantPublic[]>([]);
  restaurantsRef.current = restaurants;
  const menuRef = useRef<PageMenu | null>(null);
  menuRef.current = menu;
  // Premier lancement (revue du 18/11/2026) : le catalogue s'ouvre directement, sans écran « Qui êtes-vous ? » ni visite par-dessus. La visite reste dans l'en-tête et dans « Mon compte » ; restaurateurs et livreurs se connectent depuis « Mon compte ».
  // Liens profonds (A12) : un lien Speedfood connu ouvre la fiche du restaurant ; un lien de commande ouvre « Mon compte » (le suivi s'y lit, connecté).
  // Tout autre lien est ignoré ici et reste sur le site : aucune navigation arbitraire.
  useEffect(() => {
    let actif = true;
    let derniereUrl: string | null = null;
    const traiter = (url: string | null) => {
      if (!actif || !url || url === derniereUrl) return;
      derniereUrl = url;
      const lien = lireLienProfond(url);
      if (lien === null) return;
      if (lien.genre === 'restaurant') {
        const connu = restaurantsRef.current.find(r => r.id === lien.id);
        if (connu) ouvrir(connu);
        else { const amorce = { id: lien.id } as RestaurantPublic; setSelection(amorce); setMenu(null); void charger(amorce); }
      } else {
        setDemandeCompte({ reference: null }); setCompteOuvert(true);
        setMessagePanier('Ce lien ne peut plus être ouvert ici. Réservez depuis la fiche d’un restaurant.');
      }
    };
    // Le routeur intercepte /r/... et /commande/... : le layout dépose le lien, pris ici au montage ou dès son dépôt.
    traiter(prendreLienEnAttente());
    const desabonner = abonnerLienEnAttente((url) => traiter(url));
    void Linking.getInitialURL().then(traiter).catch(() => undefined);
    const abonnement = Linking.addEventListener('url', e => traiter(e.url));
    return () => { actif = false; desabonner(); abonnement.remove(); };
  }, []);
  // Notifications : canaux, appui suivi → « Mon compte », appui `commande_nouvelle` → espace restaurateur. Ne demande jamais l'autorisation ici.
  // L'appui ne ferme JAMAIS l'écran de commande pendant un envoi ou un état incertain : l'ouverture attend la fin du verrou (une seule fois).
  const commandeVerrouillee = useRef(false);
  const ouvertureSuivi = useRef(creerOuvertureDifferee({ verrouille: () => commandeVerrouillee.current, ouvrir: () => { setCommandeOuverte(false); setPanierOuvert(false); setDemandeCompte({ reference: null }); setCompteOuvert(true); } })).current;
  const ouvertureResto = useRef(creerOuvertureDifferee({ verrouille: () => commandeVerrouillee.current, ouvrir: () => { setCommandeOuverte(false); setPanierOuvert(false); setDemandeCompte({ reference: null, espaceRestaurateur: true }); setCompteOuvert(true); } })).current;
  // Réponse du restaurant à une réservation (M4c) : « Mon compte » s'ouvre, SANS demande de lecture (la section « Mes réservations » est en dessous ; la personne appuie sur « Actualiser »).
  const ouvertureReservations = useRef(creerOuvertureDifferee({ verrouille: () => commandeVerrouillee.current, ouvrir: () => { setCommandeOuverte(false); setPanierOuvert(false); setDemandeCompte(etatPourOnglet('reservations').demandeCompte); setCompteOuvert(true); } })).current;
  useEffect(() => {
    const debrancherSuivi = brancherOuvertureSuivi(() => ouvertureSuivi.demander());
    const debrancherResto = brancherOuvertureRestaurateur(() => ouvertureResto.demander());
    const debrancherReservations = brancherOuvertureReservations(() => ouvertureReservations.demander());
    const arreter = notifications.demarrer();
    return () => { arreter(); debrancherSuivi(); debrancherResto(); debrancherReservations(); };
  }, []);
  // Verrou des espaces professionnels : départ et retour au premier plan (délai de 2 minutes mesuré par le verrou lui-même).
  useEffect(() => {
    const abonnement = AppState.addEventListener('change', etat => { if (etat === 'active') verrouPro.reprise(); else verrouPro.quitte(); });
    return () => abonnement.remove();
  }, []);
  // Suppléments (10.2) et changement de restaurant (G8) : un plat avec suppléments ouvre d'abord leur choix ; un panier d'un autre restaurant demande confirmation avant d'être vidé.
  const [platEnChoix, setPlatEnChoix] = useState<PlatCataloguePublic | null>(null);
  const [platDetail, setPlatDetail] = useState<PlatCataloguePublic | null>(null);
  // Recherche par article (29/11/2026) : tri, filtres et budget gardés pendant la visite d'une fiche ; position de lecture restituée au retour.
  const [etatOffres, setEtatOffres] = useState<EtatOffres>(ETAT_OFFRES_INITIAL);
  const [budget, setBudget] = useState<number | null>(null);
  const [budgetOuvert, setBudgetOuvert] = useState(false);
  const [platACibler, setPlatACibler] = useState<string | null>(null);
  const positionAccueil = useRef(0);
  const positionARestaurer = useRef<number | null>(null);
  const [optionsPrechoisies, setOptionsPrechoisies] = useState<string[]>([]);
  const [remplacement, setRemplacement] = useState<{ plat: PlatCataloguePublic; optionIds: string[] } | null>(null);
  function ajouterAuPanier(p: PlatCataloguePublic, optionIds: string[]) {
    const r = menu?.restaurant; if (!r) return;
    try { panier.ajouter(r, p, optionIds); setMessagePanier(`${p.nom} ajouté à votre panier.`); }
    catch (e) {
      const m = e instanceof Error ? e.message : '';
      if (m === 'AUTRE_RESTAURANT') setRemplacement({ plat: p, optionIds });
      else if (m === 'OPTION_INVALIDE') setMessagePanier('Un supplément choisi n’est plus proposé. Actualisez le menu puis réessayez.');
      else setMessagePanier('Ajout impossible. Vérifiez les quantités du panier (30 maximum par plat).');
    }
  }
  function demanderAjout(p: PlatCataloguePublic) {
    const dispo = menu ? commandabilite(menu.restaurant, COMMANDE_EN_LIGNE_DANS_APPLI) : null;
    if (dispo && !dispo.commandable) { setMessagePanier(dispo.titre + '. ' + dispo.message); return; }
    if ((p.options?.length ?? 0) > 0) { setOptionsPrechoisies(memos.filter(m => m.restaurantId === menu?.restaurant.id).flatMap(m => m.lignes.filter(l => l.platId === p.id).flatMap(l => l.optionIds ?? []))); setPlatEnChoix(p); } else ajouterAuPanier(p, []);
  }
  function remplacerPanier() {
    const r = menu?.restaurant; const demande = remplacement; setRemplacement(null);
    if (!r || !demande) return;
    try { panier.remplacerEtAjouter(r, demande.plat, demande.optionIds); setMessagePanier(`${demande.plat.nom} ajouté à votre panier.`); } catch { setMessagePanier('Ajout impossible. Vérifiez votre panier puis réessayez.'); }
  }
  // « Commander à nouveau » (G13) : mémoire locale des commandes envoyées d'ici ; le panier est rebâti sur le menu actuel (changement de restaurant confirmé avant d'être vidé).
  const [favorisIds, setFavorisIds] = useState<ReadonlySet<string>>(new Set());
  const [favorisSeulement, setFavorisSeulement] = useState(false);
  // Changement de compte : effacement pendant le rendu même, avant tout affichage des favoris du compte précédent.
  const [compteFavorisVu, setCompteFavorisVu] = useState(gestion.identifiant);
  if (compteFavorisVu !== gestion.identifiant) {
    setCompteFavorisVu(gestion.identifiant);
    setFavorisIds(new Set());
    setFavorisSeulement(false);
  }
  const relireFavoris = () => {
    if (!gestion.connectee) return;
    void gestion.espaceComplet().then(e => setFavorisIds(new Set(e.favoris.map(f => f.restaurantId))), () => undefined);
  };
  useEffect(() => {
    // Changement de compte : les favoris du compte précédent sont effacés avant toute relecture, jamais montrés entre-temps.
    setFavorisIds(new Set()); setFavorisSeulement(false);
    if (!gestion.connectee) return;
    let actif = true;
    void gestion.espaceComplet().then(e => { if (actif) setFavorisIds(new Set(e.favoris.map(f => f.restaurantId))); }, () => undefined);
    return () => { actif = false; };
  }, [compteOuvert, gestion.connectee, gestion.identifiant]);
  const [memos, setMemos] = useState<MemoCommande[]>([]);
  const [recommandeEnAttente, setRecommandeEnAttente] = useState<MemoCommande | null>(null);
  const [messageRecommande, setMessageRecommande] = useState('');
  const lireMemos = () => { void ouvrirCommandesEnvoyees().then(m => m.lire()).then(setMemos, () => undefined); };
  useEffect(lireMemos, []);
  function memoriserEnvoi(reference: string, envoye: PanierReel) { void ouvrirCommandesEnvoyees().then(m => m.memoriser(reference, envoye)).then(lireMemos, () => undefined); }
  async function recommander(memo: MemoCommande) {
    setRecommandeEnAttente(null);
    try {
      const plan = await panier.recommander(memo);
      setMessageRecommande(libelleRecommande(plan));
      if (plan.ajoutes > 0) { setCompteOuvert(false); setDemandeCompte(null); setPanierOuvert(true); }
    } catch { setMessageRecommande('Impossible de relire le menu du restaurant. Votre panier n’a pas été modifié : réessayez.'); setCompteOuvert(false); setDemandeCompte(null); setPanierOuvert(true); }
  }
  function lancerRecommande(reference: string) {
    const memo = trouverMemo(memos, reference); if (!memo) return;
    if (panier.panier.lignes.length > 0 && panier.panier.restaurantId !== memo.restaurantId) setRecommandeEnAttente(memo); else void recommander(memo);
  }
  const [rubrique, setRubrique] = useState<string | null>(null);
  const [rechercheMenu, setRechercheMenu] = useState('');
  const [toutesRubriques, setToutesRubriques] = useState(false);
  const [barreCollee, setBarreCollee] = useState(false);
  function ouvrir(r: RestaurantPublic) { setSelection(r); setMenu(null); setRubrique(null); setRechercheMenu(''); setBarreCollee(false); void charger(r); }
  /** Choisir une rubrique filtre le menu et ramène à son début. */
  function choisirRubrique(titre: string | null) {
    setRubrique(titre); setToutesRubriques(false);
    if (barreCollee) requestAnimationFrame(() => defilementCatalogue.current?.scrollTo({ y: yRubriques.current, animated: false }));
  }
  // Un résultat de la recherche de plats ouvre le restaurant : la fiche connue si elle est déjà chargée, sinon une amorce construite avec l'index (le menu réel la remplace dès qu'il arrive).
  function ouvrirDepuisRecherche(i: RestaurantIndexPublic) { ouvrir(restaurantsRef.current.find(r => r.id === i.id) ?? { id: i.id, nom: i.nom, lieu: i.lieu, categorie: i.categorie, ouvert: i.ouvert, accepteCommandes: i.accepteCommandes, statutMisAJourLe: null, ...(i.demonstration ? { demonstration: true as const } : {}) }); }
  // Lot 2 (01/12/2026) : la personnalisation se lit aussi sur l'accueil (« Pour vous »), et se relit en revenant du compte ou d'une fiche.
  const personnalisation = usePersonnalisation(recherche.trim().length >= 2 || (!selection && !compteOuvert && !panierOuvert));
  // L'index des plats n'est lu sans mot tapé que pour un besoin réel : le budget, ou « Pour vous » d'un client qui a des commandes.
  const rechercheArticles = useRechercheArticles(recherche, budget !== null || personnalisation.contexte.gouts !== null);
  const catalogueAccueil = useMemo(() => (rechercheArticles.index ? catalogueDepuisIndex(rechercheArticles.index) : null), [rechercheArticles.index]);
  const resultatPerso = useMemo(() => (rechercheArticles.resultat ? personnaliser(rechercheArticles.resultat, personnalisation.contexte) : null), [rechercheArticles.resultat, personnalisation.contexte]);
  function retour() { positionARestaurer.current = positionAccueil.current; generation.current++; setCharge(false); setErreur(null); setSelection(null); setMenu(null); setMessagePanier(''); relireFavoris(); }
  useEffect(() => {
    if (!selection || Platform.OS === 'web') return;
    const abonnement = BackHandler.addEventListener('hardwareBackPress', () => { retour(); return true; });
    return () => abonnement.remove();
  }, [selection]);
  // Accueil (10.3) : zone choisie sans position (m\u00e9moris\u00e9e), filtre, recherche, sections quand la liste est assez longue.
  const [choixZone, setChoixZone] = useState<string | null>(null);
  const [zoneOuverte, setZoneOuverte] = useState(false);
  const [filtre, setFiltre] = useState<IdFiltre>('tous');
  // Comme les pages « Tout voir » et « Catégorie » du site : la liste complète s'ouvre à la place des blocs de l'accueil.
  const [liste, setListe] = useState<{ categorie: CleCategoriePlats | null } | null>(null);
  function voirListe(vue: { categorie: CleCategoriePlats | null } | null) {
    setListe(vue); setFiltre('tous'); setFavorisSeulement(false);
    requestAnimationFrame(() => defilementCatalogue.current?.scrollTo({ y: 0, animated: false }));
  }
  useEffect(() => { void SecureStore.getItemAsync(CLE_ZONE_ACCUEIL).then(v => setChoixZone(v), () => undefined); }, []);
  function choisirZone(id: string) { setChoixZone(id); setListe(null); setZoneOuverte(false); void SecureStore.setItemAsync(CLE_ZONE_ACCUEIL, id).catch(() => undefined); }
  const zones = zonesDisponibles(restaurants);
  const zone = zoneEffective(zones, choixZone);
  const dansZone = restaurantsDansZone(restaurants, zone);
  // Le quartier choisi est un REPÈRE de livraison pour les offres, jamais un filtre implicite.
  const repere = useMemo(() => repereDepuisZone(rechercheArticles.index?.donnees.restaurants ?? [], zone?.nom), [rechercheArticles.index, zone]);
  const ecartes = useMemo(() => {
    if (!rechercheArticles.resultat || !resultatPerso) return new Set<string>();
    const gardes = new Set(resultatPerso.restaurants.flatMap(r => r.articles.map(a => a.id)));
    return new Set(rechercheArticles.resultat.restaurants.flatMap(r => r.articles.map(a => a.id)).filter(id => !gardes.has(id)));
  }, [rechercheArticles.resultat, resultatPerso]);
  /** Une offre ouvre le restaurant puis le plat lui-même ; la recherche (mot, tri, filtres, position) est gardée pour le retour. */
  function ouvrirOffre(restaurantId: string, articleId: string) {
    const i = rechercheArticles.index?.donnees.restaurants.find(r => r.id === restaurantId);
    if (!i) return;
    setPlatACibler(articleId);
    ouvrirDepuisRecherche(i);
  }
  useEffect(() => {
    if (!platACibler || !menu) return;
    const p = menu.plats.find(x => x.id === platACibler);
    setPlatACibler(null);
    if (p) setPlatDetail(p);
  }, [menu, platACibler]);
  useEffect(() => {
    if (selection || positionARestaurer.current === null) return;
    const y = positionARestaurer.current; positionARestaurer.current = null;
    requestAnimationFrame(() => defilementCatalogue.current?.scrollTo({ y, animated: false }));
  }, [selection]);
  function changerOffres(e: EtatOffres) { setEtatOffres(e); if (budget !== null && e.filtres.budgetMax === undefined) setBudget(null); }
  function choisirBudget(montant: number) { setBudget(b => (b === montant ? null : montant)); setBudgetOuvert(false); }
  const filtrees = ordonnerRestaurants(filtrerRestaurants(restaurantsDansZone(restaurants, zone), recherche, filtre));
  const enRecherche = recherche.trim().length >= 2;
  const montrerListe = liste !== null || enRecherche;
  const surAccueil = !montrerListe && budget === null;
  const visibles = (favorisSeulement ? filtrees.filter(r => favorisIds.has(r.id)) : filtrees)
    .filter(r => !liste?.categorie || categorieDePlats(r.categorie) === liste.categorie);
  const ouvertsAccueil = ordonnerRestaurants(dansZone).filter(r => r.ouvert).slice(0, 10);
  // Refonte du parcours client (29/11/2026) : les restaurants ouverts d'abord, en grandes cartes photo ; les fermés ensuite, regroupés en lignes compactes.
  const accueilListe = repartirAccueil(visibles);
  const titreRestaurant = menu?.restaurant ?? selection;
  const groupesMenu = menu ? grouperMenu(menu.sections, menu.plats) : [];
  const decision = decisionMenu(groupesMenu.map(g => ({ id: g.titre, nom: g.titre, plats: g.plats.length })));
  const rubriqueActive = decision.barreRubriques && groupesMenu.some(g => g.titre === rubrique) ? rubrique : null;
  const groupesVisibles = groupesMenu
    .filter(g => rubriqueActive === null || g.titre === rubriqueActive)
    .map(g => ({ ...g, plats: g.plats.filter(p => correspondRecherche(p.nom, rechercheMenu)) }))
    .filter(g => g.plats.length > 0);
  // Fermé ou en pause : jusqu'à trois adresses ouvertes de la même catégorie de plats.
  const categorieFiche = menu && !commandabilite(menu.restaurant, COMMANDE_EN_LIGNE_DANS_APPLI).commandable ? categorieDePlats(menu.restaurant.categorie) : null;
  const ailleurs = categorieFiche ? listeDeCategorie(restaurants, categorieFiche, true).liste.filter(r => r.id !== menu!.restaurant.id).slice(0, 3) : [];
  function partagerFiche() {
    if (!selection) return;
    const lien = `${SITE_WEB}/restaurants/${selection.id}`;
    void Share.share({ message: `${titreRestaurant?.nom ?? 'Un restaurant'} sur Speedfood : ${lien}`, url: lien }).catch(() => undefined);
  }
  const entete = enteteAccueil({ maintenant, restaurants: restaurantsDansZone(restaurants, zone), listeComplete: suivant === null });
  // Annonce des démonstrations : d'après les restaurants chargés ; sur une fiche, l'encadré de l'en-tête le dit déjà.
  const annonceDemonstration = selection ? null : texteBandeauDemonstration(restaurants.length, restaurants.filter(r => r.demonstration).length);
  const nombreArticles = panier.panier.lignes.reduce((total, ligne) => total + ligne.quantite, 0);
  const sousTotal = panier.menu ? chiffrer(panier.panier, panier.menu.plats).total : null;
  // Barre d'onglets (G18) : l'onglet actif se déduit de l'état des écrans ; un appui donne l'état voulu. Panier et Compte s'affichent DANS la page, sous la barre.
  const onglet = ongletActif({ panierOuvert, compteOuvert, demandeCompte });
  // Chargement de la SUITE de la liste (restaurants déjà affichés, aucune fiche ouverte) : indicateur en bas, jamais au-dessus de la recherche.
  const chargeSuite = charge && !selection && restaurants.length > 0;
  const surRestaurants = onglet === 'restaurants';
  const barrePanierVisible = nombreArticles > 0 && surRestaurants;
  // Retour visuel à l'ajout : la barre du panier pulse une fois quand le nombre d'articles change. Mouvement réduit : aucun pulse, l'état final est posé directement.
  useEffect(() => {
    const avant = articlesPrecedents.current;
    articlesPrecedents.current = nombreArticles;
    if (avant === null || avant === nombreArticles) return;
    if (mouvementReduit) { echelleBarrePanier.setValue(1); return; }
    const duree = dureeMouvement(mouvementReduit, durees.base);
    const pulse = Animated.sequence([
      Animated.timing(echelleBarrePanier, { toValue: 1.04, duration: duree, useNativeDriver: true }),
      Animated.timing(echelleBarrePanier, { toValue: 1, duration: duree, useNativeDriver: true }),
    ]);
    pulse.start();
    return () => { pulse.stop(); echelleBarrePanier.setValue(1); };
  }, [nombreArticles, mouvementReduit, echelleBarrePanier]);
  // « Commande en cours » : le bouton de la carte ouvre le suivi de cette commande ; chaque changement d'onglet relit son état (la carte et le point de l'onglet Commandes restent justes).
  function voirCommandeEnCours() {
    if (enCours.commande === null) return;
    setPanierOuvert(false); setDemandeCompte({ reference: enCours.commande.reference }); setCompteOuvert(true);
  }
  useEffect(() => { enCours.recharger(); }, [onglet]);
  function choisirOnglet(id: IdOnglet) {
    const e = etatPourOnglet(id);
    setPanierOuvert(e.panierOuvert); setCompteOuvert(e.compteOuvert); setDemandeCompte(e.demandeCompte); setMessageRecommande('');
    if (e.panierOuvert) void panier.recharger();
  }
  // Retour Android depuis Commandes, Panier ou Compte : on revient à Restaurants au lieu de quitter l'application (la fiche, elle, a son propre retour plus haut).
  useEffect(() => {
    if (selection || onglet === 'restaurants' || Platform.OS === 'web') return;
    const abonnement = BackHandler.addEventListener('hardwareBackPress', () => { choisirOnglet('restaurants'); return true; });
    return () => abonnement.remove();
  }, [selection, onglet]);
  useEffect(() => {
    if (!liste || selection || onglet !== 'restaurants' || Platform.OS === 'web') return;
    const abonnement = BackHandler.addEventListener('hardwareBackPress', () => { voirListe(null); return true; });
    return () => abonnement.remove();
  }, [liste, selection, onglet]);
  return <View style={{ flex: 1, backgroundColor: c.fond }}>
    {/* Accueil : « Commander à … » en tête, toujours visible (le quartier est l'identité de Speedfood) ; la visite guidée reste dans Compte. */}
    {!selection && surRestaurants ? <View style={s.enteteAccueil}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Réserver à ${lieuLivraison(zone)}. Changer de quartier`} disabled={zones.length < 2} onPress={() => setZoneOuverte(true)} style={s.lieu}>
        <Icone nom="position" taille={24} couleur={c.action} />
        <View style={{ flex: 1 }}><Text style={s.lieuSurtitre}>Réserver à</Text><Text style={s.lieuTexte} numberOfLines={1}>{lieuLivraison(zone)}</Text></View>
        {zones.length >= 2 && <Icone nom="bas" taille={18} couleur={c.encre} />}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Aide et contact" onPress={() => setAideOuverte(true)} style={s.rondEntete}><Icone nom="message" taille={22} couleur={c.encre} /></Pressable>
    </View> : selection && surRestaurants ? null : <View style={s.entete}>
      <Image source={require('../../assets/images/speedfood.png')} style={{ width: 36, height: 36 }} /><Text style={s.marque}>Speedfood</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Aide et contact" onPress={() => setAideOuverte(true)} style={s.rondEntete}><Icone nom="message" taille={22} couleur={c.encre} /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Visite guidée" onPress={ouvrirVisite} style={s.rondEntete}><Icone nom="info" taille={22} couleur={c.encre} /></Pressable>
    </View>}
    {surRestaurants && ageHorsLigne !== null && <View accessibilityRole="alert" style={s.bandeauHorsLigne}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
        <Icone nom="alerte" taille={20} couleur={c.avertissement} />
        <Text style={s.bandeauHorsLigneTexte}>Vous êtes hors ligne : voici la dernière version gardée sur ce téléphone, {libelleAgeCache(ageHorsLigne)}. Prix et disponibilités peuvent avoir changé ; réserver demande le réseau.</Text>
      </View>
      <Action titre="Réessayer" secondaire agir={() => { void charger(selection); }} disabled={charge} />
    </View>}
    {surRestaurants && annonceDemonstration !== null && <View accessibilityRole="alert" style={s.bandeauHorsLigne}><Text style={s.bandeauDemonstrationTexte}>{annonceDemonstration}</Text></View>}
    <View style={surRestaurants ? { flex: 1 } : { display: 'none' }}>
    <ScrollView ref={defilementCatalogue} style={{ flex: 1 }} contentContainerStyle={s.contenu} keyboardShouldPersistTaps="handled" scrollEventThrottle={64} onScroll={e => { const y = e.nativeEvent.contentOffset.y; if (!selection) { positionAccueil.current = y; return; } const collee = decision.barreRubriques && y > yRubriques.current; if (collee !== barreCollee) setBarreCollee(collee); }}>
      {selection && <HeroFiche url={(menu?.restaurant.photoUrl ?? selection.photoUrl) ?? selection.couvertureUrl ?? null} nom={titreRestaurant?.nom ?? selection.nom} retour={retour} partager={partagerFiche} />}
      {selection && menu && <StatutFiche restaurant={menu.restaurant} maintenant={maintenant} />}
      {selection && <View style={s.ligneTitreFiche}><Text accessibilityRole="header" style={[s.titre, { flex: 1 }]}>{titreRestaurant?.nom ?? selection.nom}</Text><FavoriFiche restaurantId={selection.id} nom={titreRestaurant?.nom ?? selection.nom ?? 'ce restaurant'} version={compteOuvert ? 1 : 0} ouvrirCompte={() => setCompteOuvert(true)} /></View>}
      {selection && menu && <EnteteFiche key={'entete-' + menu.restaurant.id} restaurant={menu.restaurant} />}
      {COMMANDE_EN_LIGNE_DANS_APPLI && panier.statut !== '' && panier.statut !== 'Panier enregistré sur cet appareil' && panier.statut !== 'Panier restauré sur cet appareil' && <Text accessibilityLiveRegion="polite" style={s.secondaire}>{panier.statut}</Text>}
      {COMMANDE_EN_LIGNE_DANS_APPLI && panier.erreur && <><Text accessibilityRole="alert" style={s.texte}>{panier.erreur}</Text><Action titre="Réessayer l’enregistrement du panier" agir={panier.reessayer} icone="actualiser" secondaire /></>}
      {messagePanier !== '' && <Text accessibilityRole="alert" style={s.texte}>{messagePanier}</Text>}
      {messageNotifications !== '' && <Text accessibilityLiveRegion="polite" style={s.secondaire}>{messageNotifications}</Text>}
      {selection && <ReserverTableReel key={selection.id} session={gestion} restaurantId={selection.id} restaurantNom={titreRestaurant?.nom ?? selection.nom} plats={menu?.plats} relireQuand={String(compteOuvert) + '|' + (menu?.luLe ?? '')} ouvrirConnexion={() => { setCommandeOuverte(false); setPanierOuvert(false); setDemandeCompte(null); setCompteOuvert(true); }} />}
      {erreur && <View style={s.note}><Dessin nom={erreur.startsWith('Ce restaurant') ? 'aucunResultat' : 'erreurServeur'} largeur={150} /><Text accessibilityRole="alert" style={s.texte}>{erreur}</Text>{!charge && <Action titre="Réessayer" agir={() => { void charger(selection); }} />}</View>}
      {/* Chargement initial ou d'un menu : en haut. La SUITE de la liste se charge en bas, à la place du bouton : la recherche et les filtres ne bougent plus. */}
      {/* Essai Android : l'indicateur de chargement au-dessus du champ déplaçait la recherche et les filtres (un toucher tombait sur le champ et rouvrait le clavier). Sur l'accueil, il est désormais SOUS les filtres. */}
      {charge && !chargeSuite && selection && <View accessibilityLiveRegion="polite" style={{ gap: 10, alignItems: 'center' }}><ActivityIndicator color={c.action} /><Text style={s.texte}>Chargement du menu…</Text></View>}
      {!selection && COMMANDE_EN_LIGNE_DANS_APPLI && enCours.commande !== null && <CarteCommandeEnCours commande={enCours.commande} suivre={voirCommandeEnCours} />}
      {!selection && <>
        <View style={s.carteRecherche}>
        <Text accessibilityRole="header" style={s.titreRecherche}>Combien ça <Text style={{ color: c.action }}>coûte</Text> ?</Text>
        <View style={s.rechercheBoite}><Icone nom="recherche" taille={20} couleur={c.secondaire} /><TextInput accessibilityLabel="Qu’est-ce que vous cherchez ? Un plat, une boisson, un produit" placeholder="Un plat, une boisson, un produit…" placeholderTextColor={c.secondaire} value={recherche} onChangeText={v => setRecherche(saisieRechercheSure(v))} maxLength={RECHERCHE_LONGUEUR_MAX} returnKeyType="search" style={s.rechercheChamp} />{recherche !== '' && <Pressable accessibilityRole="button" accessibilityLabel="Effacer la recherche" hitSlop={10} onPress={() => setRecherche('')}><Icone nom="fermer" taille={20} couleur={c.secondaire} /></Pressable>}</View>
        {recherche.trim().length < 2 && budget === null && !budgetOuvert && <FamillesAccueil catalogue={catalogueAccueil} maintenant={maintenant} choisir={q => setRecherche(q)} />}
        {/* Raccourcis facultatifs : la recherche marche sans position ni budget. */}
        <View style={s.raccourcis}>
          <Pressable accessibilityRole="button" accessibilityLabel="Près de moi : trier par distance (votre position reste sur le téléphone)" accessibilityState={{ selected: etatOffres.tri === 'distance' }} onPress={() => { void personnalisation.situer(); setEtatOffres(e => ({ ...e, tri: 'distance' })); }} style={[s.puce, etatOffres.tri === 'distance' && s.puceChoisie]}><Text style={[s.puceTexte, etatOffres.tri === 'distance' && s.puceTexteChoisi]}>Près de moi</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={budget ? `Dans mon budget : ${budget} GNF ou moins. Changer` : 'Dans mon budget : trouver un plat dans mon budget'} accessibilityState={{ expanded: budgetOuvert, selected: budget !== null }} onPress={() => setBudgetOuvert(v => !v)} style={[s.puce, budget !== null && s.puceChoisie]}><Text style={[s.puceTexte, budget !== null && s.puceTexteChoisi]}>{budget ? `${new Intl.NumberFormat('fr-FR').format(budget)} GNF max` : 'Dans mon budget'}</Text></Pressable>
        </View>
        {budgetOuvert && <View style={s.raccourcis}>{BUDGETS_GNF.map(m => <Pressable key={m} accessibilityRole="button" accessibilityState={{ selected: budget === m }} onPress={() => choisirBudget(m)} style={[s.puce, budget === m && s.puceChoisie]}><Text style={[s.puceTexte, budget === m && s.puceTexteChoisi]}>{new Intl.NumberFormat('fr-FR').format(m)} GNF</Text></Pressable>)}</View>}
        </View>
        {liste && !enRecherche && <>
          <View style={s.teteSection}><Text accessibilityRole="header" style={[s.titreSection, { flex: 1 }]}>{CATEGORIES_PLATS.find(k => k.cle === liste.categorie)?.libelle ?? 'Tous les restaurants'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Retour à l’accueil" onPress={() => voirListe(null)} style={s.lienZone}><Text style={s.lien}>Retour</Text></Pressable></View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center', paddingVertical: 2 }}>{filtresVisibles(COMMANDE_EN_LIGNE_DANS_APPLI).map(f => <Pressable key={f.id} accessibilityRole="button" accessibilityState={{ selected: filtre === f.id }} onPress={() => setFiltre(f.id)} style={[s.puce, filtre === f.id && s.puceChoisie]}><Text style={[s.puceTexte, filtre === f.id && s.puceTexteChoisi]}>{f.libelle}</Text></Pressable>)}{favorisIds.size > 0 && <Pressable accessibilityRole="button" accessibilityLabel="Mes favoris" accessibilityState={{ selected: favorisSeulement }} onPress={() => setFavorisSeulement(v => !v)} style={[s.puce, favorisSeulement && s.puceChoisie]}><Text style={[s.puceTexte, favorisSeulement && s.puceTexteChoisi]}>Mes favoris</Text></Pressable>}</ScrollView>
        </>}
        {/* Premier chargement : l'accueil est déjà utilisable (recherche en haut) ; l'attente s'affiche SOUS la recherche et les filtres, sans les déplacer (29/11/2026). */}
        {charge && !chargeSuite && <View accessibilityLiveRegion="polite" style={s.chargeSuite}><ActivityIndicator color={c.action} /><Text style={s.secondaire}>Chargement des restaurants…</Text></View>}
        {charge && restaurants.length === 0 && <Squelette lignes={4} />}
        {surAccueil && restaurants.length > 0 && <>
          <View style={s.teteSection}><Text accessibilityRole="header" style={s.titreSection}>Ouvert maintenant</Text><Pressable accessibilityRole="button" accessibilityLabel="Tout voir : tous les restaurants" onPress={() => voirListe({ categorie: null })} style={s.lienZone}><Text style={s.lien}>Tout voir</Text></Pressable></View>
          {ouvertsAccueil.length > 0 ? <RangeeOuverts restaurants={ouvertsAccueil} ouvrir={ouvrir} /> : <Text style={s.secondaire}>{entete.ligne ?? 'Aucun établissement n’est ouvert en ce moment.'}</Text>}
          <Text accessibilityRole="header" style={s.titreSection}>Catégories</Text>
          <GrilleCategories categories={categoriesNonVides(dansZone)} choisir={categorie => voirListe({ categorie })} />
        </>}
        {recherche.trim().length >= 2 && <ResultatsOffres etatIndex={rechercheArticles.etat} index={rechercheArticles.index} saisie={rechercheArticles.saisieRetenue} perso={resultatPerso} gouts={personnalisation.contexte.gouts} ecartes={ecartes} repere={repere} position={personnalisation.contexte.position} etat={{ ...etatOffres, filtres: { ...etatOffres.filtres, budgetMax: budget ?? etatOffres.filtres.budgetMax } }} changer={changerOffres} ouvrir={ouvrirOffre} situer={() => { void personnalisation.situer(); }} />}
        {recherche.trim().length < 2 && budget !== null && <ResultatsBudget etatIndex={rechercheArticles.etat} index={rechercheArticles.index} budget={budget} repere={repere} position={personnalisation.contexte.position} ouvrir={ouvrirOffre} />}
        {recherche.trim().length >= 2 && visibles.length > 0 && <Text accessibilityRole="header" style={s.titreSection}>Restaurants</Text>}
        {COMMANDE_EN_LIGNE_DANS_APPLI && memos.length > 0 && <><Text accessibilityRole="header" style={s.titreSection}>Vos habitudes</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rangeeVedette}>{memos.map(m => { const resto = restaurants.find(r => r.id === m.restaurantId); return <Pressable key={m.reference} accessibilityRole="button" accessibilityLabel={`Commander à nouveau ${resto?.nom ?? m.reference}`} onPress={() => lancerRecommande(m.reference)} style={[s.carte, s.carteVedette]}><Text style={s.nom}>{resto?.nom ?? 'Ancienne commande'}</Text><Text style={s.texte}>{m.reference} · {m.lignes.reduce((t, l) => t + l.quantite, 0)} article{m.lignes.reduce((t, l) => t + l.quantite, 0) > 1 ? 's' : ''}</Text><Text style={{ color: c.action, fontFamily: polices.texte, fontWeight: '700' }}>Commander à nouveau</Text></Pressable>; })}</ScrollView></>}
        {surAccueil && <PourVousAccueil gouts={personnalisation.contexte.gouts} catalogue={catalogueAccueil} ouvrir={ouvrirOffre} />}
        {surAccueil && <View style={s.bandeauPaiement}><View style={{ flex: 1, gap: 2 }}><Text style={s.bandeauPaiementTitre}>Réservez, payez sur place</Text><Text style={s.bandeauPaiementTexte}>Le restaurant confirme votre table. Aucun paiement à l’avance.</Text></View><Icone nom="coche" taille={30} couleur={c.encre} /></View>}
        {montrerListe && accueilListe.ouverts.length > 0 && <View style={s.teteSection}><Text accessibilityRole="header" style={s.titreSection}>Ouverts maintenant</Text><Text style={s.compteSection}>{accueilListe.ouverts.length} restaurant{accueilListe.ouverts.length > 1 ? 's' : ''}</Text></View>}
        {montrerListe && accueilListe.ouverts.map(r => <CarteRestaurantAccueil key={'ouvert-' + r.id} restaurant={r} maintenant={maintenant} ouvrir={() => ouvrir(r)} />)}
        {montrerListe && accueilListe.ouverts.length === 0 && accueilListe.fermes.length > 0 && entete.ligne !== null && <View style={s.note}><Text style={s.texte}>{entete.ligne} Vous pouvez déjà parcourir les menus.</Text></View>}
        {montrerListe && accueilListe.fermes.length > 0 && <Text accessibilityRole="header" style={[s.titreSection, s.titreFermes]}>Fermés pour le moment</Text>}
        {montrerListe && accueilListe.fermes.map(r => <CarteRestaurantAccueil key={'ferme-' + r.id} variante="compacte" restaurant={r} maintenant={maintenant} ouvrir={() => ouvrir(r)} />)}
        {!charge && !erreur && (montrerListe || restaurants.length === 0) && visibles.length === 0 && !(resultatPerso?.restaurants.length) && !(recherche.trim().length >= 2 && rechercheArticles.etat === 'chargement') && <><Dessin nom={restaurants.length ? 'aucunResultat' : 'aucunRestaurantProche'} /><Text style={s.texte}>{restaurants.length ? 'Aucun restaurant ne correspond à votre recherche.' : 'Aucun restaurant disponible au catalogue pour le moment.'}</Text></>}
        {chargeSuite ? <View accessibilityLiveRegion="polite" style={s.chargeSuite}><ActivityIndicator color={c.action} /><Text style={s.secondaire}>Chargement d’autres restaurants…</Text></View>
          : suivant && <Action titre="Charger plus de restaurants" disabled={charge} agir={() => { void charger(null, suivant); }} icone="plus" secondaire />}
      </>}
      {menu && <>
        {ailleurs.length > 0 && <><Text accessibilityRole="header" style={s.titreSection}>Ouvert maintenant</Text>{ailleurs.map(r => <CarteRestaurantAccueil key={'ailleurs-' + r.id} variante="compacte" restaurant={r} maintenant={maintenant} ouvrir={() => ouvrir(r)} />)}</>}
        <Text accessibilityRole="header" style={s.titreSection}>Menu</Text>
        {decision.recherche && <View style={s.rechercheBoite}><Icone nom="recherche" taille={20} couleur={c.secondaire} /><TextInput accessibilityLabel="Chercher un plat dans le menu" placeholder="Chercher un plat" placeholderTextColor={c.secondaire} value={rechercheMenu} onChangeText={v => setRechercheMenu(saisieRechercheSure(v))} maxLength={RECHERCHE_LONGUEUR_MAX} returnKeyType="search" style={s.rechercheChamp} /></View>}
        {decision.barreRubriques && <View onLayout={e => { yRubriques.current = e.nativeEvent.layout.y; }} style={s.rubriques}><RubriquesMenu rubriques={decision.rubriques} total={decision.nombrePlats} active={rubriqueActive} choisir={choisirRubrique} ouvrirListe={() => setToutesRubriques(true)} /></View>}
        {legendeAConfirmer(menu.restaurant, menu.plats) !== null && <Text style={s.secondaire}>{legendeAConfirmer(menu.restaurant, menu.plats)}</Text>}
        {groupesVisibles.map(g => <View key={'section-' + g.titre}>
          {groupesMenu.length > 1 && <Text accessibilityRole="header" style={s.titreRubrique}>{g.titre}</Text>}
          {ordonnerPlats(g.plats).map(p => <CartePlat key={p.id} plat={p} desactive={!panier.pret} commandable={commandabilite(menu.restaurant, COMMANDE_EN_LIGNE_DANS_APPLI).commandable} motif={motifNonCommandable(menu.restaurant, maintenant)} maintenant={maintenant} ajouter={() => demanderAjout(p)} ouvrirDetail={() => setPlatDetail(p)} />)}
        </View>)}
        {menu.plats.length > 0 && groupesVisibles.length === 0 && <Text accessibilityLiveRegion="polite" style={s.secondaire}>Aucun plat ne correspond à « {rechercheMenu.trim()} ».</Text>}
        {!menu.plats.length && <><Dessin nom="donneesIndisponibles" /><Text style={s.texte}>Aucun plat publié pour ce restaurant.</Text></>}
        {menu.suivant && !charge && <Action titre="Charger la suite du menu" agir={() => { void charger(selection, menu.suivant); }} icone="plus" secondaire />}
        <InfosPratiques restaurant={menu.restaurant} />
      </>}
      {(selection ? menu?.luLe : lectureLe) && <Text style={s.secondaire}>Mis à jour le {dateLisible((selection ? menu!.luLe : lectureLe)!)}. La disponibilité peut évoluer.</Text>}
      <Action titre={selection ? 'Actualiser le menu' : 'Actualiser les restaurants'} disabled={charge} agir={() => { void charger(selection); }} icone="actualiser" iconeSeule secondaire />
    </ScrollView>
    {selection && barreCollee && <View style={s.rubriquesCollees}><RubriquesMenu rubriques={decision.rubriques} total={decision.nombrePlats} active={rubriqueActive} choisir={choisirRubrique} ouvrirListe={() => setToutesRubriques(true)} /></View>}
    </View>
    <ListeRubriques visible={toutesRubriques && selection !== null} rubriques={decision.rubriques} total={decision.nombrePlats} active={rubriqueActive} choisir={choisirRubrique} fermer={() => setToutesRubriques(false)} />
    {barrePanierVisible && <Animated.View style={[s.barrePanierZone, { transform: [{ scale: echelleBarrePanier }] }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Voir le panier : ${nombreArticles} article${nombreArticles > 1 ? 's' : ''}, ${sousTotal === null ? 'total à vérifier' : `sous-total indicatif ${new Intl.NumberFormat('fr-FR').format(sousTotal)} GNF`}`} onPress={validerCommande} style={s.barrePanier}>
        <View style={s.barrePanierCompte}><Text style={s.barrePanierCompteTexte}>{nombreArticles}</Text></View>
        <Text style={s.barrePanierTitre}>Voir le panier</Text>
        <Text style={s.barrePanierSousTitre}>{sousTotal === null ? 'À vérifier' : `${new Intl.NumberFormat('fr-FR').format(sousTotal)} GNF`}</Text>
      </Pressable>
    </Animated.View>}
    <PanierReelVue enModal={false} information={messageRecommande} ouvert={onglet === 'panier'} fermer={() => setPanierOuvert(false)} parcourir={() => { choisirOnglet('restaurants'); if (selection) retour(); }} etat={panier} commander={() => { setPanierOuvert(false); setCommandeOuverte(true); }} />
    <CompteReel revenirCommande={() => { setOrientation(null); setCompteOuvert(false); setDemandeCompte(null); setCommandeOuverte(true); }} ouvrirCommandes={COMMANDE_EN_LIGNE_DANS_APPLI ? () => choisirOnglet('commandes') : undefined} orientation={orientation} orientationTraitee={() => { const reprendre = orientation?.reprise === 'commande'; setOrientation(null); if (reprendre) { setCompteOuvert(false); setDemandeCompte(null); setCommandeOuverte(true); } }} ouvrirAide={() => setAideOuverte(true)} remonter={remonterCompte} enModal={false} vue={onglet === 'commandes' && COMMANDE_EN_LIGNE_DANS_APPLI ? 'commandes' : onglet === 'reservations' || onglet === 'commandes' ? 'reservations' : 'compte'} ouvert={onglet === 'compte' || onglet === 'commandes' || onglet === 'reservations'} fermer={() => { setCompteOuvert(false); setDemandeCompte(null); }} demande={demandeCompte} recommander={COMMANDE_EN_LIGNE_DANS_APPLI ? { references: new Set(memos.map(m => m.reference)), lancer: lancerRecommande } : null} ouvrirCandidature={() => setCandidatureOuverte(true)} parametres={{ ouvrirVisite, oublierCommandes: async () => { const m = await ouvrirCommandesEnvoyees(); await m.oublier(); setMemos([]); await gestion.oublierCommandesAppareil(); } }} />
    <BarreOnglets actif={ongletMisEnAvant(onglet)} articles={nombreArticles} commandeEnCours={COMMANDE_EN_LIGNE_DANS_APPLI && enCours.commande !== null} choisir={choisirOnglet} />
    <CommandeReelle zoneAccueil={zone?.nom ?? null} ajouterPlats={() => { setCommandeOuverte(false); setPanierOuvert(false); }} ouvert={commandeOuverte} surVerrou={v => { commandeVerrouillee.current = v; ouvertureSuivi.verrouillageChange(); ouvertureResto.verrouillageChange(); ouvertureReservations.verrouillageChange(); }} fermer={() => { setCommandeOuverte(false); setPanierOuvert(true); void panier.recharger(); }} etat={panier}
      ouvrirCompte={() => { setCommandeOuverte(false); setDemandeCompte(null); setOrientation({ profil: 'client', action: 'existant', reprise: 'commande' }); setCompteOuvert(true); }}
      verifierCommandes={() => { setCommandeOuverte(false); setDemandeCompte({ reference: null }); setCompteOuvert(true); }}
      apresSucces={(reference, envoye) => { memoriserEnvoi(reference, envoye); setTimeout(() => enCours.recharger(), 2000); setMessageRecommande(''); setCommandeOuverte(false); setPanierOuvert(false); setDemandeCompte({ reference }); setCompteOuvert(true); void notifications.apresCommande().then(e => setMessageNotifications(e ? MESSAGES_ETAT[e] : '')); }} />
    <AideReelle ouvert={aideOuverte} fermer={() => setAideOuverte(false)} />
    <VisiteGuidee ouvert={visiteOuverte} variante="client" fermer={() => { setVisiteOuverte(false); setRemonterCompte(n => n + 1); }} />
    <CandidatureReel ouvert={candidatureOuverte} fermer={() => setCandidatureOuverte(false)} ouvrirCompte={() => { setDemandeCompte(null); setCompteOuvert(true); }} />
    <ChoixZone visible={zoneOuverte} zones={zones} nombres={nombreParZone(restaurants, zones)} total={restaurants.length} courante={zone} choisir={choisirZone} fermer={() => setZoneOuverte(false)} />
    <ChoixSupplements key={(platEnChoix?.id ?? 'aucun') + ':' + optionsPrechoisies.join(',')} plat={platEnChoix} selectionInitiale={optionsPrechoisies} annuler={() => { setPlatEnChoix(null); setOptionsPrechoisies([]); }} confirmer={ids => { const p = platEnChoix; setPlatEnChoix(null); setOptionsPrechoisies([]); if (p) ajouterAuPanier(p, ids); }} />
    <DetailPlat key={platDetail?.id ?? 'aucun'} plat={platDetail} fermer={() => setPlatDetail(null)} desactive={!panier.pret} commandable={menu ? commandabilite(menu.restaurant, COMMANDE_EN_LIGNE_DANS_APPLI).commandable : true} ajouter={(p) => demanderAjout(p)} restaurant={menu ? { id: menu.restaurant.id, nom: menu.restaurant.nom } : undefined} dejaCommande={platDetail !== null && memos.some(m => m.restaurantId === menu?.restaurant.id && m.lignes.some(l => l.platId === platDetail.id))} signalerPhoto={(p) => { setPlatDetail(null); void (async () => { const numero = await lireAide(); const adresse = adresseWhatsApp(numero); if (adresse) { const texte = encodeURIComponent(`Bonjour Speedfood, je signale une photo inexacte : « ${p.nom} » chez ${menu?.restaurant.nom ?? 'un restaurant'} (plat ${p.id}).`); await Linking.openURL(`${adresse}?text=${texte}`).catch(() => { setMessagePanier('Impossible d’ouvrir WhatsApp : signalez cette photo depuis l’aide, en haut de l’écran.'); }); } else { setMessagePanier('Assistance indisponible pour le moment : ouvrez l’aide depuis le bandeau pour signaler cette photo.'); } })(); }} />
    <ChangerRestaurant visible={remplacement !== null} nomPanier={panier.menu?.restaurant.nom ?? null} vider={remplacerPanier} garder={() => setRemplacement(null)} />
    <ChangerRestaurant visible={recommandeEnAttente !== null} titreAction="Vider et recommander" nomPanier={panier.menu?.restaurant.nom ?? null} vider={() => { if (recommandeEnAttente) void recommander(recommandeEnAttente); }} garder={() => setRecommandeEnAttente(null)} />
  </View>;
}
const useSTheme = feuille(c => ({
  entete: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 20, backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.bordure },
  marque: { fontFamily: polices.titre, fontSize: 26, color: c.encre, flex: 1 }, badge: { color: c.encre, backgroundColor: c.mangue, padding: 8, borderRadius: 10, fontSize: 11, fontFamily: polices.texte },
  // Bas de liste : la place de la barre « Voir le panier » (environ 90 px) est réservée, le dernier résultat reste touchable.
  contenu: { padding: 16, gap: 18, width: '100%', maxWidth: 760, alignSelf: 'center', paddingBottom: 120 },
  bandeauHorsLigne: { marginHorizontal: 16, marginBottom: 8, padding: 12, gap: 10, borderRadius: 14, backgroundColor: c.avertissementFond },
  bandeauHorsLigneTexte: { flex: 1, fontFamily: polices.texte, fontSize: 14, lineHeight: 20, color: c.avertissement },
  bandeauDemonstrationTexte: { fontFamily: polices.texte, fontSize: 14, lineHeight: 20, color: c.avertissement },
  surtitre: { color: c.secondaire, fontFamily: polices.texte, fontSize: 11 }, titre: { color: c.encre, fontFamily: polices.titre, fontSize: 28, lineHeight: 33 },
  texte: { color: c.encre, fontFamily: polices.texte, fontSize: 15, lineHeight: 23 }, secondaire: { color: c.secondaire, fontFamily: polices.texte, fontSize: 12, lineHeight: 19 },
  puceZone: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 48, paddingHorizontal: 14, borderRadius: 24, borderWidth: 1.5, borderColor: c.encre, backgroundColor: c.surface }, puceTexte: { color: c.encre, fontFamily: polices.texte, fontWeight: '600', fontSize: 14 },
  carte: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.bordure, borderRadius: 22, padding: 20, gap: 10 }, carteVedette: { width: 248 }, rangeeVedette: { gap: 12, paddingVertical: 2 }, nom: { color: c.encre, fontFamily: polices.titre, fontSize: 22 }, titreSection: { color: c.encre, fontFamily: polices.titre, fontSize: 20, lineHeight: 28 },
  chargeSuite: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 48 },
  note: { backgroundColor: c.avertissementFond, borderRadius: 16, padding: 16, gap: 12 }, rechercheBoite: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surface, borderWidth: 1, borderColor: c.champBordure, borderRadius: 18, minHeight: 56, paddingHorizontal: 16 }, rechercheChamp: { flex: 1, minHeight: 54, fontFamily: polices.texte, fontSize: 15, color: c.encre },
  ligneTitreFiche: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  enteteAccueil: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.bordure },
  lieu: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 }, lieuSurtitre: { color: c.secondaire, fontFamily: polices.texte, fontSize: 12, fontWeight: '600' }, lieuTexte: { color: c.encre, fontFamily: polices.texte, fontSize: 17, fontWeight: '700' },
  carteRecherche: { gap: 12, padding: 16, borderRadius: 20, borderWidth: 1, borderColor: c.bordure, backgroundColor: c.surface },
  titreRecherche: { color: c.encre, fontFamily: polices.titre, fontWeight: '700', fontSize: 24, lineHeight: 32 },
  lienZone: { minHeight: 44, justifyContent: 'center' }, lien: { color: c.action, fontFamily: polices.texte, fontSize: 14, fontWeight: '700' },
  raccourcis: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  puce: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: c.contour, backgroundColor: c.surface, justifyContent: 'center' }, puceChoisie: { backgroundColor: c.encre, borderColor: c.encre }, puceTexteChoisi: { color: c.surAction, fontWeight: '600' },
  bandeauPaiement: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18, backgroundColor: c.mangue }, bandeauPaiementTitre: { color: c.encre, fontFamily: polices.titre, fontSize: 18 }, bandeauPaiementTexte: { color: c.encre, fontFamily: polices.texte, fontSize: 13, lineHeight: 18 },
  teteSection: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 4 }, compteSection: { color: c.secondaire, fontFamily: polices.texte, fontSize: 13, fontWeight: '600' }, titreFermes: { color: c.secondaire, fontSize: 20 },
  rondEntete: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.bordure, backgroundColor: c.surface },
  action: { backgroundColor: c.action, minHeight: 48, padding: 14, borderRadius: 26, justifyContent: 'center', alignItems: 'center' }, actionTexte: { color: c.surAction, fontFamily: polices.texte, fontWeight: '700', fontSize: 14 },
  barrePanierZone: { marginHorizontal: 16, marginBottom: 12 },
  barrePanier: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, borderRadius: 28, backgroundColor: c.action, shadowColor: c.encre, shadowOpacity: 0.2, shadowRadius: 10, elevation: 5 },
  barrePanierCompte: { minWidth: 30, height: 30, borderRadius: 15, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: c.actionTeinteTexte }, barrePanierCompteTexte: { color: c.surAction, fontFamily: polices.texte, fontSize: 14, fontWeight: '700' },
  barrePanierTitre: { flex: 1, color: c.surAction, fontFamily: polices.texte, fontSize: 16, fontWeight: '700', textAlign: 'center' }, barrePanierSousTitre: { color: c.surAction, fontFamily: polices.texte, fontSize: 15, fontWeight: '700' },
  rubriques: { marginHorizontal: -16 }, rubriquesCollees: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: c.fond, borderBottomWidth: 1, borderBottomColor: c.bordure },
  titreRubrique: { color: c.encre, fontFamily: polices.titre, fontSize: 16, lineHeight: 24, marginTop: 4 },
}));
