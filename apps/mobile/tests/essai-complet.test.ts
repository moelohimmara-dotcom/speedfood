import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { photosCuisines } from '../src/catalogue/accueil.ts';

/** Corrections de l'essai complet sur émulateur du 29/11/2026 (après la refonte du parcours client). */
const lire = (p: string) => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');

test('connexion refusée : l’e-mail reste, l’erreur est sous le bouton, pas de boutons de panne de session', () => {
  const compte = lire('connexion/CompteReel.tsx');
  assert.doesNotMatch(compte, /gestion\.connecter\(email,motDePasse\);setEmail\(''\)/, 'l’e-mail n’est plus effacé avant la réponse');
  assert.match(compte, /catch\(e\)\{setRefusIdentifiants\(true\);throw e;\}setEmail\(''\)/, 'effacé seulement après une connexion réussie');
  assert.match(compte, /\{erreur&&<Text accessibilityRole="alert" style=\{s\.erreurFormulaire\}>\{erreur\}<\/Text>\}/);
  assert.match(compte, /erreur&&!refusIdentifiants&&<Action titre="Relire la session protégée"/);
  assert.match(compte, /erreur&&!refusIdentifiants&&<Action titre="Effacer la session de cet appareil"/);
  assert.match(compte, /useEffect\(\(\)=>\{setErreur\(null\);setMessage\(''\);\},\[vue\]\);/, 'l’erreur ne suit pas d’un onglet à l’autre');
});

test('recherche : pas de « Aucun restaurant ne correspond » pendant la préparation de la recherche de plats', () => {
  assert.match(lire('catalogue/CatalogueReel.tsx'), /!\(recherche\.trim\(\)\.length >= 2 && rechercheArticles\.etat === 'chargement'\) && <Text/);
});

test('cuisines : une photo par rond (couverture du premier restaurant de la cuisine), sinon l’initiale', () => {
  const photos = photosCuisines([
    { categorie: 'Grillades', couvertureUrl: null }, { categorie: 'Grillades', couvertureUrl: 'https://x/g.jpg' },
    { categorie: 'Grillades', couvertureUrl: 'https://x/g2.jpg' }, { categorie: null, couvertureUrl: 'https://x/n.jpg' }, { categorie: 'Africain' },
  ]);
  assert.deepEqual([...photos.entries()], [['Grillades', 'https://x/g.jpg']]);
  assert.match(lire('catalogue/CatalogueReel.tsx'), /photosDesCuisines\.get\(cuisine\) \? <Image/);
});

test('fiche : le statut va dans la tuile d’état, « Nouveau » une seule fois, plats sans photo sans grosse initiale', () => {
  const fiche = lire('catalogue/FicheRestaurant.tsx');
  assert.match(fiche, /\{meta !== '' && <Text style=\{s\.meta\}>\{meta\}<\/Text>\}/);
  assert.match(fiche, /filter\(b => note \|\| b !== 'Nouveau'\)/);
  assert.match(fiche, /\{p\.photoUrl \? <VignettePlat url=\{p\.photoUrl\}/);
});

test('accueil : « X ajouté à votre panier » s’efface seul ; « Panier enregistré » n’est plus affiché à chaque ajout', () => {
  const cat = lire('catalogue/CatalogueReel.tsx');
  assert.match(cat, /setTimeout\(\(\) => setMessagePanier\(''\), 5000\)/);
  assert.match(cat, /panier\.statut !== 'Panier enregistré sur cet appareil' &&/);
});

test('visite guidée : rejoue la visite de bienvenue en quatre écrans', () => {
  assert.match(lire('accueil/AccueilPremierLancement.tsx'), /export function rejouerAccueil\(\): boolean/);
  const cat = lire('catalogue/CatalogueReel.tsx');
  assert.match(cat, /function ouvrirVisite\(\) \{ if \(!rejouerAccueil\(\)\) setVisiteOuverte\(true\); \}/);
  assert.match(cat, /accessibilityLabel="Visite guidée" onPress=\{ouvrirVisite\}/);
});

test('points restants : aide sous le bouton d’envoi, sans 4e « Rien à payer maintenant »', async () => {
  const { aideEnvoi, etapesParcours } = await import('../src/catalogue/parcours-client.ts');
  const base = { connectee: true, bloque: false, consentement: true, peutEnvoyer: true };
  assert.match(aideEnvoi({ ...base, connectee: false }), /Ouvrir mon compte/);
  assert.match(aideEnvoi({ ...base, bloque: true }), /ne prend pas de commandes/);
  assert.match(aideEnvoi({ ...base, consentement: false }), /Cochez la case/);
  assert.match(aideEnvoi({ ...base, peutEnvoyer: false }), /Complétez/);
  assert.equal(aideEnvoi(base), 'Le restaurant confirme d’abord, vous réglez ensuite.');
  assert.doesNotMatch(etapesParcours([])[0].texte, /Rien à payer/);
  assert.doesNotMatch(lire('catalogue/CommandeReelle.tsx'), /Rien à payer maintenant : le restaurant confirme d’abord\./);
});

test('points restants : le quartier de l’accueil préremplit la livraison seulement sans ambiguïté', async () => {
  const { quartierDepuisZone } = await import('../src/catalogue/accueil.ts');
  const liste = [{ id: '1', libelle: 'Kipé, Ratoma' }, { id: '2', libelle: 'Bellevue, Dixinn' }, { id: '3', libelle: 'Bellevue, Kaloum' }];
  assert.equal(quartierDepuisZone(liste, 'kipe')?.id, '1');
  assert.equal(quartierDepuisZone(liste, 'Bellevue'), null, 'deux quartiers du même nom : on laisse choisir');
  assert.equal(quartierDepuisZone(liste, null), null);
  assert.equal(quartierDepuisZone(liste, 'Boké Centre'), null);
  assert.match(lire('catalogue/CatalogueReel.tsx'), /<CommandeReelle zoneAccueil=\{zone\?\.nom \?\? null\}/);
  assert.match(lire('catalogue/CommandeReelle.tsx'), /m\.quartierId \|\| m\.position \|\| verrouille\) return;/);
});

