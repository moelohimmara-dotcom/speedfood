import "server-only";
import { cookies, headers } from "next/headers";
import { creerClientServeur } from "@/lib/db/server";
import { ipVisiteurDepuisEntetes } from "@/lib/api/relais-regles";
import {
  lireReponseCreationReservation, lireReponseDecisionReservation, lireReponseDisponibiliteReservation, lireReponseDureeReservation, lireReponseListeReservations, lireReponseReglageReservation,
  lireReponseReservationClient, lireReponseReservationsRestaurant, type DecisionReservation, type DemandeReservation, type DisponibiliteReservation, type ReglageDureeReservation, type ReglageReservation,
  type ReservationClient, type ReservationRestaurant, type ValeursReglageReservation,
} from "@/lib/contracts/reservation";
import { lireReponseAcompteClient, lireReponseAcomptes, lireReponsePaiementAcompte, type AcomptesRestaurant, type VueAcompteClient } from "@/lib/contracts/acomptes";
import { lireReponseStatistiques, type PeriodeStatistiques, type StatistiquesReservations } from "@/lib/contracts/statistiques";
import { lireReponseFichierClients, type ReponseFichierClients } from "@/lib/contracts/fichier-clients";
import { lireReponsePlanSalle, type ReponsePlanSalle, type ValeursModificationTable, type ValeursTable } from "@/lib/contracts/salle";
import { lireReponseCarnet, type ReponseCarnet, type SaisieCarnet } from "@/lib/contracts/carnet";
import { lireReponsePrecommandes, type PlatDemande, type Precommande } from "@/lib/contracts/precommande";
import { lireReponseOffreRestaurant, lireReponseOffresDeReservations, lireReponseOffresDuJour, lireReponseOffresRestaurant, type OffreDeReservation, type OffreDuJour, type OffreRestaurant, type ValeursOffre } from "@/lib/contracts/offres-creneau";
import {
  CHEMIN_DUREE, CHEMIN_MES_RESERVATIONS, CHEMIN_REGLAGE, DELAI_ECRITURE_MS, MESSAGE_RESULTAT_INCERTAIN, MESSAGE_SERVICE_INDISPONIBLE, appelerApi, cheminDecision, cheminDisponibilite, cheminListeRestaurant, cheminReservation,
  corpsCreation, decisionServiceReservation, type OptionsAppel, type ResultatApi,
  CHEMIN_OFFRES_RESTAURANT, cheminArretOffre, cheminOffresDeReservations, cheminOffresDuJour, cheminCreation, cheminPrecommandes,
} from "./api-regles";

/**
 * Appels de l'API de réservation depuis le SERVEUR du site (lot M4b). Jamais depuis le navigateur : aucun secret, aucune adresse de l'API ni aucun jeton ne lui parvient.
 * Le jeton porteur est celui de la session de la personne, lu ici dans les cookies HttpOnly ; l'identité ne vient jamais d'un champ de formulaire.
 * Service éteint ou mal réglé (`API_RELAIS`, `API_URL`, `RELAIS_SECRET` : voir `api-regles.ts`) : « service momentanément indisponible », sans exception.
 * Aucune fonction ne lève : le pire cas est un résultat `indisponible` ou `incertain`.
 */

const INDISPONIBLE: ResultatApi<never> = { ok: false, genre: "indisponible", message: MESSAGE_SERVICE_INDISPONIBLE };
const INTROUVABLE: ResultatApi<never> = { ok: false, genre: "refus", code: "INTROUVABLE", message: "Réservation introuvable." };
const JOUR_INVALIDE: ResultatApi<never> = { ok: false, genre: "refus", code: "VALIDATION", message: "Jour invalide. Choisissez une date dans le calendrier." };

/** Jeton porteur de la session en cours, ou `null` (personne de connecté). Un visiteur sans cookie de session ne déclenche aucun appel à l'authentification. */
async function jetonDeLaSession(): Promise<string | null> {
  const magasin = await cookies();
  if (!magasin.getAll().some((c) => /^sb-.+-auth-token/.test(c.name))) return null;
  const supabase = await creerClientServeur();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ?? null;
}

