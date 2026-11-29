import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CLE_ACCUEIL_VU, DIAPOS_ACCUEIL, LIEN_ESPACE_PRO, etapePrecedente, libelleFinVisite, MESSAGE_LIVREUR_A_ACTIVER, MESSAGE_PAS_LIVREUR, MESSAGE_PAS_RESTAURATEUR, PROFILS_ACCUEIL,
  accesDepuisAction, doitAfficherAccueil, etapeAccueil, orienterApresConnexion,
} from '../src/accueil/parcours-accueil.ts';
import { abonnerOrientation, deposerOrientation, prendreOrientation } from '../src/accueil/orientation.ts';

/** Parcours d'accueil du premier lancement (27/11/2026) : visite en quatre écrans, « Qui êtes-vous ? », puis l'espace du profil choisi. */
const lire = (p: string) => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');

test('visite (29/11/2026) : recherche, paiement après confirmation, repère, entrée ; textes de Malika, plus de « menus confirmés chaque jour »', () => {
  assert.deepEqual(DIAPOS_ACCUEIL.map(d => d.scene), ['recherche', 'commande', 'livraison', 'entree']);
  for (const d of DIAPOS_ACCUEIL) { assert.ok(d.titre.length > 5 && d.titre.length <= 48, d.titre); assert.ok(d.texte.length > 20 && d.texte.length <= 160, d.texte); }
  assert.deepEqual(DIAPOS_ACCUEIL.map(d => d.titre), ['Trouvez le plat qui vous fait envie', 'Commandez sans payer d’avance', 'Guidez le livreur jusqu’à vous', 'Que cherchez-vous aujourd’hui ?']);
  assert.equal(DIAPOS_ACCUEIL[0].texte, 'Cherchez un plat, une boisson ou un produit. Comparez les établissements qui le proposent, près de vous ou plus loin.');
  assert.equal(DIAPOS_ACCUEIL[1].texte, 'Le restaurant confirme votre commande. Vous réglez ensuite avec l’un des moyens qu’il accepte.');
  assert.equal(DIAPOS_ACCUEIL[2].texte, 'Pour une livraison, indiquez un repère facile à reconnaître, comme la pharmacie ou le carrefour voisin. Vous pouvez aussi partager votre position.');
  assert.ok(DIAPOS_ACCUEIL.every(d => !/confirmés chaque jour|en direct/.test(d.texte)), 'ni promesse de menus confirmés chaque jour, ni suivi en direct');
  assert.equal(libelleFinVisite(false), 'Explorer les plats'); assert.equal(libelleFinVisite(true), 'Terminer la visite');
  assert.equal(LIEN_ESPACE_PRO, 'Je suis restaurateur ou livreur');
  assert.equal(etapePrecedente(0), 0); assert.equal(etapePrecedente(2), 1);
  assert.deepEqual(PROFILS_ACCUEIL.map(p => p.profil), ['client', 'restaurateur', 'livreur']);
  assert.equal(CLE_ACCUEIL_VU, 'speedfood.accueil.vu.v1');
});

test('accueil : affiché au premier lancement seulement, jamais à une personne connectée', () => {
  assert.equal(doitAfficherAccueil(null, false), true);
  assert.equal(doitAfficherAccueil(undefined, false), true);
  assert.equal(doitAfficherAccueil('1', false), false);
  assert.equal(doitAfficherAccueil(null, true), false); // mise à jour de l'appli : déjà connecté
  assert.equal(doitAfficherAccueil('autre', false), true);
});

test('accueil : progression de la visite, puis le choix du profil (jamais hors bornes)', () => {
  assert.deepEqual(etapeAccueil(0, 4), { page: 1, versChoix: false });
  assert.deepEqual(etapeAccueil(2, 4), { page: 3, versChoix: false });
  assert.deepEqual(etapeAccueil(3, 4), { page: 3, versChoix: true });
  assert.deepEqual(etapeAccueil(9, 4), { page: 3, versChoix: true });
  assert.deepEqual(etapeAccueil(-3, 4), { page: 1, versChoix: false });
  assert.equal(accesDepuisAction('nouveau'), 'inscription'); assert.equal(accesDepuisAction('existant'), 'connexion');
});

