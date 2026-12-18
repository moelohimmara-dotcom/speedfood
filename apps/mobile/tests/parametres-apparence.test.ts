import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACCENTS, MODES, PREFERENCE_PAR_DEFAUT, contraste, couplesAControler, ecrirePreference, lirePreference, palette, paletteDe, resoudre } from '../src/design/apparence.ts';
import { espaceActif, espacesDisponibles, libellePortee, rubriques, type EspaceParametres } from '../src/connexion/parametres-espaces.ts';

const lire = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('apparence : les 8 palettes (clair/sombre × 4 accents) atteignent les contrastes AA sur chaque couple réellement utilisé', () => {
  for (const base of ['clair', 'sombre'] as const) for (const a of ACCENTS) {
    const p = palette(base, a);
    for (const c of couplesAControler(p)) assert.ok(contraste(c.texte, c.fond) >= c.minimum, `${p.id} ${c.nom} : ${contraste(c.texte, c.fond).toFixed(2)} < ${c.minimum}`);
  }
});

test('apparence : quatre modes, Système suit Android, Personnalisé garde base et accent ; Clair est la charte Deep Flame', () => {
  assert.deepEqual([...MODES], ['clair', 'sombre', 'systeme', 'personnalise']);
  assert.deepEqual(resoudre({ mode: 'systeme', base: 'clair', accent: 'lagune' }, true), { base: 'sombre', accent: 'rouge' });
  assert.deepEqual(resoudre({ mode: 'systeme', base: 'clair', accent: 'rouge' }, null), { base: 'clair', accent: 'rouge' }, 'inconnu = clair');
  assert.deepEqual(resoudre({ mode: 'personnalise', base: 'sombre', accent: 'feuille' }, false), { base: 'sombre', accent: 'feuille' });
  const clair = paletteDe(PREFERENCE_PAR_DEFAUT, null);
  assert.equal(clair.action, '#9B1315'); assert.equal(clair.fond, '#F7F1DF'); assert.equal(clair.surAction, '#FFF8E7');
  assert.ok(!clair.sombre && palette('sombre', 'rouge').sombre);
});

test('apparence : persistance tolérante (valeur illisible = défaut, jamais d’écran cassé)', () => {
  const p = { mode: 'personnalise' as const, base: 'sombre' as const, accent: 'mangue' as const };
  assert.deepEqual(lirePreference(ecrirePreference(p)), p);
  assert.deepEqual(lirePreference(null), PREFERENCE_PAR_DEFAUT);
  assert.deepEqual(lirePreference('{pas du json'), PREFERENCE_PAR_DEFAUT);
  assert.deepEqual(lirePreference('{"mode":"violet","base":"x","accent":"y"}'), PREFERENCE_PAR_DEFAUT);
});