test('points restants : logos Google/Facebook, catalogue lu en entier, recherche au nouveau style', () => {
  const compte = lire('connexion/CompteReel.tsx');
  assert.equal((compte.match(/logo=\{<LogoGoogle\/>\}/g) ?? []).length, 3);
  assert.equal((compte.match(/logo=\{<LogoFacebook\/>\}/g) ?? []).length, 2);
  const cat = lire('catalogue/CatalogueReel.tsx');
  assert.match(cat, /const PLAFOND_LECTURE_AUTO = 200;/);
  assert.match(cat, /if \(suite && numero === generation\.current\) void charger\(null, suite\);/);
  const rech = lire('catalogue/ResultatsRecherche.tsx');
  assert.match(rech, /\{a\.photoUrl \? <VignettePlat url=\{a\.photoUrl\}/);
  assert.match(rech, /<Text style=\{s\.voir\}>Voir le menu<\/Text>/);
});

test('vérification à l’écran : pas deux cuisines avec la même photo quand une autre existe ; liste des quartiers repliée après le choix', () => {
  const photos = photosCuisines([
    { categorie: 'Africain', couvertureUrl: 'https://x/poulet.jpg' }, { categorie: 'Grillades', couvertureUrl: 'https://x/poulet.jpg' },
    { categorie: 'Grillades', couvertureUrl: 'https://x/brochettes.jpg' }, { categorie: 'Fast-food', couvertureUrl: 'https://x/poulet.jpg' },
  ]);
  assert.equal(photos.get('Africain'), 'https://x/poulet.jpg');
  assert.equal(photos.get('Grillades'), 'https://x/brochettes.jpg');
  assert.equal(photos.get('Fast-food'), 'https://x/poulet.jpg', 'aucune autre photo : on réutilise plutôt que de revenir à l’initiale');
  assert.match(lire('catalogue/CommandeReelle.tsx'), /\(\(!m\.position && !m\.quartierId\) \|\| recherche\.trim\(\) !== ''\) && propositions\.map/);
});

test('Mon compte : chaque nouvelle entrée en visiteur remet le sélecteur en haut, sans espace choisi d’avance ; texte de session adapté au visiteur', () => {
  const compte = lire('connexion/CompteReel.tsx');
  assert.match(compte, /useEffect\(\(\)=>\{if\(!ouvert\|\|vue!=='compte'\|\|gestion\.connectee\|\|orientation\)return;setEspaceVisiteur\(null\);setFormulaireVisiteur\(false\);/);
  assert.ok(compte.indexOf("setEspaceVisiteur(null);setFormulaireVisiteur(false);setDevenirLivreur(false);setAcces('connexion');setErreur(null);},[ouvert,vue]);") < compte.indexOf('if(!gestion.connectee){setErreur(null);setEspaceVisiteur(orientation.profil)'), 'une orientation reçue l’emporte sur la remise à zéro');
  assert.match(compte, /Une fois connecté, vous le restez sur ce téléphone/);
  assert.match(lire('connexion/SelecteurEspace.tsx'), /useState\(espace === null\)/, 'sans espace choisi, la liste des trois espaces est ouverte d’emblée');
});

test('connexion restaurateur ou livreur : jamais de Google ni de Facebook (comptes clients seulement)', () => {
  const compte = lire('connexion/CompteReel.tsx');
  assert.match(compte, /const socialClient=espaceVisiteur!=='restaurateur'&&espaceVisiteur!=='livreur';/);
  assert.equal((compte.match(/\{socialClient&&sociaux\.has\('google'\)&&<Action titre="Continuer avec Google"/g) ?? []).length, 2);
  assert.equal((compte.match(/\{sociaux\.has\('google'\)&&<Action titre="Continuer avec Google"/g) ?? []).length, 0);
});
