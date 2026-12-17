import test from 'node:test';
import assert from 'node:assert/strict';
import { creerAuth } from '../src/connexion/client.ts';
import { ErreurReservation, type DemandeReservation, type ReservationClient } from '../src/connexion/reservation.ts';
import { creerControleDemandeReservation, type EtatControleDemande, type SessionReservationClient } from '../src/connexion/controle-reservation-client.ts';
import {
  QUANTITE_PAR_PLAT_MAX, ajusterChoix, libellePrixGnf, nombrePortions, platsDemandes, platsReservables, totalChoixGnf, type PlatReservable,
} from '../src/connexion/choix-plats-reservation.ts';
import { ORIGINE_CATALOGUE } from '../src/catalogue/client.ts';
import { LIGNES_PRECOMMANDE_MAX } from '../../../packages/shared/src/contracts/precommande.ts';

const ACCES = 'acces-factice';
const R_ID = '11111111-1111-4111-8111-111111111111';
const RES_ID = '22222222-2222-4222-8222-222222222222';
const P1 = '33333333-3333-4333-8333-333333333331';
const P2 = '33333333-3333-4333-8333-333333333332';
const P3 = '33333333-3333-4333-8333-333333333333';
const CRENEAU = '2026-11-12T19:00:00.000Z';
const MAINTENANT = Date.parse('2026-11-10T09:30:00Z');

const carte: PlatReservable[] = [
  { id: P1, nom: 'Attiéké', prixGnf: 11000 },
  { id: P2, nom: 'Beignets de poisson (5)', prixGnf: 10500 },
  { id: P3, nom: 'Bento poulet teriyaki', prixGnf: 49500 },
];
const platPublic = (id: string, disponibilite: 'disponible' | 'epuise' | 'a_confirmer', prixGnf = 1000) => ({ id, nom: 'Plat ' + id.slice(-1), description: '', prixGnf, disponibilite, confirmeLe: null });

// ---------- le choix de plats (logique pure) ----------

test('plats proposables : seuls les plats disponibles, avec un identifiant valide, dans l’ordre du menu', () => {
  const lus = platsReservables([platPublic(P1, 'disponible'), platPublic(P2, 'epuise'), platPublic(P3, 'a_confirmer'), platPublic('pas-un-uuid', 'disponible'), platPublic(P3.replace('3333', '4444'), 'disponible', 2500)]);
  assert.deepEqual(lus.map(p => p.id), [P1, P3.replace('3333', '4444')]);
  assert.equal(lus[1].prixGnf, 2500);
});

test('ajuster : + ajoute, − retire, 0 supprime la ligne, 10 portions au plus par plat, rien d’inventé', () => {
  let c = ajusterChoix({}, P1, 1);
  assert.deepEqual(c, { [P1]: 1 });
  c = ajusterChoix(c, P1, 1); assert.equal(c[P1], 2);
  c = ajusterChoix(c, P1, -1); c = ajusterChoix(c, P1, -1);
  assert.deepEqual(c, {}, 'à zéro, la ligne disparaît');
  assert.deepEqual(ajusterChoix({}, P1, -1), {}, 'on ne descend pas sous zéro');
  let plein: Record<string, number> = { [P1]: QUANTITE_PAR_PLAT_MAX };
  assert.equal(ajusterChoix(plein, P1, 1)[P1], QUANTITE_PAR_PLAT_MAX);
  const origine = { [P1]: 1 }; ajusterChoix(origine, P1, 1);
  assert.deepEqual(origine, { [P1]: 1 }, 'l’objet reçu n’est jamais modifié');
  plein = {};
});

test('ajuster : au plus 20 plats différents ; un plat déjà choisi reste réglable', () => {
  const ids = Array.from({ length: LIGNES_PRECOMMANDE_MAX }, (_, i) => '44444444-4444-4444-8444-' + String(i).padStart(12, '0'));
  const choix = Object.fromEntries(ids.map(id => [id, 1]));
  const autre = '55555555-5555-4555-8555-555555555555';
  assert.equal(autre in ajusterChoix(choix, autre, 1), false, 'le 21e plat est refusé');
  assert.equal(ajusterChoix(choix, ids[0], 1)[ids[0]], 2);
});