test('orientation : attend les rôles, puis ouvre l’espace que le SERVEUR reconnaît (le choix d’accueil ne donne aucun droit)', () => {
  const sansRole = { restaurateur: false, livreur: false };
  assert.deepEqual(orienterApresConnexion({ profil: 'restaurateur', action: 'existant' }, { restaurateur: null, livreur: false }), { genre: 'attendre' });
  assert.deepEqual(orienterApresConnexion({ profil: 'client', action: 'nouveau' }, sansRole), { genre: 'catalogue' });
  assert.deepEqual(orienterApresConnexion({ profil: 'client', action: 'existant' }, { restaurateur: true, livreur: true }), { genre: 'catalogue' });
  assert.deepEqual(orienterApresConnexion({ profil: 'restaurateur', action: 'existant' }, { restaurateur: true, livreur: false }), { genre: 'espace', espace: 'restaurateur' });
  assert.deepEqual(orienterApresConnexion({ profil: 'restaurateur', action: 'nouveau' }, sansRole), { genre: 'candidature' });
  assert.deepEqual(orienterApresConnexion({ profil: 'restaurateur', action: 'existant' }, sansRole), { genre: 'message', message: MESSAGE_PAS_RESTAURATEUR });
  assert.deepEqual(orienterApresConnexion({ profil: 'livreur', action: 'existant' }, { restaurateur: false, livreur: true }), { genre: 'espace', espace: 'livreur' });
  assert.deepEqual(orienterApresConnexion({ profil: 'livreur', action: 'nouveau' }, sansRole), { genre: 'message', message: MESSAGE_LIVREUR_A_ACTIVER });
  assert.deepEqual(orienterApresConnexion({ profil: 'livreur', action: 'existant' }, sansRole), { genre: 'message', message: MESSAGE_PAS_LIVREUR });
});

test('orientation déposée : prise une seule fois, les écouteurs sont prévenus et peuvent se désabonner', () => {
  assert.equal(prendreOrientation(), null);
  const recues: string[] = []; const fin = abonnerOrientation(o => recues.push(o.profil + ':' + o.action));
  deposerOrientation({ profil: 'livreur', action: 'nouveau' });
  assert.deepEqual(recues, ['livreur:nouveau']);
  assert.deepEqual(prendreOrientation(), { profil: 'livreur', action: 'nouveau' });
  assert.equal(prendreOrientation(), null);
  fin(); deposerOrientation({ profil: 'client', action: 'existant' }); assert.equal(recues.length, 1); prendreOrientation();
});

test('câblage : intro hors zone sûre, visite après l’intro, orientation transmise, lien « espace pro » vers Mon compte, session restaurée une seule fois', () => {
  const layout = lire('app/_layout.tsx');
  assert.match(layout, /\{introTerminee && <AccueilPremierLancement \/>\}<\/SafeAreaView>\{!introTerminee && <IntroLogo/, 'l’intro couvre toute la fenêtre, comme l’écran de lancement');
  const catalogue = lire('catalogue/CatalogueReel.tsx');
  assert.match(catalogue, /abonnerOrientation\(ouvrir\)/); assert.match(catalogue, /<CompteReel [^\n]*? orientation=\{orientation\} orientationTraitee=/);
  assert.match(catalogue, /abonnerCompteVisiteur\(\(\) => \{ setOrientation\(null\); setDemandeCompte\(null\); setPanierOuvert\(false\); setCompteOuvert\(true\); setRemonterCompte\(n => n \+ 1\); \}\)/, 'sans orientation : aucun espace choisi d’avance');
  assert.match(catalogue, /abonnerFinVisite\(\(\) => setRemonterCompte\(n => n \+ 1\)\)/);
  const compte = lire('connexion/CompteReel.tsx');
  assert.match(compte, /export function restaurerSession\(\)/);
  assert.equal((compte.match(/gestion\.restaurer\(\)/g) ?? []).length, 2, 'restaurerSession + le bouton « Relire la session protégée »');
  assert.match(compte, /orienterApresConnexion\(orientation,\{restaurateur,livreur\}\)/);
  assert.match(compte, /\},\[ouvert,vue,remonter\]\);/, 'chaque fin de visite remet le sélecteur d’espace à zéro');
  const accueil = lire('accueil/AccueilPremierLancement.tsx');
  assert.match(accueil, /restaurerSession\(\)/);
  assert.match(accueil, /<Bouton titre="Passer" variante="texte" onPress=\{fermer\} \/>/);
  assert.match(accueil, /\{page > 0 && <Bouton titre="Précédent"/);
  assert.match(accueil, /titre=\{derniere \? libelleFinVisite\(rejouee\) : 'Suivant'\}/);
  assert.match(accueil, /function espacePro\(\) \{ fermer\(\); demanderCompteVisiteur\(\); \}/);
  assert.match(accueil, /\{derniere && <View style=\{st\.lienPro\}><Bouton titre=\{LIEN_ESPACE_PRO\}/, 'lien pro dans le contenu, pas dans la barre du bas');
  assert.match(accueil, /secondaires: \{[^}]*height: 52 \}/, 'barre du bas de hauteur fixe : bouton principal immobile');
  assert.match(accueil, /AccessibilityInfo\.setAccessibilityFocus/, 'focus du lecteur d’écran sur le titre à chaque écran');
  assert.match(accueil, /onRequestClose=\{\(\) => \(page > 0 \? precedent\(\) : fermer\(\)\)\}/, 'Retour Android : écran précédent, ou fermeture');
  assert.doesNotMatch(accueil, /Qui êtes-vous/);
});

