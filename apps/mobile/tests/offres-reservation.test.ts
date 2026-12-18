import test from 'node:test';
import assert from 'node:assert/strict';
import { creerAuth } from '../src/connexion/client.ts';
import { ORIGINE_CATALOGUE } from '../src/catalogue/client.ts';
import { ErreurConnexion } from '../src/connexion/client.ts';
import { ErreurReservation, type DemandeReservation } from '../src/connexion/reservation.ts';
import { creerControleDemandeReservation, type SessionReservationClient } from '../src/connexion/controle-reservation-client.ts';
import {
  creerControleOffresDuJour, creneauxDansOffre, heuresProposees, lireLibellesOffres, offreUtilisable, quartsProposes, resumeOffreDuJour, type EtatOffresDuJour,
} from '../src/connexion/offres-reservation.ts';
import type { OffreDuJour } from '../../../packages/shared/src/contracts/offres-creneau.ts';

const ACCES = 'acces-factice';
const R_ID = '11111111-1111-4111-8111-111111111111';
const RES_ID = '22222222-2222-4222-8222-222222222222';
const OFFRE_ID = '55555555-5555-4555-8555-555555555551';
const JOUR = '2026-11-12';
const MAINTENANT = Date.parse('2026-11-10T09:30:00Z');

const offre = (surcharge: Partial<OffreDuJour> = {}): OffreDuJour => ({ id: OFFRE_ID, type: 'remise_pourcentage', libelle: '-20 % sur toute la carte', heureDebutMin: 15 * 60, heureFinMin: 17 * 60, personnesMin: 2, placesRestantes: 6, ...surcharge });

// ---------- logique pure ----------

test('offre utilisable : assez de places restantes ET le groupe atteint le minimum', () => {
  assert.equal(offreUtilisable(offre(), 4), true);
  assert.equal(offreUtilisable(offre(), 1), false, 'sous le minimum de personnes');
  assert.equal(offreUtilisable(offre({ placesRestantes: 3 }), 4), false, 'plus assez de places');
  assert.equal(offreUtilisable(offre({ placesRestantes: 4 }), 4), true);
});

test('créneaux d’une offre : seulement ceux dans la plage, fin exclue (comme la base)', () => {
  const tous = ['2026-11-12T14:45:00.000Z', '2026-11-12T15:00:00.000Z', '2026-11-12T16:45:00.000Z', '2026-11-12T17:00:00.000Z'];
  assert.deepEqual(creneauxDansOffre(tous, offre()), ['2026-11-12T15:00:00.000Z', '2026-11-12T16:45:00.000Z']);
});

test('heures et quarts proposés : sans offre, tout ; avec offre, seulement sa plage', () => {
  assert.equal(heuresProposees(JOUR, MAINTENANT, null).length > 6, true);
  assert.deepEqual(heuresProposees(JOUR, MAINTENANT, offre()), [15, 16]);
  assert.deepEqual(quartsProposes(JOUR, 15, MAINTENANT, offre()), ['2026-11-12T15:00:00.000Z', '2026-11-12T15:15:00.000Z', '2026-11-12T15:30:00.000Z', '2026-11-12T15:45:00.000Z']);
  assert.deepEqual(quartsProposes(JOUR, 17, MAINTENANT, offre()), [], 'hors plage');
  assert.equal(quartsProposes(JOUR, 18, MAINTENANT, null).length, 4);
});

test('résumé pour le client : plage et places restantes, « complète » à zéro', () => {
  assert.equal(resumeOffreDuJour(offre()), 'de 15:00 à 17:00 · 6 places restantes');
  assert.equal(resumeOffreDuJour(offre({ placesRestantes: 1 })), 'de 15:00 à 17:00 · 1 place restante');
  assert.equal(resumeOffreDuJour(offre({ placesRestantes: 0 })), 'de 15:00 à 17:00 · complète');
});

// ---------- lecture réseau ----------

const json = (statut: number, corps: unknown) => new Response(JSON.stringify(corps), { status: statut, headers: { 'Content-Type': 'application/json' } });
interface Appel { url: string; init: RequestInit }
function banc(repondre: (a: Appel) => Response) {
  const appels: Appel[] = [];
  const auth = creerAuth((async (url: string, init: RequestInit) => { const a = { url: String(url), init }; appels.push(a); return repondre(a); }) as typeof fetch);
  return { auth, appels };
}
const reponseOffres = (offres: unknown[]) => ({ ok: true, restaurantId: R_ID, jour: JOUR, offres });
const reservationClient = () => ({
  id: RES_ID, reference: 'SF-R-AB234', restaurantId: R_ID, restaurantNom: 'Chez Awa', creneau: '2026-11-12T15:30:00.000Z', nbPersonnes: 4, nom: 'Aminata Diallo', telephone: '+224622123456',
  note: null, statut: 'demandee', motif: null, creeLe: '2026-11-10T09:00:00.000Z',
});

