"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ACTIONS_RESERVATION_RESTAURANT, NB_PERSONNES_MAX, type ActionReservationRestaurant } from "@/lib/contracts/reservation";
import { construireDecision, construireDuree, construireReglage } from "./console";
import { validerFormulaireReservation, type ChampReservation } from "./formulaire";
import { lirePlacesLibres } from "./places";
import { annulerMaReservation, payerMonAcompteSimulation, arreterOffre, creerOffre, creerReservation, deciderReservation, ecrireDureeReservation, ecrireReglageReservation, saisirCarnet, noterClientFichier, affecterTablesSalle, creerTableSalle, modifierTableSalle } from "./api-serveur";
import { construireSaisie } from "./carnet";
import { lireCorpsNoteClient } from "@/lib/contracts/fichier-clients";
import { lireCorpsAffectation, lireCorpsModificationTable, lireCorpsTable } from "@/lib/contracts/salle";
import { construireOffre } from "./offres-console";
import { offresDuJourSite, offresOuvertes } from "./offres-site";
import { lireSelection } from "./precommande-carte";
import type { OffreDuJour } from "@/lib/contracts/offres-creneau";

/**
 * Actions serveur de la réservation de table sur le site (lot M4b). Chacune revalide tout avec l'horloge du serveur et passe par `api-serveur.ts` : le jeton de la session
 * part vers l'API, l'identité ne vient jamais d'un champ du formulaire (seuls des identifiants de ressources — restaurant, réservation — sont lus, et l'API les contrôle
 * contre le compte). Aucune de ces actions ne rejoue un envoi : un résultat incertain renvoie vers « Mes réservations ».
 */

export interface EtatReservation {
  erreur?: string;
  succes?: string;
  /** Une écriture est partie sans réponse lisible : on ne sait pas si elle a abouti. */
  incertain?: boolean;
  erreurs?: Partial<Record<ChampReservation, string>>;
}

const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function texte(donnees: FormData, nom: string): string {
  const v = donnees.get(nom);
  return typeof v === "string" ? v : "";
}

/** Envoi de la demande de réservation. Succès : on arrive sur la page de la réservation. */
export async function creerReservationAction(_precedent: EtatReservation, donnees: FormData): Promise<EtatReservation> {
  const restaurantId = texte(donnees, "restaurantId");
  const verdict = validerFormulaireReservation(
    {
      restaurantId,
      jour: texte(donnees, "jour"),
      heure: texte(donnees, "heure"),
      nbPersonnes: texte(donnees, "nbPersonnes"),
      nom: texte(donnees, "nom"),
      telephone: texte(donnees, "telephone"),
      note: texte(donnees, "note"),
    },
    new Date(),
    NB_PERSONNES_MAX,
  );
  if (!verdict.ok) return { erreur: verdict.message, erreurs: verdict.erreurs };

  // Lot 1c : offre facultative ; l'API vérifie qu'elle est valable pour ce créneau (et refuse si les offres sont coupées).
  const offreId = texte(donnees, "offreId");
  if (offreId !== "" && !REGEX_UUID.test(offreId)) return { erreur: "Offre invalide." };
  // Lot 2 : plats facultatifs ; l'API et la base relisent chaque plat et son prix.
  const plats = lireSelection(texte(donnees, "plats"));
  if (plats === null) return { erreur: "Vos plats n'ont pas pu être lus. Choisissez-les à nouveau." };
  const demande = offreId === "" ? verdict.demande : { ...verdict.demande, offreId: offreId.toLowerCase() };
  const r = await creerReservation(plats.length === 0 ? demande : { ...demande, plats });
  if (r.ok) redirect(`/compte/reservations/${r.donnees.reservation.id}?envoyee=1`);
  if (r.genre === "connexion") redirect(`/entrer?suite=${encodeURIComponent(`/restaurants/${verdict.demande.restaurantId}/reserver`)}`);
  return { erreur: r.message, incertain: r.genre === "incertain" };
}

/** Annulation par le client (la confirmation explicite est demandée par l'écran avant l'envoi). */
export async function annulerReservationAction(_precedent: EtatReservation, donnees: FormData): Promise<EtatReservation> {
  const id = texte(donnees, "reservationId");
  if (!REGEX_UUID.test(id)) return { erreur: "Réservation introuvable." };
  const r = await annulerMaReservation(id);
  if (r.ok) {
    revalidatePath("/compte/reservations");
    revalidatePath(`/compte/reservations/${id}`);
    return { succes: "Votre réservation est annulée." };
  }
  if (r.genre === "connexion") redirect(`/entrer?suite=${encodeURIComponent(`/compte/reservations/${id.toLowerCase()}`)}`);
  return { erreur: r.message, incertain: r.genre === "incertain" };
}