test('intro : même logo, même place que l’écran de lancement ; vapeur une fois ; mouvement réduit = logo fixe et même fondu ; décorative', () => {
  const intro = lire('design/IntroLogo.tsx'); const illus = lire('accueil/Illustrations.tsx');
  assert.match(intro, /useMouvementReduit/); assert.match(intro, /setTimeout\(terminer, 2000\)/, 'garde-fou : jamais plus de 2 s de masque');
  assert.match(intro, /<LogoAnime taille=\{TAILLE_LOGO\} reduit=\{reduit\} mode="vapeur" \/>/);
  assert.match(intro, /export const CADRE_DEMARRAGE = 288;/); assert.match(intro, /export const TAILLE_LOGO = 140;/);
  assert.match(intro, /pointerEvents="none"/, 'l’intro ne capte jamais les touchers');
  assert.match(intro, /Animated\.sequence\(\[Animated\.delay\(500\), t\(sortie, 0, 160, Easing\.linear\)\]\)/, 'mouvement réduit : logo fixe puis fondu');
  assert.match(illus, /useMouvementReduit/); assert.match(illus, /importantForAccessibility="no-hide-descendants"/);
  assert.match(illus, /poulet braisé/); assert.match(illus, /selon le restaurant/);
  assert.doesNotMatch(illus + intro, /useNativeDriver: false/);
});

test('logo et écran de lancement : pièces vectorielles, mode « vapeur » (une montée, sans boucle), symbole dès l’écran natif, bibliothèques extraites', () => {
  const logo = lire('design/LogoSpeedfood.tsx');
  assert.equal((logo.match(/^  'M\d+ \d+ C/gm) ?? []).length, 7, '4 plumes et 3 filets de vapeur');
  assert.match(logo, /PLUMES\.map/); assert.match(logo, /VAPEURS\.map/); assert.match(logo, /PAIN_HAUT/); assert.match(logo, /PAIN_BAS/); assert.match(logo, /REFLET/);
  assert.match(logo, /if \(mode === 'vapeur'\) \{/); assert.match(logo, /Animated\.stagger\(90, vapeurs\.map/);
  assert.doesNotMatch(logo, /useNativeDriver: false/);
  const config = readFileSync(new URL('../app.json', import.meta.url), 'utf8');
  assert.match(config, /"image": "\.\/assets\/images\/demarrage-logo\.png",\s*"imageWidth": 288/, 'le symbole dès l’écran de lancement Android');
  assert.match(config, /"\.\/plugins\/extraction-bibliotheques-natives"/, 'bibliothèques natives extraites (crash libreactnative.so sur x86_64)');
  const generateur = readFileSync(new URL('../scripts/generer-demarrage-logo.mjs', import.meta.url), 'utf8');
  assert.match(generateur, /CADRE = 288, HALO_EXT = 192, HALO_INT = 150, LOGO = 140/, 'mêmes mesures que l’intro');
  assert.match(lire('app/_layout.tsx'), /SplashScreen\.preventAutoHideAsync\(\)/); assert.match(lire('design/IntroLogo.tsx'), /SplashScreen\.hideAsync\(\)/);
  const plugin = readFileSync(new URL('../plugins/extraction-bibliotheques-natives.js', import.meta.url), 'utf8');
  assert.match(plugin, /key: 'expo\.useLegacyPackaging', value: 'true'/); assert.match(plugin, /useLegacyPackaging true/);
});