test('offres du jour : lecture PUBLIQUE (aucun jeton), le restaurant et le jour dans l’adresse', async () => {
  const { auth, appels } = banc(() => json(200, reponseOffres([offre()])));
  const liste = await auth.offresDuJour(R_ID, JOUR);
  assert.deepEqual(liste, [offre()]);
  assert.equal(appels.length, 1);
  assert.equal(appels[0].url, ORIGINE_CATALOGUE + '/api/v1/reservations/restaurants/' + R_ID + '/offres?jour=' + JOUR);
  assert.equal(new Headers(appels[0].init.headers).has('Authorization'), false);
});

test('offres du jour : un restaurant ou un jour invalide ne part jamais sur le réseau', async () => {
  const { auth, appels } = banc(() => json(200, reponseOffres([])));
  await assert.rejects(auth.offresDuJour('x', JOUR), ErreurConnexion);
  await assert.rejects(auth.offresDuJour(R_ID, '2026-13-45'), ErreurConnexion);
  assert.equal(appels.length, 0);
});

test('offres du jour : une réponse illisible est refusée (lecture stricte)', async () => {
  const { auth } = banc(() => json(200, reponseOffres([{ ...offre(), prixSecret: 1 }])));
  await assert.rejects(auth.offresDuJour(R_ID, JOUR), ErreurConnexion);
});

test('offres de mes réservations : jeton, identifiants dans l’adresse ; seules les réservations avec offre figurent', async () => {
  const { auth, appels } = banc(() => json(200, { ok: true, offres: [{ reservationId: RES_ID, offre: '-20 % sur toute la carte' }] }));
  const liste = await auth.offresDeReservations(ACCES, [RES_ID]);
  assert.deepEqual(liste, [{ reservationId: RES_ID, offre: '-20 % sur toute la carte' }]);
  assert.equal(appels[0].url, ORIGINE_CATALOGUE + '/api/v1/reservations/offres?ids=' + RES_ID);
  assert.equal(new Headers(appels[0].init.headers).get('Authorization'), 'Bearer ' + ACCES);
  await assert.rejects(auth.offresDeReservations(ACCES, ['pas-un-uuid']), ErreurConnexion);
  assert.equal(appels.length, 1, 'l’identifiant invalide n’est pas parti');
});

test('création avec offre : l’offreId part dans le corps, sur la route sans plats comme sur celle avec plats', async () => {
  const demande = { restaurantId: R_ID, creneau: '2026-11-12T15:30:00.000Z', nbPersonnes: 4, nom: 'Aminata Diallo', telephone: '622 12 34 56', note: null, offreId: OFFRE_ID };
  const a = banc(() => json(201, { ok: true, reservation: reservationClient(), idempotent: false }));
  await a.auth.creerReservation(ACCES, demande as DemandeReservation);
  assert.equal(a.appels[0].url, ORIGINE_CATALOGUE + '/api/v1/reservations');
  assert.equal(JSON.parse(String(a.appels[0].init.body)).offreId, OFFRE_ID);
  const b = banc(() => json(201, { ok: true, reservation: reservationClient(), idempotent: false }));
  await b.auth.creerReservation(ACCES, demande as DemandeReservation, [{ menuItemId: '33333333-3333-4333-8333-333333333331', quantite: 1, optionIds: [] }]);
  assert.equal(b.appels[0].url, ORIGINE_CATALOGUE + '/api/v1/reservations/avec-plats');
  assert.equal(JSON.parse(String(b.appels[0].init.body)).offreId, OFFRE_ID);
});

test('création sans offre : le corps n’a pas la clé offreId, comme avant', async () => {
  const { auth, appels } = banc(() => json(201, { ok: true, reservation: reservationClient(), idempotent: false }));
  await auth.creerReservation(ACCES, { restaurantId: R_ID, creneau: '2026-11-12T15:30:00.000Z', nbPersonnes: 4, nom: 'Aminata Diallo', telephone: '622 12 34 56', note: null });
  assert.equal('offreId' in JSON.parse(String(appels[0].init.body)), false);
});

// ---------- contrôle des offres du jour ----------

test('contrôle des offres : publie les offres du jour lu ; une panne rend une liste vide, sans message ni blocage', async () => {
  const etats: EtatOffresDuJour[] = [];
  const bon = creerControleOffresDuJour({ async offresDuJour() { return [offre()]; } }, e => etats.push(e));
  await bon.lire(R_ID, JOUR);
  assert.deepEqual(etats[etats.length - 1], { jour: JOUR, offres: [offre()] });
  const panne = creerControleOffresDuJour({ async offresDuJour() { throw new ErreurConnexion('Impossible de joindre Speedfood.'); } }, e => etats.push(e));
  await panne.lire(R_ID, JOUR);
  assert.deepEqual(etats[etats.length - 1], { jour: JOUR, offres: [] });
});