test('corps des plats : dans l’ordre du menu, quantités entières, sans suppléments, jamais de prix ; un plat qui n’est plus au menu est écarté', () => {
  const choix = { [P3]: 1, [P1]: 2, '66666666-6666-4666-8666-666666666666': 4 };
  assert.deepEqual(platsDemandes(choix, carte), [{ menuItemId: P1, quantite: 2, optionIds: [] }, { menuItemId: P3, quantite: 1, optionIds: [] }]);
  assert.deepEqual(platsDemandes({}, carte), []);
});

test('prix lisible : milliers séparés par une espace insécable, GNF collé', () => {
  assert.equal(libellePrixGnf(11000), '11 000 GNF');
  assert.equal(libellePrixGnf(500), '500 GNF');
  assert.equal(libellePrixGnf(1250000), '1 250 000 GNF');
});

test('portions et total : somme exacte en francs guinéens entiers, sans remise ni frais', () => {
  const choix = { [P1]: 2, [P3]: 1 };
  assert.equal(nombrePortions(choix), 3);
  assert.equal(totalChoixGnf(choix, carte), 2 * 11000 + 49500);
  assert.equal(totalChoixGnf({}, carte), 0);
});

// ---------- l'envoi réseau ----------

const json = (statut: number, corps: unknown) => new Response(JSON.stringify(corps), { status: statut, headers: { 'Content-Type': 'application/json' } });
const reservationClient = () => ({
  id: RES_ID, reference: 'SF-R-AB234', restaurantId: R_ID, restaurantNom: 'Chez Awa', creneau: CRENEAU, nbPersonnes: 4, nom: 'Aminata Diallo', telephone: '+224622123456',
  note: null, statut: 'demandee', motif: null, creeLe: '2026-11-10T09:00:00.000Z',
});
interface Appel { url: string; init: RequestInit }
function banc(repondre: (a: Appel) => Response) {
  const appels: Appel[] = [];
  const auth = creerAuth((async (url: string, init: RequestInit) => { const a = { url: String(url), init }; appels.push(a); return repondre(a); }) as typeof fetch);
  return { auth, appels };
}
const demande = (surcharge: Record<string, unknown> = {}) => ({ restaurantId: R_ID, creneau: CRENEAU, nbPersonnes: 4, nom: 'Aminata Diallo', telephone: '622 12 34 56', note: null, ...surcharge });
const corps = (a: Appel) => JSON.parse(String(a.init.body));

test('avec plats : UN POST sur /avec-plats, la demande normalisée + les plats (identifiant, quantité, suppléments), jamais un prix', async () => {
  const { auth, appels } = banc(() => json(201, { ok: true, reservation: reservationClient(), idempotent: false }));
  const r = await auth.creerReservation(ACCES, demande(), [{ menuItemId: P1, quantite: 2, optionIds: [] }]);
  assert.equal(r.reservation.statut, 'demandee'); assert.equal(r.idempotent, false);
  assert.equal(appels.length, 1);
  assert.equal(appels[0].url, ORIGINE_CATALOGUE + '/api/v1/reservations/avec-plats'); assert.equal(appels[0].init.method, 'POST');
  assert.deepEqual(corps(appels[0]), { restaurantId: R_ID, creneau: CRENEAU, nbPersonnes: 4, nom: 'Aminata Diallo', telephone: '+224622123456', note: null, plats: [{ menuItemId: P1, quantite: 2, optionIds: [] }] });
  assert.equal(JSON.stringify(corps(appels[0])).includes('prix'), false);
});

test('sans plats : rien ne change, même chemin et même corps qu’avant', async () => {
  for (const plats of [undefined, []]) {
    const { auth, appels } = banc(() => json(201, { ok: true, reservation: reservationClient(), idempotent: false }));
    await auth.creerReservation(ACCES, demande(), plats);
    assert.equal(appels[0].url, ORIGINE_CATALOGUE + '/api/v1/reservations');
    assert.equal('plats' in corps(appels[0]), false);
  }
});

test('plats invalides (quantité 0 ou 21, identifiant mal formé) : refus AVANT le réseau, rien ne part', async () => {
  for (const plats of [[{ menuItemId: P1, quantite: 0, optionIds: [] }], [{ menuItemId: P1, quantite: 21, optionIds: [] }], [{ menuItemId: 'x', quantite: 1, optionIds: [] }]]) {
    const { auth, appels } = banc(() => json(201, {}));
    await assert.rejects(auth.creerReservation(ACCES, demande(), plats as never), (e: unknown) => e instanceof ErreurReservation && e.genre === 'refus');
    assert.equal(appels.length, 0);
  }
});