async function appeler<T>(partiel: Omit<OptionsAppel<T>, "service" | "jeton">): Promise<ResultatApi<T>> {
  try {
    const service = decisionServiceReservation({ API_RELAIS: process.env.API_RELAIS, API_URL: process.env.API_URL, RELAIS_SECRET: process.env.RELAIS_SECRET });
    if (service.type === "indisponible") return INDISPONIBLE;
    // Lecture publique : la session n'est même pas consultée (aucun cookie lu, aucun jeton envoyé).
    const jeton = partiel.publique === true ? null : await jetonDeLaSession();
    const entetes = await headers();
    const ipVisiteur = ipVisiteurDepuisEntetes(entetes.get("cf-connecting-ip"), entetes.get("x-forwarded-for"));
    return await appelerApi({ ...partiel, service: { baseApi: service.baseApi, secret: service.secret, ipVisiteur }, jeton });
  } catch {
    return partiel.methode === "GET" ? INDISPONIBLE : { ok: false, genre: "incertain", message: MESSAGE_RESULTAT_INCERTAIN };
  }
}

// ---------- côté client ----------

/** « Ce restaurant accepte-t-il les réservations ? » (lu avant d'afficher « Réserver une table »). Lecture PUBLIQUE (lot M5) : un visiteur sans compte voit le bouton ; seule la création exige un compte. */
export function lireDisponibiliteReservation(restaurantId: string): Promise<ResultatApi<DisponibiliteReservation>> {
  const chemin = cheminDisponibilite(restaurantId);
  if (chemin === null) return Promise.resolve(INDISPONIBLE);
  return appeler({ methode: "GET", chemin, lire: lireReponseDisponibiliteReservation, publique: true });
}

export function creerReservation(demande: DemandeReservation & { plats?: PlatDemande[] }) {
  return appeler({ methode: "POST", chemin: cheminCreation(demande), corps: corpsCreation(demande), lire: lireReponseCreationReservation, delaiMs: DELAI_ECRITURE_MS });
}

export function listerMesReservations(): Promise<ResultatApi<ReservationClient[]>> {
  return appeler({ methode: "GET", chemin: CHEMIN_MES_RESERVATIONS, lire: lireReponseListeReservations });
}

export function lireMaReservation(id: string): Promise<ResultatApi<ReservationClient>> {
  const chemin = cheminReservation(id);
  if (chemin === null) return Promise.resolve(INTROUVABLE);
  return appeler({ methode: "GET", chemin, lire: lireReponseReservationClient });
}

export function annulerMaReservation(id: string): Promise<ResultatApi<ReservationClient>> {
  const chemin = cheminReservation(id, "annuler");
  if (chemin === null) return Promise.resolve(INTROUVABLE);
  return appeler({ methode: "POST", chemin, corps: {}, lire: lireReponseReservationClient, delaiMs: DELAI_ECRITURE_MS });
}

/** Acompte de ma réservation (lot 7b) : null quand aucun acompte n'est demandé. */
export function lireMonAcompte(id: string): Promise<ResultatApi<VueAcompteClient>> {
  const chemin = cheminReservation(id, "acompte");
  if (chemin === null) return Promise.resolve(INTROUVABLE);
  return appeler({ methode: "GET", chemin, lire: lireReponseAcompteClient });
}

/** Paiement SIMULÉ de l'acompte : la base ne l'accepte que pour un restaurant de démonstration. Aucun vrai paiement ne passe par ici. */
export function payerMonAcompteSimulation(id: string): Promise<ResultatApi<true>> {
  const chemin = cheminReservation(id, "acompte/payer-simulation");
  if (chemin === null) return Promise.resolve(INTROUVABLE);
  return appeler({ methode: "POST", chemin, corps: {}, lire: lireReponsePaiementAcompte, delaiMs: DELAI_ECRITURE_MS });
}

/** Plats précommandés des réservations listées (seules celles qui en ont figurent). */
export function lirePrecommandes(ids: string[], cote: "client" | "restaurant"): Promise<ResultatApi<Precommande[]>> {
  const chemin = cheminPrecommandes(ids, cote);
  if (chemin === null) return Promise.resolve({ ok: true, donnees: [] });
  return appeler({ methode: "GET", chemin, lire: (v) => lireReponsePrecommandes(v).precommandes });
}

// ---------- côté restaurateur (le restaurant vient de l'appartenance du compte, jamais de l'adresse ni du corps) ----------

export function listerReservationsRestaurant(jour: string | null): Promise<ResultatApi<{ jour: string; reservations: ReservationRestaurant[] }>> {
  const chemin = cheminListeRestaurant(jour);
  if (chemin === null) return Promise.resolve(JOUR_INVALIDE);
  return appeler({ methode: "GET", chemin, lire: lireReponseReservationsRestaurant });
}