test('thème à chaud : magasin abonné, même racine, aperçu sans effet global, Android en mode automatique', () => {
  const theme = lire('src/design/theme.tsx');
  assert.match(theme, /useSyncExternalStore\(magasinTheme\.abonner/);
  assert.match(theme, /SecureStore\.getItem\(CLE_APPARENCE\)/, 'lecture synchrone : pas d’éclair clair au lancement');
  assert.match(theme, /Appearance\.addChangeListener/);
  assert.doesNotMatch(theme, /setColorScheme\(/, 'imposer un schéma à Android bloque ensuite le mode Système (essai émulateur 3.1.28)');
  // Essai émulateur 3.1.28 : évènement perdu (bascule faite en arrière-plan). Le mode Système relit l'état natif au retour au premier plan et régulièrement.
  assert.match(theme, /AppState\.addEventListener\('change', etat => \{ if \(etat === 'active'\) \{ relireSysteme\(\);/);
  assert.match(theme, /TurboModuleRegistry\.get<[^>]*>\('Appearance'\)/);
  assert.match(theme, /function relireSysteme\(\) \{\r?\n  if \(preference\.mode !== 'systeme'\) return;/);
  assert.match(theme, /export function ApercuPalette/);
  assert.equal(JSON.parse(lire('app.json')).expo.userInterfaceStyle, 'automatic');
  const racine = lire('src/app/_layout.tsx');
  assert.match(racine, /<RacineTheme><SafeAreaProvider>/);
  assert.match(racine, /<StatusBar style=\{c\.sombre \? 'light' : 'dark'\} \/>/);
  // Lot pilote : composants partagés, navigation, Mon compte, formulaire client (adresses) et restaurateur (service et menu).
  for (const f of ['src/design/Composants.tsx', 'src/catalogue/CatalogueReel.tsx', 'src/connexion/CompteReel.tsx', 'src/connexion/EspaceClientReel.tsx', 'src/connexion/ServiceMenuReel.tsx', 'src/connexion/ParametresReel.tsx', 'src/connexion/PreferencesReel.tsx', 'src/connexion/SelecteurEspace.tsx', 'src/connexion/ReglagesTelephone.tsx', 'src/catalogue/BarreOnglets.tsx', 'src/livraison/BandeauMiseAJour.tsx', 'src/catalogue/CarteRestaurantAccueil.tsx', 'src/catalogue/ChoixZone.tsx', 'src/connexion/RestaurateurReel.tsx', 'src/accueil/AccueilPremierLancement.tsx']) {
    const src = lire(f);
    assert.doesNotMatch(src, /StyleSheet\.create\(\{/, f + ' : feuille non thémable');
    assert.doesNotMatch(src, /import \{[^}]*couleurs as c/, f + ' : couleurs figées importées');
  }
  // Sur l'action principale, le texte prend `surAction` (blanc en clair, encre sombre sur accent clair en sombre).
  assert.match(lire('src/design/Composants.tsx'), /case 'plein': return \{ fond: c\.action, texte: c\.surAction/);
});

test('paramètres : visiteur = application seulement ; espaces selon les rôles du serveur, équipe seulement si habilitée', () => {
  assert.deepEqual(espacesDisponibles({ connectee: false, restaurant: 'Chez Fanta', livreur: true, equipe: 'admin' }), []);
  assert.deepEqual(espacesDisponibles({ connectee: true, restaurant: null, livreur: false, equipe: null }).map(e => e.id), ['client']);
  const multi = espacesDisponibles({ connectee: true, restaurant: 'Chez Fanta', livreur: true, equipe: 'support' });
  assert.deepEqual(multi.map(e => e.id), ['client', 'restaurant', 'equipe']);
  assert.equal(multi[1].perimetre, 'Restaurant Chez Fanta');
  assert.equal(multi[2].perimetre, 'Fonction : Support', 'jamais le nom de l’équipe en double ni l’identifiant brut');
  assert.equal(espaceActif('livreur', multi), 'client', 'l’espace livreur n’est plus proposé');
  assert.equal(espaceActif('equipe', espacesDisponibles({ connectee: true, restaurant: null, livreur: false, equipe: null })), 'client', 'un espace retiré par le serveur n’est jamais repris');
});

test('paramètres : chaque espace a Général puis Avancé, chaque ligne dit sa portée réelle', () => {
  const r = { connectee: true, restaurant: 'Chez Fanta', livreur: true, equipe: 'support' };
  for (const e of ['client', 'restaurant', 'livreur', 'equipe'] as EspaceParametres[]) {
    const { general, avance } = rubriques(e);
    assert.ok(general.length > 0 && avance.length > 0, e);
    for (const l of [...general, ...avance]) assert.ok(libellePortee(l.portee, r).length > 0);
  }
  assert.equal(libellePortee('restaurant', r), 'Pour le restaurant Chez Fanta');
  assert.equal(libellePortee('appareil', r), 'Sur cet appareil');
  // Les interrupteurs sont des réglages DU TÉLÉPHONE (stockage local), jamais présentés comme enregistrés pour le restaurant.
  for (const e of ['restaurant', 'livreur'] as EspaceParametres[]) for (const l of [...rubriques(e).general, ...rubriques(e).avance]) if (l.interrupteur) assert.equal(l.portee, 'appareil');
  const ecran = lire('src/connexion/ParametresReel.tsx');
  assert.match(ecran, /titre="Paramètres"/);
  assert.match(ecran, /\{pilote && <LigneNavigation premiere titre="Apparence"/, 'sélecteur réservé au pilote tant que tous les écrans ne sont pas migrés');
  assert.match(ecran, /<Bouton titre="Appliquer"/); assert.match(ecran, /<Bouton titre="Annuler"/); assert.match(ecran, /<Bouton titre="Réinitialiser le thème"/);
});

test('confort : « Réduire les animations » s’ajoute au réglage d’Android, sans jamais le contredire', () => {
  const m = lire('src/design/mouvement.ts');
  assert.match(m, /return android \|\| appli;/);
  assert.match(lire('src/connexion/ParametresReel.tsx'), /valeur=\{appli \|\| android\} disabled=\{android\}/);
});

test('essai émulateur 3.1.28 : retour à la connexion libellé, retour d’enregistrement sous le bouton, pas de perte silencieuse', () => {
  const acces = lire('src/connexion/AccesReel.tsx');
  assert.match(acces, /<Bouton titre="J’ai confirmé, me connecter" icone="retour" onPress=\{\(\) => retour\(envoyee\)\} \/>/);
  const p = lire('src/connexion/PreferencesReel.tsx');
  assert.match(p, /onRequestClose=\{demanderFermeture\}/, 'retour Android : demande avant de perdre des changements');
  assert.match(p, /if \(!modifie \|\| attente\) \{ fermer\(\); return; \}/);
  assert.match(p, /'Quitter sans enregistrer \?'/);
  assert.match(p, /const enregistrer = \(\) => \{ setRetourEnBas\(true\);/);
  assert.ok(p.indexOf('{retourEnBas && retourEcriture}') > p.indexOf('<Bouton titre="Enregistrer"'), 'le retour d’une écriture est affiché sous le bouton');
});

test('essai émulateur 3.1.28 (multi-rôle) : fonction d’équipe en français, « Mes espaces » au-dessus du choix, espace choisi absent du compte annoncé', async () => {
  const { libelleRoleEquipe } = await import('../src/connexion/parametres-espaces.ts');
  assert.equal(libelleRoleEquipe('super_admin'), 'Administration générale');
  assert.equal(libelleRoleEquipe('operations'), 'Opérations');
  assert.equal(libelleRoleEquipe('nouveau_role'), 'Nouveau role', 'inconnu : lisible, jamais l’identifiant brut');
  assert.equal(libelleRoleEquipe(''), 'Membre');
  const ecran = lire('src/connexion/ParametresReel.tsx');
  assert.ok(ecran.indexOf('<Rubrique>Mes espaces</Rubrique>') < ecran.indexOf('<ChoixUnique libelle="Espace actif"'));
  assert.ok(ecran.indexOf('<ChoixUnique libelle="Espace actif"') < ecran.indexOf("<Rubrique>{`Paramètres ${actif"), 'le titre de l’espace vient après le choix');
  const { messageEspaceSansRole } = await import('../src/connexion/espace-visiteur.ts');
  assert.match(messageEspaceSansRole('restaurateur', { restaurateur: false, livreur: false }) ?? '', /^Ce compte n’a pas encore de restaurant/);
  assert.match(messageEspaceSansRole('livreur', { restaurateur: true, livreur: false }) ?? '', /^Ce compte n’est pas encore inscrit comme livreur/);
  assert.equal(messageEspaceSansRole('restaurateur', { restaurateur: true, livreur: false }), null);
  assert.equal(messageEspaceSansRole('client', { restaurateur: false, livreur: false }), null);
  assert.equal(messageEspaceSansRole(null, { restaurateur: false, livreur: false }), null, 'session rouverte à froid : rien à dire');
  const compte = lire('src/connexion/CompteReel.tsx');
  assert.match(compte, /agir=\{\(\)=>\{espaceChoisiConnexion\.current=espaceVisiteur;const demande=gestion\.connecter/);
  assert.match(compte, /const sansRole=messageEspaceSansRole\(espaceChoisiConnexion\.current,\{restaurateur:estResto,livreur:r\.livreur\}\);espaceChoisiConnexion\.current=null;/);
});

test('essai TalkBack 3.1.28 : aperçu décrit une fois, interrupteur = toute la ligne, puces en cases à cocher', () => {
  const ecran = lire('src/connexion/ParametresReel.tsx');
  assert.match(ecran, /<View accessible accessibilityLabel="Aperçu de l’apparence choisie/);
  assert.match(ecran, /<View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none"/, 'bouton d’exemple ni lu ni touchable');
  assert.doesNotMatch(ecran.slice(ecran.indexOf('function Apercu()')), /accessibilityRole="alert"/, 'l’erreur d’exemple ne s’annonce pas comme une alerte');
  const comp = lire('src/design/Composants.tsx');
  const ligne = comp.slice(comp.indexOf('export function LigneInterrupteur'), comp.indexOf('export function ChoixUnique'));
  assert.match(ligne, /<Pressable accessibilityRole="switch" accessibilityLabel=\{titre\}[^>]*accessibilityState=\{\{ checked: valeur, disabled \}\}/);
  assert.match(ligne, /onPress=\{\(\) => changer\(!valeur\)\}/);
  assert.match(ligne, /<Switch importantForAccessibility="no-hide-descendants"/, 'l’interrupteur n’est pas un second élément pour TalkBack');
  const pref = lire('src/connexion/PreferencesReel.tsx');
  assert.match(pref, /accessibilityRole=\{genre === 'case' \? 'checkbox' : genre === 'radio' \? 'radio' : 'button'\}/);
  assert.match(pref, /genre="radio" onPress=\{\(\) => setForm\(\{ \.\.\.form, piment:/);
  assert.match(pref, /choisi genre="retirer"/);
  assert.ok(pref.includes("'Retirer « ' + libelle.replace(/\\s+×$/, '')"), 'mot évité annoncé « Retirer … » sans le ×');
});