/** Paiement SIMULÉ de l'acompte (démonstration). L'API et la base refusent tout restaurant qui n'est pas de démonstration, et toute réservation d'un autre compte. */
export async function payerAcompteSimulationAction(_precedent: EtatReservation, donnees: FormData): Promise<EtatReservation> {
  const id = texte(donnees, "reservationId");
  if (!REGEX_UUID.test(id)) return { erreur: "Réservation introuvable." };
  const r = await payerMonAcompteSimulation(id);
  if (r.ok) {
    revalidatePath(`/compte/reservations/${id}`);
    return { succes: "Acompte payé (paiement de démonstration, aucun argent réel)." };
  }
  if (r.genre === "connexion") redirect(`/entrer?suite=${encodeURIComponent(`/compte/reservations/${id.toLowerCase()}`)}`);
  return { erreur: r.message, incertain: r.genre === "incertain" };
}

/** Décision du restaurateur. L'action doit faire partie de la liste fermée ; l'API vérifie qu'elle est possible pour cette réservation. */
export async function deciderReservationAction(_precedent: EtatReservation, donnees: FormData): Promise<EtatReservation> {
  const id = texte(donnees, "reservationId");
  const action = texte(donnees, "action");
  if (!REGEX_UUID.test(id)) return { erreur: "Réservation introuvable." };
  if (!(ACTIONS_RESERVATION_RESTAURANT as readonly string[]).includes(action)) return { erreur: "Action invalide." };
  const decision = construireDecision(action as ActionReservationRestaurant, texte(donnees, "motif"));
  if (!decision.ok) return { erreur: decision.message };
  const r = await deciderReservation(id, decision.corps);
  if (r.ok) {
    revalidatePath("/restaurant/reservations");
    return { succes: "La décision est enregistrée." };
  }
  if (r.genre === "connexion") redirect("/connexion?suite=/restaurant/reservations");
  return { erreur: r.message, incertain: r.genre === "incertain" };
}

/** Couverts libres par créneau d'un jour, pour le formulaire (lecture publique, aucune donnée personnelle). Objet vide : rien à afficher. */
export async function placesDuJourAction(restaurantId: string, jour: string): Promise<Record<string, number>> {
  return lirePlacesLibres(restaurantId, jour);
}

/** Durée du repas : temps pendant lequel une table réservée occupe la salle. */
export async function ecrireDureeReservationAction(_precedent: EtatReservation, donnees: FormData): Promise<EtatReservation> {
  const duree = construireDuree(texte(donnees, "duree"));
  if (!duree.ok) return { erreur: duree.message };
  const r = await ecrireDureeReservation(duree.corps);
  if (r.ok) {
    revalidatePath("/restaurant/reservations");
    return { succes: "La durée du repas est enregistrée." };
  }
  if (r.genre === "connexion") redirect("/connexion?suite=/restaurant/reservations");
  return { erreur: r.message, incertain: r.genre === "incertain" };
}

/** Réglages du restaurant : accepter les réservations, capacité par créneau. */
export async function ecrireReglageReservationAction(_precedent: EtatReservation, donnees: FormData): Promise<EtatReservation> {
  const reglage = construireReglage(texte(donnees, "accepte") === "oui", texte(donnees, "capacite"));
  if (!reglage.ok) return { erreur: reglage.message };
  const r = await ecrireReglageReservation(reglage.corps);
  if (r.ok) {
    revalidatePath("/restaurant/reservations");
    return { succes: "Vos réglages sont enregistrés." };
  }
  if (r.genre === "connexion") redirect("/connexion?suite=/restaurant/reservations");
  return { erreur: r.message, incertain: r.genre === "incertain" };
}

// ---------- offres sur créneau (lot 1c The Fork) ----------

/** Offres valables un jour donné, pour le formulaire du client (lecture publique). Offres coupées ou panne : liste vide. */
export async function offresDuJourAction(restaurantId: string, jour: string): Promise<OffreDuJour[]> {
  if (!REGEX_UUID.test(restaurantId)) return [];
  return offresDuJourSite(restaurantId, jour);
}

/** Création d'une offre par le restaurateur (restaurant du compte, jamais du formulaire). */
export async function creerOffreAction(_precedent: EtatReservation, donnees: FormData): Promise<EtatReservation> {
  if (!(await offresOuvertes())) return { erreur: "Les offres sur créneau ne sont pas encore ouvertes." };
  const jours = donnees.getAll("jours").filter((j): j is string => typeof j === "string");
  const offre = construireOffre((nom) => texte(donnees, nom), jours);
  if (!offre.ok) return { erreur: offre.message };
  const r = await creerOffre(offre.corps);
  if (r.ok) {
    revalidatePath("/restaurant/reservations");
    return { succes: `Offre créée : ${r.donnees.libelle}.` };
  }
  if (r.genre === "connexion") redirect("/connexion?suite=/restaurant/reservations");
  return { erreur: r.message, incertain: r.genre === "incertain" };
}