export function lireCarnet(jour: string | null): Promise<ResultatApi<ReponseCarnet>> {
  const liste = cheminListeRestaurant(jour);
  if (liste === null) return Promise.resolve(JOUR_INVALIDE);
  return appeler({ methode: "GET", chemin: liste.replace("/reservations", "/carnet"), lire: lireReponseCarnet });
}

export function saisirCarnet(s: SaisieCarnet): Promise<ResultatApi<true>> {
  // Champ par champ : jamais un objet recopié en bloc.
  const corps = { origine: s.origine, nom: s.nom, telephone: s.telephone, nbPersonnes: s.nbPersonnes, creneau: s.creneau, note: s.note };
  return appeler({ methode: "POST", chemin: "/api/v1/restaurant/carnet", corps, lire: () => true as const, delaiMs: DELAI_ECRITURE_MS });
}

const CHEMIN_SALLE = "/api/v1/restaurant/plan-salle";

export function lirePlanSalle(jour: string | null): Promise<ResultatApi<ReponsePlanSalle>> {
  const liste = cheminListeRestaurant(jour);
  if (liste === null) return Promise.resolve(JOUR_INVALIDE);
  return appeler({ methode: "GET", chemin: liste.replace("/api/v1/restaurant/reservations", CHEMIN_SALLE), lire: lireReponsePlanSalle });
}

export function creerTableSalle(v: ValeursTable): Promise<ResultatApi<true>> {
  return appeler({ methode: "POST", chemin: `${CHEMIN_SALLE}/tables`, corps: { numero: v.numero, places: v.places, zone: v.zone }, lire: () => true as const, delaiMs: DELAI_ECRITURE_MS });
}

export function modifierTableSalle(id: string, v: ValeursModificationTable): Promise<ResultatApi<true>> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return Promise.resolve({ ok: false, genre: "refus", code: "INTROUVABLE", message: "Table introuvable." });
  const corps: Record<string, unknown> = {};
  if (v.places !== undefined) corps.places = v.places;
  if (v.zone !== undefined) corps.zone = v.zone;
  if (v.active !== undefined) corps.active = v.active;
  return appeler({ methode: "PUT", chemin: `${CHEMIN_SALLE}/tables/${id.toLowerCase()}`, corps, lire: () => true as const, delaiMs: DELAI_ECRITURE_MS });
}

export function affecterTablesSalle(reservationId: string, tableIds: string[]): Promise<ResultatApi<true>> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(reservationId)) return Promise.resolve(INTROUVABLE);
  return appeler({ methode: "PUT", chemin: `${CHEMIN_SALLE}/reservations/${reservationId.toLowerCase()}`, corps: { tableIds }, lire: () => true as const, delaiMs: DELAI_ECRITURE_MS });
}

const CHEMIN_FICHIER_CLIENTS = "/api/v1/restaurant/fichier-clients";

export function lireFichierClients(): Promise<ResultatApi<ReponseFichierClients>> {
  return appeler({ methode: "GET", chemin: CHEMIN_FICHIER_CLIENTS, lire: lireReponseFichierClients });
}

export function noterClientFichier(telephone: string, note: string): Promise<ResultatApi<true>> {
  return appeler({ methode: "PUT", chemin: `${CHEMIN_FICHIER_CLIENTS}/note`, corps: { telephone, note }, lire: () => true as const, delaiMs: DELAI_ECRITURE_MS });
}

export function lireAcomptes(): Promise<ResultatApi<AcomptesRestaurant>> {
  return appeler({ methode: "GET", chemin: "/api/v1/restaurant/acomptes", lire: lireReponseAcomptes });
}

export function lireStatistiques(jours: PeriodeStatistiques): Promise<ResultatApi<StatistiquesReservations>> {
  return appeler({ methode: "GET", chemin: `/api/v1/restaurant/statistiques?jours=${jours}`, lire: lireReponseStatistiques });
}

export function deciderReservation(id: string, decision: DecisionReservation): Promise<ResultatApi<ReservationRestaurant>> {
  const chemin = cheminDecision(id);
  if (chemin === null) return Promise.resolve(INTROUVABLE);
  // Deux champs, un par un : jamais un objet recopié en bloc.
  return appeler({ methode: "POST", chemin, corps: { action: decision.action, ...(decision.motif === null ? {} : { motif: decision.motif }) }, lire: lireReponseDecisionReservation, delaiMs: DELAI_ECRITURE_MS });
}