test('contrôle des offres : une réponse tardive d’un autre jour est ignorée', async () => {
  const etats: EtatOffresDuJour[] = [];
  let finLente: (v: OffreDuJour[]) => void = () => {};
  const session = {
    offresDuJour(_id: string, jour: string) { return jour === JOUR ? new Promise<OffreDuJour[]>(r => { finLente = r; }) : Promise.resolve([offre({ libelle: 'Offert : café' })]); },
  };
  const ctl = creerControleOffresDuJour(session, e => etats.push(e));
  const lente = ctl.lire(R_ID, JOUR);
  await ctl.lire(R_ID, '2026-11-13');
  finLente([offre()]);
  await lente;
  assert.equal(etats[etats.length - 1].jour, '2026-11-13');
  assert.equal(etats.some(e => e.jour === JOUR && e.offres.length > 0), false);
});

test('contrôle des offres : sans la méthode dans la session (ancienne doublure), liste vide', async () => {
  const etats: EtatOffresDuJour[] = [];
  await creerControleOffresDuJour({}, e => etats.push(e)).lire(R_ID, JOUR);
  assert.deepEqual(etats[etats.length - 1], { jour: JOUR, offres: [] });
});

// ---------- envoi avec offre ----------

function sessionReservation() {
  const envois: { demande: DemandeReservation; plats?: unknown }[] = [];
  const s = {
    generationNotifications: 1, envois,
    async disponibiliteReservation(id: string) { return { restaurantId: id, accepteReservation: true, nbPersonnesMax: 12 }; },
    async creerReservation(demande: DemandeReservation, plats?: unknown) { envois.push({ demande, plats }); return { reservation: reservationClient(), idempotent: false }; },
    async listerReservations() { return []; },
    async annulerReservation() { throw new Error('non utilisé'); },
  } as unknown as SessionReservationClient & { envois: typeof envois };
  return s;
}
const brute = () => ({ restaurantId: R_ID, creneau: '2026-11-12T15:30:00.000Z', nbPersonnes: 4, nom: 'Aminata Diallo', telephone: '622123456', note: '' });

test('envoi avec offre : l’offreId part avec la demande, en un seul envoi', async () => {
  const s = sessionReservation();
  const ctl = creerControleDemandeReservation(s, () => {}, { maintenant: () => MAINTENANT });
  await ctl.lireDisponibilite(R_ID);
  await ctl.envoyer(brute(), [], OFFRE_ID);
  assert.equal(s.envois.length, 1);
  assert.equal(s.envois[0].demande.offreId, OFFRE_ID);
});

test('envoi sans offre : aucune clé offreId, comme avant', async () => {
  const s = sessionReservation();
  const ctl = creerControleDemandeReservation(s, () => {}, { maintenant: () => MAINTENANT });
  await ctl.lireDisponibilite(R_ID);
  await ctl.envoyer(brute());
  assert.equal('offreId' in s.envois[0].demande, false);
});

test('envoi avec une offre mal formée : refus avant le réseau, rien ne se verrouille', async () => {
  const s = sessionReservation();
  const etats: { incertain: boolean; message: string | null }[] = [];
  const ctl = creerControleDemandeReservation(s, e => etats.push(e), { maintenant: () => MAINTENANT });
  await ctl.lireDisponibilite(R_ID);
  await ctl.envoyer(brute(), [], 'pas-un-uuid');
  assert.equal(s.envois.length, 0);
  assert.equal(etats[etats.length - 1].incertain, false);
  assert.match(etats[etats.length - 1].message ?? '', /offre/i);
});

test('envoi avec offre refusée par le serveur : son message est affiché, rien ne se verrouille', async () => {
  const s = sessionReservation();
  s.creerReservation = async () => { throw new ErreurReservation('refus', 'Cette offre n’est plus disponible.'); };
  const etats: { incertain: boolean; message: string | null }[] = [];
  const ctl = creerControleDemandeReservation(s, e => etats.push(e), { maintenant: () => MAINTENANT });
  await ctl.lireDisponibilite(R_ID);
  await ctl.envoyer(brute(), [], OFFRE_ID);
  assert.equal(etats[etats.length - 1].incertain, false);
  assert.match(etats[etats.length - 1].message ?? '', /plus disponible/);
});

// ---------- libellés dans « Mes réservations » ----------

test('libellés des offres de mes réservations : identifiant → libellé ; liste vide sans appel ; panne = aucun libellé', async () => {
  const session = { async offresDeReservations(ids: string[]) { return ids.map(id => ({ reservationId: id, offre: '-20 % sur toute la carte' })); } };
  assert.deepEqual(await lireLibellesOffres(session, [RES_ID]), { [RES_ID]: '-20 % sur toute la carte' });
  let appels = 0;
  assert.deepEqual(await lireLibellesOffres({ async offresDeReservations() { appels++; return []; } }, []), {});
  assert.equal(appels, 0, 'aucune réservation : aucun appel');
  assert.deepEqual(await lireLibellesOffres({ async offresDeReservations() { throw new Error('panne'); } }, [RES_ID]), {});
  assert.deepEqual(await lireLibellesOffres({}, [RES_ID]), {}, 'ancienne doublure');
});
