import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chercherOffres, heureConfirmation, libelleCommandes, libelleDistance, messageFiltreVide, preparerCatalogueOffres, type ArticleOffre, type RestaurantOffre } from '../../../packages/shared/src/menu/offres-recherche.ts';

/** Recherche globale par article (29/11/2026) : régressions demandées (article éloigné trouvé, exact avant partiel, filtres, états vides). */
const KIPE = { quartierId: 'q-kipe', communeId: 'c-ratoma', nom: 'Kipé', fraisVers: (r: { id: string }) => (r.id === 'proche' ? 10000 : 5000) };
const restos: RestaurantOffre[] = [
  { id: 'proche', nom: 'Chez Voisin', lieu: 'Kipé', quartierId: 'q-kipe', communeId: 'c-ratoma', ouvert: true, accepteCommandes: true, latitude: 9.60, longitude: -13.65, zones: [{ communeId: 'c-ratoma', quartierId: null }] },
  { id: 'loin', nom: 'Braise de Kindia', lieu: 'Kindia', quartierId: 'q-kindia', communeId: 'c-kindia', ouvert: false, accepteCommandes: false, horaires: 'Tous les jours, 11h-22h', latitude: 10.05, longitude: -12.86, zones: [{ communeId: 'c-kindia', quartierId: null }] },
  { id: 'sanszone', nom: 'Grill Sans Zone', lieu: 'Kaloum', ouvert: true, accepteCommandes: true },
];
const articles: ArticleOffre[] = [
  { id: 'a1', restaurantId: 'proche', nom: 'Sandwich au poulet', prixGnf: 20000, disponibilite: 'disponible', confirmeLe: '2026-11-29T09:15:00Z' },
  { id: 'a2', restaurantId: 'loin', nom: 'Poulet braisé entier', prixGnf: 80000, disponibilite: 'disponible', confirmeLe: '2026-11-29T08:00:00Z' },
  { id: 'a3', restaurantId: 'sanszone', nom: 'Poulet braise', prixGnf: 45000, disponibilite: 'a_confirmer' },
  { id: 'a4', restaurantId: 'proche', nom: 'Jus de bissap', prixGnf: 8000, disponibilite: 'disponible' },
];
const cat = preparerCatalogueOffres(articles, restos);
const MAINTENANT = new Date('2026-11-29T10:30:00Z'); // dimanche 10 h 30 à Conakry

test('recherche globale : un article éloigné, fermé, est trouvé ; l’exact éloigné passe devant le partiel voisin', () => {
  const r = chercherOffres('poulet braisé', cat, { repere: KIPE, maintenant: MAINTENANT });
  assert.equal(r.etat, 'ok');
  const ids = r.offres.map(o => o.article.id);
  assert.ok(ids.indexOf('a2') < ids.indexOf('a1'), 'Poulet braisé entier (Kindia) avant Sandwich au poulet (Kipé)');
  assert.ok(ids.includes('a3'));
  assert.equal(r.offres.find(o => o.article.id === 'a1')!.niveau, 'similaire');
});

test('recherche : accents manquants et faute simple ; requête trop courte ; article introuvable', () => {
  assert.ok(chercherOffres('poulet braise', cat).offres.some(o => o.article.id === 'a2'));
  assert.ok(chercherOffres('poullet', cat).offres.some(o => o.article.id === 'a2'));
  assert.equal(chercherOffres('p', cat).etat, 'requete_vide');
  assert.equal(chercherOffres('zzqxw', cat).etat, 'introuvable');
});

test('quatre informations distinctes : plat confirmé, commandes, livraison au repère (jamais inventée)', () => {
  const r = chercherOffres('poulet braisé', cat, { repere: KIPE, maintenant: MAINTENANT });
  const loin = r.offres.find(o => o.article.id === 'a2')!;
  assert.equal(loin.libelles.plat, 'Plat confirmé à 08:00');
  assert.equal(loin.libelles.commandes, 'Fermé · ouvre à 11h');
  assert.equal(loin.libelles.reception, 'À retirer sur place', 'zone déclarée, mais pas Ratoma');
  const sans = r.offres.find(o => o.article.id === 'a3')!;
  assert.equal(sans.libelles.plat, 'Plat à confirmer');
  assert.equal(sans.libelles.commandes, 'Commandes ouvertes');
  assert.equal(sans.libelles.reception, 'Livraison à confirmer · retrait possible', 'aucune zone déclarée : on n’affirme rien');
  const voisin = r.offres.find(o => o.article.id === 'a1')!;
  assert.equal(voisin.libelles.reception.replace(/\s/g, ' '), 'Livre à Kipé · environ 10 000 GNF');
});

