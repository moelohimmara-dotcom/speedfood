"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { estUuid } from "@/lib/commande/commun";
import { creerClientAdmin } from "@/lib/db/admin";
import { validerReferenceRemboursement } from "@/lib/reservation/acomptes";
import { journaliserActionSysteme } from "./audit";
import { verifierPermission } from "./contexte";

/**
 * Remboursement d'un acompte de réservation fait À LA MAIN (lot 7b) : Speedfood rend l'argent par mobile money hors de l'application, puis l'enregistre ici avec la
 * référence du transfert. Rien ne bouge d'argent depuis cet écran. `commande.support` ; chaque action est journalisée, sans nom, téléphone ni montant dans le motif.
 */

export interface EtatActionAcompteAdmin {
  erreur?: string;
  succes?: string;
  /** Texte à afficher une seule fois (contact révélé) ; jamais conservé côté serveur. */
  affichage?: string;
}

const db = () => creerClientAdmin() as unknown as SupabaseClient;
type Objet = Record<string, unknown>;

const REFUS: Record<string, string> = {
  INTROUVABLE: "Acompte introuvable.",
  ETAT: "Cet acompte n'est plus à rembourser : il a peut-être déjà été traité. Actualisez la page.",
  REFERENCE: "Indiquez la référence du transfert : 3 à 80 caractères, sur une seule ligne.",
};

export async function enregistrerRemboursementAcompteAction(reservationId: string, reference: string): Promise<EtatActionAcompteAdmin> {
  const contexte = await verifierPermission("commande.support");
  if (!estUuid(reservationId)) return { erreur: "Demande invalide." };
  const ref = validerReferenceRemboursement(reference);
  if (!ref.ok) return { erreur: ref.erreur };
  const { data, error } = await db().rpc("fn_acompte_enregistrer_remboursement", {
    p_reservation_id: reservationId,
    p_operateur: contexte.utilisateurId,
    p_moyen: "mobile_money_manuel",
    p_reference: ref.valeur,
  });
  const r = data as Objet | null;
  if (error || !r) return { erreur: "Le remboursement n'a pas pu être enregistré. Rien n'a été modifié." };
  if (r.etat !== "ok") return { erreur: REFUS[String(r.code)] ?? "Le remboursement n'a pas pu être enregistré. Rien n'a été modifié." };
  await journaliserActionSysteme(contexte, { action: "acompte.rembourse_a_la_main", cibleType: "reservation_acompte", cibleId: reservationId, motif: `mobile money, référence ${ref.valeur.slice(0, 40)}` });
  revalidatePath("/system/paiements/acomptes");
  return { succes: "Remboursement enregistré." };
}

/** Affiche une fois le nom et le téléphone du client d'un acompte à rembourser. Permission `coordonees.voir` ; l'action est journalisée, sans les coordonnées dans le journal. */
export async function revelerContactAcompteAction(reservationId: string): Promise<EtatActionAcompteAdmin> {
  const contexte = await verifierPermission("coordonees.voir");
  if (!estUuid(reservationId)) return { erreur: "Demande invalide." };
  const { data, error } = await db().rpc("fn_acompte_contact", { p_reservation_id: reservationId });
  const r = data as Objet | null;
  if (error || !r) return { erreur: "Le contact n'a pas pu être lu." };
  if (r.etat !== "ok") return { erreur: REFUS[String(r.code)] ?? "Le contact n'a pas pu être lu." };
  await journaliserActionSysteme(contexte, { action: "acompte.contact_affiche", cibleType: "reservation_acompte", cibleId: reservationId });
  if (r.coordonnees_effacees === true || typeof r.telephone !== "string") {
    return { affichage: "Coordonnées effacées : la réservation est anonymisée, le client n'est plus joignable par ce biais." };
  }
  return { affichage: `${String(r.nom_client ?? "Client")} · ${r.telephone}` };
}