export async function arreterOffreAction(_precedent: EtatReservation, donnees: FormData): Promise<EtatReservation> {
  const id = texte(donnees, "offreId");
  if (!REGEX_UUID.test(id)) return { erreur: "Offre introuvable." };
  const r = await arreterOffre(id);
  if (r.ok) {
    revalidatePath("/restaurant/reservations");
    return { succes: "L'offre est arrêtée : les réservations déjà faites avec elle restent valables." };
  }
  if (r.genre === "connexion") redirect("/connexion?suite=/restaurant/reservations");
  return { erreur: r.message, incertain: r.genre === "incertain" };
}

/** Saisie d'un appel ou d'un client de passage (carnet du jour). Le restaurant et l'opérateur viennent du jeton, côté API. */
export async function saisirCarnetAction(_precedent: EtatReservation, donnees: FormData): Promise<EtatReservation> {
  const champ = (nom: string) => texte(donnees, nom);
  const prepare = construireSaisie({ origine: champ("origine"), nom: champ("nom"), telephone: champ("telephone"), nbPersonnes: champ("nbPersonnes"), jour: champ("jour"), heure: champ("heure"), note: champ("note") });
  if (!prepare.ok) return { erreur: prepare.message };
  const r = await saisirCarnet(prepare.corps);
  if (r.ok) {
    revalidatePath("/restaurant/reservations");
    revalidatePath("/restaurant/reservations/carnet");
    return { succes: "Réservation notée dans le carnet." };
  }
  if (r.genre === "connexion") redirect("/entrer?suite=%2Frestaurant%2Freservations%2Fcarnet");
  return { erreur: r.message, incertain: r.genre === "incertain" };
}

const CHEMIN_PLAN = "/restaurant/reservations/plan";

/** Résultat commun des écritures du plan de salle : le site ne décide rien, il relaie le refus de l'API. */
async function ecrirePlan(appel: () => Promise<{ ok: true } | { ok: false; genre: string; message: string }>, succes: string): Promise<EtatReservation> {
  const r = await appel();
  if (r.ok) {
    revalidatePath(CHEMIN_PLAN);
    return { succes };
  }
  if (r.genre === "connexion") redirect(`/entrer?suite=${encodeURIComponent(CHEMIN_PLAN)}`);
  return { erreur: r.message, incertain: r.genre === "incertain" };
}

export async function creerTableAction(_precedent: EtatReservation, donnees: FormData): Promise<EtatReservation> {
  const corps = lireCorpsTable({ numero: texte(donnees, "numero"), places: Number(texte(donnees, "places")), zone: texte(donnees, "zone") || undefined });
  if (!corps.ok) return { erreur: corps.message };
  return ecrirePlan(() => creerTableSalle(corps.valeurs), "Table ajoutée.");
}

export async function modifierTableAction(_precedent: EtatReservation, donnees: FormData): Promise<EtatReservation> {
  const id = texte(donnees, "tableId");
  if (!REGEX_UUID.test(id)) return { erreur: "Table introuvable." };
  const brut: Record<string, unknown> = {};
  if (donnees.has("places")) brut.places = Number(texte(donnees, "places"));
  if (donnees.has("zone")) brut.zone = texte(donnees, "zone");
  if (donnees.has("active")) brut.active = texte(donnees, "active") === "oui";
  const corps = lireCorpsModificationTable(brut);
  if (!corps.ok) return { erreur: corps.message };
  return ecrirePlan(() => modifierTableSalle(id, corps.valeurs), "Table mise à jour.");
}

export async function affecterTablesAction(_precedent: EtatReservation, donnees: FormData): Promise<EtatReservation> {
  const id = texte(donnees, "reservationId");
  if (!REGEX_UUID.test(id)) return { erreur: "Réservation introuvable." };
  const corps = lireCorpsAffectation({ tableIds: donnees.getAll("tableIds").filter((v): v is string => typeof v === "string") });
  if (!corps.ok) return { erreur: corps.message };
  return ecrirePlan(() => affecterTablesSalle(id, corps.valeurs.tableIds), corps.valeurs.tableIds.length === 0 ? "Table retirée." : "Table attribuée.");
}

const CHEMIN_CLIENTS = "/restaurant/reservations/clients";

/** Note du restaurateur sur un client de son fichier (texte vide = supprimer la note). Le serveur vérifie que le client est bien dans CE fichier. */
export async function noterClientAction(_precedent: EtatReservation, donnees: FormData): Promise<EtatReservation> {
  const corps = lireCorpsNoteClient({ telephone: texte(donnees, "telephone"), note: texte(donnees, "note") });
  if (!corps.ok) return { erreur: corps.message };
  const r = await noterClientFichier(corps.valeurs.telephone, corps.valeurs.note);
  if (r.ok) {
    revalidatePath(CHEMIN_CLIENTS);
    return { succes: corps.valeurs.note === "" ? "Note supprimée." : "Note enregistrée." };
  }
  if (r.genre === "connexion") redirect(`/entrer?suite=${encodeURIComponent(CHEMIN_CLIENTS)}`);
  return { erreur: r.message, incertain: r.genre === "incertain" };
}