test('filtre « Livre dans mon quartier » : zéro offre → filtre bloquant identifié, puis toutes les offres sans ce filtre', () => {
  const r = chercherOffres('entier', cat, { repere: KIPE, filtres: { livreDansMonQuartier: true }, maintenant: MAINTENANT });
  assert.equal(r.etat, 'filtre_vide');
  assert.deepEqual(r.filtresBloquants, ['livreDansMonQuartier']);
  assert.ok(r.totalSansFiltres > 0);
  assert.equal(messageFiltreVide('livreDansMonQuartier', KIPE), 'Aucune livraison confirmée à Kipé pour cet article');
  const toutes = chercherOffres('entier', cat, { repere: KIPE, filtres: {}, maintenant: MAINTENANT });
  assert.equal(toutes.etat, 'ok');
  assert.equal(toutes.offres[0].article.id, 'a2');
});

test('le repère ne filtre jamais implicitement ; filtres ouvert, à emporter et budget', () => {
  assert.ok(chercherOffres('poulet', cat, { repere: KIPE }).offres.some(o => o.restaurant.id === 'loin'));
  assert.ok(!chercherOffres('poulet', cat, { filtres: { ouvertMaintenant: true } }).offres.some(o => o.restaurant.id === 'loin'));
  assert.ok(chercherOffres('poulet', cat, { filtres: { budgetMax: 30000 } }).offres.every(o => o.article.prixGnf <= 30000));
});

test('tris : prix croissant, distance avec origine (sans origine, ordre de pertinence)', () => {
  const prix = chercherOffres('poulet braisé', cat, { tri: 'prix' }).offres.filter(o => o.niveau !== 'similaire').map(o => o.article.prixGnf);
  assert.deepEqual(prix, [...prix].sort((a, b) => a - b));
  const dist = chercherOffres('poulet braisé', cat, { tri: 'distance', origine: { latitude: 9.6, longitude: -13.65 } }).offres.filter(o => o.niveau !== 'similaire');
  const connues = dist.filter(o => o.distanceKm !== null).map(o => o.distanceKm as number);
  assert.deepEqual(connues, [...connues].sort((a, b) => a - b));
  assert.equal(dist[dist.length - 1].distanceKm, null, 'distance inconnue en dernier');
});

test('libellés : heure de confirmation à Conakry, distance avec son origine réelle', () => {
  assert.equal(heureConfirmation('2026-11-28T18:05:00Z', MAINTENANT), 'hier à 18:05');
  assert.equal(libelleDistance(2.43, { type: 'position' }), 'À environ 2,4 km de vous');
  assert.equal(libelleDistance(2.43, { type: 'quartier', nom: 'Kipé' }), 'À environ 2,4 km du centre de Kipé');
  assert.equal(libelleDistance(2.43, null), null);
  assert.equal(libelleCommandes({ id: 'x', nom: 'x', lieu: '', ouvert: true, accepteCommandes: false }, MAINTENANT), 'Commandes en pause');
});

test('Dans mon budget : livraison comprise pour tous les budgets, reste affiché, jamais « dans le budget » sans livraison connue', async () => {
  const { offresBudget, phraseBudget } = await import('../../../packages/shared/src/menu/offres-recherche.ts');
  const { verifierBudget, BUDGETS_PROPOSES_GNF, BUDGET_PLANCHER_GNF } = await import('../../../packages/shared/src/commande/regles-commande.ts');
  const dit = (o: Parameters<typeof phraseBudget>[0], b: number, r: typeof KIPE | null) => phraseBudget(o, b, r).replace(/\s/g, ' ');
  assert.ok(BUDGETS_PROPOSES_GNF.every(b => b >= BUDGET_PLANCHER_GNF));
  assert.equal(verifierBudget(10000).ok, false);
  assert.deepEqual(offresBudget(cat, 10000, { repere: KIPE, maintenant: MAINTENANT }), [], 'sous le plancher : aucune offre');
  const r = offresBudget(cat, 50000, { repere: KIPE, maintenant: MAINTENANT });
  assert.equal(r[0].article.id, 'a1', 'livré dans le budget en premier');
  assert.equal(dit(r[0], 50000, KIPE), '30 000 GNF livraison à Kipé comprise, il vous reste 20 000 GNF');
  const juste = offresBudget(cat, 25000, { repere: KIPE, maintenant: MAINTENANT }).find(o => o.article.id === 'a1')!; // 20 000 + 10 000 > 25 000
  assert.equal(juste.dansLeBudget, 'retrait');
  assert.equal(juste.libelles.reception, 'À retirer sur place pour rester dans le budget');
  assert.equal(dit(juste, 25000, KIPE), 'livré 30 000 GNF, il vous manque 5 000 GNF. Ou à emporter 20 000 GNF, il vous reste 5 000 GNF');
  const sansQuartier = offresBudget(cat, 50000, { maintenant: MAINTENANT });
  assert.ok(sansQuartier.every(o => o.dansLeBudget === 'plat_seul'));
  assert.match(dit(sansQuartier[0], 50000, null), /sans la livraison \(choisissez votre quartier\)$/);
});