export function lireDureeReservation(): Promise<ResultatApi<ReglageDureeReservation>> {
  return appeler({ methode: "GET", chemin: CHEMIN_DUREE, lire: lireReponseDureeReservation });
}

export function ecrireDureeReservation(valeurs: ReglageDureeReservation): Promise<ResultatApi<ReglageDureeReservation>> {
  return appeler({ methode: "PUT", chemin: CHEMIN_DUREE, corps: { dureeRepasMinutes: valeurs.dureeRepasMinutes }, lire: lireReponseDureeReservation, delaiMs: DELAI_ECRITURE_MS });
}

export function lireReglageReservation(): Promise<ResultatApi<ReglageReservation>> {
  return appeler({ methode: "GET", chemin: CHEMIN_REGLAGE, lire: lireReponseReglageReservation });
}

export function ecrireReglageReservation(valeurs: Required<ValeursReglageReservation>): Promise<ResultatApi<ReglageReservation>> {
  return appeler({ methode: "PUT", chemin: CHEMIN_REGLAGE, corps: { accepteReservation: valeurs.accepteReservation, capaciteCouverts: valeurs.capaciteCouverts }, lire: lireReponseReglageReservation, delaiMs: DELAI_ECRITURE_MS });
}

// ---------- offres sur créneau (lot 1c The Fork) : l'interrupteur est vérifié par l'appelant ET par l'API ----------

/** Offres valables un jour donné (lecture PUBLIQUE, aucune donnée personnelle). */
export function lireOffresDuJour(restaurantId: string, jour: string): Promise<ResultatApi<OffreDuJour[]>> {
  const chemin = cheminOffresDuJour(restaurantId, jour);
  if (chemin === null) return Promise.resolve(INDISPONIBLE);
  return appeler({ methode: "GET", chemin, lire: (v) => lireReponseOffresDuJour(v).offres, publique: true });
}

/** Offres des réservations du compte (seules celles qui en ont une figurent). */
export function lireOffresDeMesReservations(ids: string[]): Promise<ResultatApi<OffreDeReservation[]>> {
  const chemin = cheminOffresDeReservations(ids, "client");
  if (chemin === null) return Promise.resolve({ ok: true, donnees: [] });
  return appeler({ methode: "GET", chemin, lire: lireReponseOffresDeReservations });
}

export function lireOffresDeReservationsRestaurant(ids: string[]): Promise<ResultatApi<OffreDeReservation[]>> {
  const chemin = cheminOffresDeReservations(ids, "restaurant");
  if (chemin === null) return Promise.resolve({ ok: true, donnees: [] });
  return appeler({ methode: "GET", chemin, lire: lireReponseOffresDeReservations });
}

export function listerOffresRestaurant(): Promise<ResultatApi<{ offres: OffreRestaurant[]; remiseMin: number; remiseMax: number }>> {
  return appeler({ methode: "GET", chemin: CHEMIN_OFFRES_RESTAURANT, lire: lireReponseOffresRestaurant });
}

export function creerOffre(v: ValeursOffre): Promise<ResultatApi<OffreRestaurant>> {
  // Champs un par un : jamais d'objet recopié en bloc, aucun restaurant (celui du compte).
  const corps = { type: v.type, pourcentage: v.pourcentage, portee: v.portee, articleOffert: v.articleOffert, jours: v.jours, heureDebutMin: v.heureDebutMin, heureFinMin: v.heureFinMin, couvertsParJour: v.couvertsParJour, personnesMin: v.personnesMin, debutLe: v.debutLe, finLe: v.finLe };
  return appeler({ methode: "POST", chemin: CHEMIN_OFFRES_RESTAURANT, corps, lire: lireReponseOffreRestaurant, delaiMs: DELAI_ECRITURE_MS });
}

export function arreterOffre(id: string): Promise<ResultatApi<OffreRestaurant>> {
  const chemin = cheminArretOffre(id);
  if (chemin === null) return Promise.resolve({ ok: false, genre: "refus", code: "INTROUVABLE", message: "Offre introuvable." });
  return appeler({ methode: "POST", chemin, corps: {}, lire: lireReponseOffreRestaurant, delaiMs: DELAI_ECRITURE_MS });
}
