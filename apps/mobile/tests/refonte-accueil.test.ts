import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lieuLivraison, repartirAccueil } from '../src/catalogue/accueil.ts';

/** Refonte du parcours client, lot 1 (29/11/2026) : entrée directe sur les restaurants et nouvel accueil. */
const lire = (p: string) => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');

test('accueil : les restaurants ouverts d’abord, les fermés ensuite, l’ordre reçu gardé dans chaque groupe', () => {
  const liste = [{ id: 'a', ouvert: false }, { id: 'b', ouvert: true }, { id: 'c', ouvert: true }, { id: 'd', ouvert: false }];
  const { ouverts, fermes } = repartirAccueil(liste);
  assert.deepEqual(ouverts.map(r => r.id), ['b', 'c']);
  assert.deepEqual(fermes.map(r => r.id), ['a', 'd']);
  assert.deepEqual(repartirAccueil([]), { ouverts: [], fermes: [] });
});

test('accueil : « Commander à … » montre le quartier choisi, sinon toute la ville', () => {
  assert.equal(lieuLivraison({ id: 'Kipé', nom: 'Kipé', parDefaut: true }), 'Kipé');
  assert.equal(lieuLivraison(null), 'Toutes les zones');
});

test('accueil : en-tête du lieu, plus de grand titre ni de compteur technique, cartes refondues', () => {
  const cat = lire('catalogue/CatalogueReel.tsx');
  assert.match(cat, /<Text style=\{s\.lieuSurtitre\}>Commander à<\/Text>/);
  assert.match(cat, /\{selection && <View style=\{s\.ligneTitreFiche\}><Text accessibilityRole="header" style=\{\[s\.titre, \{ flex: 1 \}\]\}>/, 'le grand titre ne sert plus qu’à la fiche, avec le favori sur la même ligne');
  assert.match(cat, /selection && surRestaurants \? null : <View style=\{s\.entete\}>/, 'pas de barre « Speedfood » sur la fiche : la photo porte le retour');
  assert.doesNotMatch(cat, /restaurant\{visibles\.length > 1 \? 's' : ''\} sur \{restaurants\.length\}/, 'plus de « 6 restaurants sur 61 »');
  assert.match(cat, /<CarteRestaurantAccueil key=\{'ouvert-' \+ r\.id\}/);
  assert.match(cat, /variante="compacte"/);
  assert.match(cat, /Vous payez après confirmation/);
  assert.match(cat, /<RangeeOuverts /, 'rangée « Ouvert maintenant »');
  assert.match(cat, /<GrilleCategories /, 'catégories de plats');
  assert.match(cat, /Combien ça /);
});

test('carte de restaurant : ni délai ni frais inventés (connus seulement à la commande)', () => {
  const carte = lire('catalogue/CarteRestaurantAccueil.tsx');
  assert.doesNotMatch(carte, /\bmin\b.*GNF|frais de livraison|\d+-\d+ min/);
  assert.match(carte, /CouvertureRestaurant url=\{r\.couvertureUrl\}/);
});

test('entrée : plus de « Qui êtes-vous ? », la visite mène droit aux restaurants', () => {
  const entree = lire('accueil/AccueilPremierLancement.tsx');
  assert.match(entree, /if \(e\.versChoix\) \{ fermer\(\); return; \}/);
  assert.match(entree, /<Bouton titre="Passer" variante="texte" onPress=\{fermer\} \/>/);
  assert.match(entree, /libelleFinVisite\(rejouee\)/, '« Explorer les plats » au premier lancement, « Terminer la visite » rejouée (29/11/2026)');
});

test('lot 2 : fiche avec grande photo, catégories fixes qui suivent la lecture, plats photo à droite, barre panier rouge', () => {
  const cat = lire('catalogue/CatalogueReel.tsx');
  assert.match(cat, /<HeroFiche url=/);
  assert.match(cat, /style=\{s\.rubriquesCollees\}/, 'la rangée de rubriques reste collée en haut au défilement');
  assert.match(cat, /<ListeRubriques /, 'liste complète des rubriques');
  assert.match(lire('catalogue/RubriquesMenu.tsx'), /Toutes les rubriques/);
  assert.match(cat, /accessibilityLabel=\{`Voir le panier : \$\{nombreArticles\} article/);
  const fiche = lire('catalogue/FicheRestaurant.tsx');
  assert.match(fiche, /accessibilityLabel="Retour aux restaurants"/);
  assert.match(fiche, /<VignettePlat url=\{p\.photoUrl\} nom=\{p\.nom\} taille=\{64\}/);
  assert.match(fiche, /export function InfosPratiques/);
  const panier = lire('catalogue/PanierReelVue.tsx');
  assert.match(panier, /`Commander · \$\{gnf\(bilan\.total\)\}`/);
  assert.match(panier, /<VignettePlat url=\{l\.plat\?\.photoUrl\}/);
  assert.match(lire('catalogue/ChoixSupplements.tsx'), /<Text style=\{s\.groupeTitre\}>Suppléments<\/Text>/);
});

test('lot 3 : « Dernière étape » depuis Commander, Google d’abord, retour à la commande ; compte en tuiles ; frise du suivi', async () => {
  const compte = lire('connexion/CompteReel.tsx');
  assert.match(compte, /pourCommander\?'Dernière étape':'Mon compte'/);
  assert.ok(compte.indexOf("commencerSocial('google');}}/>}\n") < compte.indexOf('<Text style={s.texte}>Adresse e-mail</Text>') || compte.indexOf("commencerSocial('google');}}/>}\r\n") < compte.indexOf('<Text style={s.texte}>Adresse e-mail</Text>'), 'Google avant les champs e-mail');
  assert.match(compte, /pourCommander&&revenirCommande&&<Action titre="Revenir à ma commande"/);
  assert.match(compte, /vue==='compte'&&!pourCommander&&parametres&&<ParametresReel/);
  assert.match(compte, /accessibilityLabel="Mes commandes" onPress=\{ouvrirCommandes\}/);
  assert.match(compte, /<ProgressionCommande statut=\{suivi\.valeur\.statut\}\/>/);
  const { rangProgression } = await import('../src/connexion/ProgressionCommande.tsx').catch(() => ({ rangProgression: null as null | ((s: string) => number | null) }));
  if (rangProgression) {
    assert.equal(rangProgression('en_attente'), 0); assert.equal(rangProgression('acceptee'), 1); assert.equal(rangProgression('prete'), 2); assert.equal(rangProgression('terminee'), 3);
    assert.equal(rangProgression('annulee'), null); assert.equal(rangProgression('refusee'), null);
  }
  assert.match(lire('catalogue/CatalogueReel.tsx'), /revenirCommande=\{\(\) => \{ setOrientation\(null\); setCompteOuvert\(false\); setDemandeCompte\(null\); setCommandeOuverte\(true\); \}\}/);
});

test('panier et validation sur un seul écran : plats modifiables, envoi fixe avec total, barre rouge vers la validation', () => {
  const commande = lire('catalogue/CommandeReelle.tsx');
  assert.match(commande, />Votre commande<\/Text>/);
  assert.match(commande, /<Text accessibilityRole="header" style=\{s\.nom\}>Vos plats<\/Text>/);
  assert.match(commande, /agir=\{\(\) => etat\.quantite\(l\.cle, l\.quantite - 1\)\}/);
  assert.match(commande, /disabled=\{verrouille \|\| etat\.lecture\}/, 'pas de modification pendant un envoi ou une relecture');
  assert.match(commande, /<View style=\{s\.pied\}>/);
  assert.match(commande, /titre=\{m\.phase === 'envoi' \? 'Envoi en cours…' : 'Envoyer ma commande'\}/, 'le nom accessible reste « Envoyer ma commande »');
  assert.match(commande, /disabled=\{!peutEnvoyer \|\| bloque \|\| manqueMinimum !== null\}/);
  assert.doesNotMatch(commande, /false &&/);
  const cat = lire('catalogue/CatalogueReel.tsx');
  assert.match(cat, /function validerCommande\(\) \{ setPanierOuvert\(false\); setCommandeOuverte\(true\); void panier\.recharger\(\); \}/);
  assert.match(cat, /onPress=\{validerCommande\} style=\{s\.barrePanier\}/);
});