test('budget à plusieurs : les portions multiplient le prix, la livraison compte une fois ; rien de livré : moins cher livré et à emporter', async () => {
  const { offresBudget, phraseBudget, resumeBudget, chercherOffres } = await import('../../../packages/shared/src/menu/offres-recherche.ts');
  const deux = offresBudget(cat, 50000, { repere: KIPE, maintenant: MAINTENANT, personnes: 2 });
  const a1 = deux.find(o => o.article.id === 'a1')!;
  assert.equal(a1.totalAvecLivraison, 50000);
  assert.equal(phraseBudget(a1, 50000, KIPE).replace(/\s/g, ' '), 'Pour 2 : 50 000 GNF livraison à Kipé comprise, il vous reste 0 GNF');
  assert.ok(deux.every(o => o.article.prixGnf * 2 <= 50000));
  const offres = chercherOffres('sandwich au poulet', cat, { repere: KIPE, origine: { latitude: 9.6, longitude: -13.65 }, maintenant: MAINTENANT }).offres;
  assert.equal(resumeBudget(offres, 25000, 1, KIPE)!.replace(/\s/g, ' '), 'Aucune livraison confirmée à Kipé dans 25 000 GNF. Le moins cher livré : 30 000 GNF. À emporter près de vous dès 20 000 GNF.');
  assert.equal(resumeBudget(offres, 50000, 1, KIPE), null);
  assert.equal(resumeBudget(offres, 25000, 1, null), null);
});

test('filtre qui écarte toutes les correspondances exactes (il ne reste que des suggestions) : état « filtre vide », pas « pas d’offre exacte »', () => {
  const r = chercherOffres('poulet braisé entier', cat, { repere: KIPE, filtres: { livreDansMonQuartier: true }, maintenant: MAINTENANT });
  assert.equal(r.etat, 'filtre_vide');
  assert.deepEqual(r.filtresBloquants, ['livreDansMonQuartier']);
  assert.ok(r.offres.every(o => o.niveau === 'similaire'), 'les suggestions restent affichables sous le message');
});

test('budget « repas » : boissons, desserts et accompagnements passent après les plats', async () => {
  const { estRepas } = await import('../../../packages/shared/src/menu/offres-recherche.ts');
  for (const n of ['Milkshake chocolat', 'Sundae chocolat', 'Potatoes', 'Bière brune 33 cl', 'Cocktail de fruits frais', 'Jus de bissap']) assert.equal(estRepas(n), false, n);
  for (const n of ['Riz gras au poulet', 'Poulet DG', 'Burger classique', 'Attiéké poisson', 'Brochettes de boeuf']) assert.equal(estRepas(n), true, n);
});

test('à pertinence égale, sans position : l’offre livrée au quartier choisi passe devant celle qui n’y livre pas', () => {
  const r2 = preparerCatalogueOffres(
    [{ id: 'k', restaurantId: 'loin', nom: 'Attiéké', prixGnf: 11000, disponibilite: 'disponible' }, { id: 'v', restaurantId: 'proche', nom: 'Attiéké', prixGnf: 12500, disponibilite: 'disponible' }],
    [{ ...restos[1], ouvert: true, accepteCommandes: true }, restos[0]],
  );
  assert.deepEqual(chercherOffres('attieke', r2, { repere: KIPE }).offres.map(o => o.article.id), ['v', 'k']);
});

test('frais de la recherche : ceux du barème seul ; hors rayon = pas de livraison ; sans barème = aucun montant', async () => {
  const { livraisonVers } = await import('../../../packages/shared/src/menu/offres-recherche.ts');
  const r = { id: 'x', nom: 'X', lieu: 'Kipé', ouvert: true, accepteCommandes: true, zones: [{ communeId: 'c-ratoma', quartierId: null }] };
  assert.deepEqual(livraisonVers(r, { ...KIPE, fraisVers: () => 'hors_rayon' }), { statut: 'ne_livre_pas', fraisGnf: null });
  assert.deepEqual(livraisonVers(r, { ...KIPE, fraisVers: undefined }), { statut: 'livre', fraisGnf: null });
});

test('avec un budget, une adresse à plus de 10 km non livrée passe après les proches', async () => {
  const { offresBudget, chercherOffres } = await import('../../../packages/shared/src/menu/offres-recherche.ts');
  const c = preparerCatalogueOffres(
    [{ id: 'l', restaurantId: 'loin', nom: 'Attiéké', prixGnf: 40000, disponibilite: 'disponible' }, { id: 'p', restaurantId: 'proche', nom: 'Attiéké', prixGnf: 20000, disponibilite: 'disponible' }],
    [{ ...restos[1], ouvert: true, accepteCommandes: true, zones: [], latitude: 10.05, longitude: -12.86 }, { ...restos[0], zones: [], latitude: 9.6, longitude: -13.65 }],
  );
  const origine = { latitude: 9.6, longitude: -13.65 };
  assert.deepEqual(offresBudget(c, 50000, { origine }).map(o => o.article.id), ['p', 'l']);
  assert.deepEqual(chercherOffres('attieke', c, { origine, filtres: { budgetMax: 50000 } }).offres.map(o => o.article.id), ['p', 'l']);
});