test('avec plats : un refus du serveur (plat épuisé) rend son message, un 500 reste incertain et n’est jamais rejoué', async () => {
  const refus = banc(() => json(422, { ok: false, erreur: { code: 'VALIDATION', message: 'Le plat « Attiéké » n’est plus disponible.' } }));
  await assert.rejects(refus.auth.creerReservation(ACCES, demande(), [{ menuItemId: P1, quantite: 1, optionIds: [] }]), (e: unknown) => e instanceof ErreurReservation && e.genre === 'refus' && /plus disponible/.test(e.message));
  const panne = banc(() => json(500, { ok: false }));
  await assert.rejects(panne.auth.creerReservation(ACCES, demande(), [{ menuItemId: P1, quantite: 1, optionIds: [] }]), (e: unknown) => e instanceof ErreurReservation && e.genre === 'incertain');
  assert.equal(panne.appels.length, 1);
});

// ---------- le contrôle de l'écran ----------

const resa = (): ReservationClient => ({ ...(reservationClient() as unknown as ReservationClient) });
function session(surcharge: Partial<SessionReservationClient> = {}) {
  const envois: { demande: DemandeReservation; plats?: unknown }[] = [];
  const s: SessionReservationClient & { envois: typeof envois } = {
    generationNotifications: 1, envois,
    async disponibiliteReservation(id: string) { return { restaurantId: id, accepteReservation: true, nbPersonnesMax: 12 }; },
    async creerReservation(demande: DemandeReservation, plats?: unknown) { envois.push({ demande, plats }); return { reservation: resa(), idempotent: false }; },
    async listerReservations() { return []; },
    async annulerReservation() { throw new Error('non utilisé'); },
    ...surcharge,
  } as never;
  return s;
}
async function pret(s: SessionReservationClient) {
  const etats: EtatControleDemande[] = [];
  const ctl = creerControleDemandeReservation(s, e => etats.push(e), { maintenant: () => MAINTENANT });
  await ctl.lireDisponibilite(R_ID);
  return { ctl, dernier: () => etats[etats.length - 1] };
}
const brute = () => ({ restaurantId: R_ID, creneau: CRENEAU, nbPersonnes: 4, nom: 'Aminata Diallo', telephone: '622123456', note: '' });

test('contrôle : les plats choisis partent avec la demande, en un seul envoi', async () => {
  const s = session(); const { ctl, dernier } = await pret(s);
  await ctl.envoyer(brute(), [{ menuItemId: P1, quantite: 2, optionIds: [] }]);
  assert.equal(s.envois.length, 1);
  assert.deepEqual(s.envois[0].plats, [{ menuItemId: P1, quantite: 2, optionIds: [] }]);
  assert.equal(dernier().confirmee?.reference, 'SF-R-AB234');
});

test('contrôle : sans plat, aucun plat n’est transmis à la session', async () => {
  const s = session(); const { ctl } = await pret(s);
  await ctl.envoyer(brute());
  assert.equal(s.envois.length, 1); assert.equal(s.envois[0].plats, undefined);
});

test('contrôle : des plats invalides bloquent l’envoi avec un message, sans réseau ni verrou', async () => {
  const s = session(); const { ctl, dernier } = await pret(s);
  await ctl.envoyer(brute(), [{ menuItemId: P1, quantite: 0, optionIds: [] }]);
  assert.equal(s.envois.length, 0);
  assert.match(dernier().message ?? '', /plats/i);
  assert.equal(dernier().incertain, false);
});

test('contrôle : un envoi incertain avec plats verrouille comme sans plats, et n’est pas rejoué', async () => {
  const s = session({ async creerReservation() { throw new ErreurReservation('incertain', 'Résultat à vérifier.'); } });
  const { ctl, dernier } = await pret(s);
  await ctl.envoyer(brute(), [{ menuItemId: P1, quantite: 1, optionIds: [] }]);
  assert.equal(dernier().incertain, true);
  await ctl.envoyer(brute(), [{ menuItemId: P1, quantite: 1, optionIds: [] }]);
  assert.equal(dernier().incertain, true);
});
