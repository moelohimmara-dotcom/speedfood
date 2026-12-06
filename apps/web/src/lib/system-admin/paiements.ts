"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { estUuid } from "@/lib/commande/commun";
import { creerClientAdmin } from "@/lib/db/admin";
import { obtenirServicePaiement } from "@/lib/paiement/en-ligne/fabrique";
import { estOperateur } from "@/lib/paiement/en-ligne/types";
import { LIBELLE_MOYEN, validerRemboursementManuel, type SaisieRemboursementManuel } from "@/lib/paiement/en-ligne/remboursement-manuel";
import { verifierExecutionAutorisee, type ActionExecution } from "@/lib/paiement/en-ligne/remboursement-decision";
import { lireDecisionCourante, lireEspecesAutorise } from "@/lib/paiement/en-ligne/remboursement-lecture";
import { roleAPermission } from "./permissions";
import { journaliserActionSysteme } from "./audit";
import { verifierPermission } from "./contexte";

/**
 * Actions de l'exploitation sur les paiements en ligne. Voir/agir sur un paiement : `commande.support` (super administrateur et support) ;
 * réglages et comptes de versement : `parametres.editer` (super administrateur seul). Chaque action est journalisée, SANS numéro de compte
 * ni montant personnel dans le motif.
 */

export interface EtatActionPaiementAdmin {
  erreur?: string;
  succes?: string;
  /** Texte à afficher une seule fois (numéro révélé) ; jamais conservé côté serveur. */
  affichage?: string;
}

const db = () => creerClientAdmin() as unknown as SupabaseClient;

/**
 * Lot R2 : la décision humaine enregistrée AUTORISE l'étape suivante, elle ne l'exécute pas. Avant tout mouvement d'argent sur un paiement,
 * on relit côté serveur la décision courante et le réglage des espèces, puis on vérifie que l'action en est la suite. Le navigateur ne fournit
 * rien de tout cela. Une décision illisible fait REFUSER l'action (jamais d'argent déplacé sur une décision qu'on n'a pas pu lire).
 */
async function gardeDecision(paiementId: string, action: ActionExecution): Promise<{ erreur: string } | { decisionId: string | null }> {
  const { data: p } = await db().from("paiements").select("order_id").eq("id", paiementId).maybeSingle();
  const orderId = (p as { order_id?: string } | null)?.order_id;
  if (!orderId) return { erreur: "Paiement introuvable." };
  const [lecture, especesAutorise] = await Promise.all([lireDecisionCourante(orderId), lireEspecesAutorise()]);
  if (!lecture.ok) return { erreur: "La décision enregistrée n'a pas pu être lue. Rien n'a été modifié." };
  const d = lecture.decision;
  const r = verifierExecutionAutorisee({ decision: d ? { id: d.id, issue: d.issue, moyen: d.moyen, montantGnf: d.montantGnf } : null, action, especesAutorise });
  return r.ok ? { decisionId: r.decisionId } : { erreur: r.erreur };
}

/** Relance les versements d'un paiement libéré (compte absent ou vérifié depuis, panne du prestataire). */
export async function reprendreVersementsAction(paiementId: string): Promise<EtatActionPaiementAdmin> {
  const contexte = await verifierPermission("commande.support");
  if (!estUuid(paiementId)) return { erreur: "Paiement invalide." };
  try {
    const service = await obtenirServicePaiement();
    const r = await service.reprendreVersements(paiementId);
    if (!r.ok) return { erreur: "Ce paiement n'est pas libéré : aucun versement à reprendre." };
  } catch {
    return { erreur: "Le service de paiement n'est pas disponible (clés absentes ou prestataire en panne)." };
  }
  await journaliserActionSysteme(contexte, { action: "paiement.versements_repris", cibleType: "paiement", cibleId: paiementId });
  revalidatePath("/system/paiements");
  return { succes: "Versements relancés. Vérifiez leur état dans le tableau." };
}

/** Décision humaine sur un litige : rendre l'argent au client ou libérer vers le restaurant et le livreur. Le motif est obligatoire. */
export async function trancherLitigeAction(paiementId: string, litigeId: string, decision: string, motif: string): Promise<EtatActionPaiementAdmin> {
  const contexte = await verifierPermission("commande.support");
  if (!estUuid(paiementId) || !estUuid(litigeId) || (decision !== "rembourser" && decision !== "liberer" && decision !== "rembourser_manuel")) return { erreur: "Demande invalide." };
  const motifNet = motif.trim();
  if (motifNet.length < 5) return { erreur: "Indiquez le motif de la décision (5 caractères au moins)." };
  if (decision === "rembourser_manuel") return { erreur: "Pour un remboursement fait à la main, utilisez « Remboursé à la main » : le moyen et la référence sont obligatoires." };
  const garde = await gardeDecision(paiementId, decision === "liberer" ? { type: "liberer" } : { type: "rembourser_prestataire" });
  if ("erreur" in garde) return { erreur: garde.erreur };
  try {
    const service = await obtenirServicePaiement();
    const r = await service.trancherLitige({ paiementId, litigeId, decision, motif: motifNet });
    if (!r.ok) {
      const messages = {
        introuvable: "Paiement introuvable.",
        litige_clos: "Ce litige est déjà clos.",
        deja_verse: "L'argent est déjà versé aux bénéficiaires : le remboursement automatique est impossible, traitez-le à la main avec eux.",
        echec: "La décision n'a pas pu être appliquée (état du paiement, prestataire ou comptes de versement). Rien n'a été modifié.",
      } as const;
      return { erreur: messages[r.raison] };
    }
  } catch {
    return { erreur: "Le service de paiement n'est pas disponible (clés absentes ou prestataire en panne)." };
  }
  await journaliserActionSysteme(contexte, { action: "paiement.litige_tranche", cibleType: "litige_paiement", cibleId: litigeId, motif: `${decision} : ${motifNet.slice(0, 200)}` });
  revalidatePath("/system/paiements");
  return { succes: decision === "liberer" ? "Paiement libéré, litige clos." : "Client remboursé, litige clos." };
}

/**
 * Remboursement du client fait À LA MAIN (le prestataire ne sait pas rembourser) : Orange Money ou MTN MoMo (référence de la transaction obligatoire),
 * ou espèces en dernier recours (réservées au super administrateur, avec le nom de la personne qui a reçu l'argent et un motif détaillé).
 * Le paiement passe à « remboursé » et le litige est clos par le service ; la trace du moyen est gardée à part et le tout est journalisé.
 */
export async function rembourserALaMainAction(paiementId: string, litigeId: string, saisie: SaisieRemboursementManuel): Promise<EtatActionPaiementAdmin> {
  const contexte = await verifierPermission("commande.support");
  if (!estUuid(paiementId) || !estUuid(litigeId)) return { erreur: "Demande invalide." };
  const v = validerRemboursementManuel(saisie);
  if (!v.ok) return { erreur: v.erreur };
  const { moyen, reference, recuPar, motif } = v.valeur;
  if (moyen === "especes" && !roleAPermission(contexte.role, "parametres.editer")) {
    return { erreur: "Un remboursement en espèces engage de l'argent : il est réservé au propriétaire. Utilisez Orange Money ou MTN MoMo, ou demandez-lui." };
  }
  const { data: paiement } = await db().from("paiements").select("total_gnf").eq("id", paiementId).maybeSingle();
  const montant = Number((paiement as { total_gnf?: number } | null)?.total_gnf ?? 0);
  if (!paiement || !(montant > 0)) return { erreur: "Paiement introuvable." };
  const garde = await gardeDecision(paiementId, { type: "rembourser_manuel", moyenManuel: moyen });
  if ("erreur" in garde) return { erreur: garde.erreur };
  try {
    const service = await obtenirServicePaiement();
    const r = await service.trancherLitige({ paiementId, litigeId, decision: "rembourser_manuel", motif });
    if (!r.ok) {
      const messages = {
        introuvable: "Paiement introuvable.",
        litige_clos: "Ce litige est déjà clos.",
        deja_verse: "L'argent est déjà versé aux bénéficiaires : le remboursement du client se traite avec eux, hors de cet écran.",
        echec: "Le remboursement n'a pas pu être enregistré (état du paiement). Rien n'a été modifié.",
      } as const;
      return { erreur: messages[r.raison] };
    }
  } catch {
    return { erreur: "Le service de paiement n'est pas disponible. Rien n'a été modifié." };
  }
  const { error } = await db().from("remboursements_manuels").insert({
    paiement_id: paiementId,
    litige_id: litigeId,
    moyen,
    montant_gnf: montant,
    reference,
    recu_par: recuPar,
    motif,
    effectue_par: contexte.utilisateurId,
    // Lien avec la décision qui autorisait ce remboursement (absent si aucune décision n'avait été enregistrée).
    ...(garde.decisionId ? { decision_id: garde.decisionId } : {}),
  });
  // Le journal d'audit garde le moyen et la référence (jamais le nom du receveur) même si la table de trace est indisponible.
  await journaliserActionSysteme(contexte, {
    action: "paiement.rembourse_a_la_main",
    cibleType: "litige_paiement",
    cibleId: litigeId,
    motif: `${LIBELLE_MOYEN[moyen]}${reference ? ` · réf. ${reference}` : ""} : ${motif.slice(0, 160)}`,
  });
  revalidatePath("/system/paiements");
  if (error) {
    return { erreur: `Le client est marqué remboursé, mais le détail n'a pas pu être conservé. Notez-le : ${LIBELLE_MOYEN[moyen]}${reference ? `, référence ${reference}` : ""}.` };
  }
  return { succes: `Remboursement enregistré (${LIBELLE_MOYEN[moyen]}). Le litige est clos.` };
}

/**
 * Versement fait à la main par le super administrateur depuis le compte du prestataire (versement automatique non disponible) : on
 * l'enregistre avec sa référence. Réservé à `parametres.editer`, car il engage de l'argent.
 */
export async function marquerVersementEffectueAction(versementId: string, reference: string): Promise<EtatActionPaiementAdmin> {
  const contexte = await verifierPermission("parametres.editer");
  if (!estUuid(versementId)) return { erreur: "Versement invalide." };
  const ref = reference.trim();
  if (ref.length < 4 || ref.length > 80) return { erreur: "Indiquez la référence du transfert (4 à 80 caractères)." };
  try {
    const service = await obtenirServicePaiement();
    const r = await service.confirmerVersementManuel(versementId, ref);
    if (!r.ok) {
      const messages = { introuvable: "Versement introuvable.", deja_traite: "Ce versement est déjà traité.", paiement_non_libere: "Le paiement n'est pas libéré." } as const;
      return { erreur: messages[r.raison] };
    }
  } catch {
    return { erreur: "Le service de paiement n'est pas disponible." };
  }
  await journaliserActionSysteme(contexte, { action: "paiement.versement_manuel", cibleType: "paiement_versement", cibleId: versementId, motif: `référence ${ref.slice(0, 40)}` });
  revalidatePath("/system/paiements");
  return { succes: "Versement enregistré." };
}

/** Affiche une fois le numéro du bénéficiaire d'un versement manuel (action journalisée, sans le numéro dans le journal). */
export async function revelerNumeroVersementAction(versementId: string): Promise<EtatActionPaiementAdmin> {
  const contexte = await verifierPermission("parametres.editer");
  if (!estUuid(versementId)) return { erreur: "Versement invalide." };
  const { data: v } = await db().from("paiement_versements").select("restaurant_id, livreur_id, etat, montant_gnf").eq("id", versementId).maybeSingle();
  if (!v || (v.etat !== "a_verser" && v.etat !== "echoue")) return { erreur: "Ce versement n'est plus à faire." };
  const colonne = v.restaurant_id ? "restaurant_id" : "livreur_id";
  const proprietaire = (v.restaurant_id ?? v.livreur_id) as string | null;
  if (!proprietaire) return { erreur: "Bénéficiaire introuvable." };
  const { data: compte } = await db().from("comptes_versement").select("operateur, numero, titulaire_nom, verifie_le").eq(colonne, proprietaire).eq("actif", true).maybeSingle();
  if (!compte) return { erreur: "Aucun compte de versement enregistré pour ce bénéficiaire." };
  if (!compte.verifie_le) return { erreur: "Le compte n'est pas encore vérifié : vérifiez-le avant de verser." };
  await journaliserActionSysteme(contexte, { action: "paiement.numero_revele", cibleType: "paiement_versement", cibleId: versementId });
  const operateur = compte.operateur === "orange_money" ? "Orange Money" : "MTN MoMo";
  return { affichage: `${operateur} · ${String(compte.numero)} · ${String(compte.titulaire_nom ?? "titulaire non renseigné")} · ${Number(v.montant_gnf).toLocaleString("fr-FR")} GNF` };
}

function entier(valeur: FormDataEntryValue | null, min: number, max: number): number | null {
  const n = Number(String(valeur ?? "").replace(/\s/g, ""));
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/** Réglages du paiement en ligne. Le réel (Chap Chap) ne s'allume que clés du prestataire configurées sur le serveur et valeurs validées. */
export async function enregistrerReglagesPaiementAction(_etat: EtatActionPaiementAdmin, formulaire: FormData): Promise<EtatActionPaiementAdmin> {
  const contexte = await verifierPermission("parametres.editer");
  const fournisseur = formulaire.get("fournisseur") === "chapchap" ? "chapchap" : "simulation";
  const actif = formulaire.get("actif") === "on";
  const demo = formulaire.get("demo") === "on";
  const valeurs = {
    frais_mobile_permille_orange: entier(formulaire.get("fraisOrange"), 0, 100),
    frais_mobile_permille_mtn: entier(formulaire.get("fraisMtn"), 0, 100),
    frais_speedfood_commande_gnf: entier(formulaire.get("fraisSpeedfood"), 0, 100_000),
    commission_speedfood_permille: entier(formulaire.get("commissionPermille"), 0, 1000),
    commission_reduction_excellent_permille: entier(formulaire.get("commissionReductionExcellent"), 0, 1000),
    frais_versement_gnf: entier(formulaire.get("fraisVersement"), 0, 100_000),
    frais_mobile_fixe_gnf: entier(formulaire.get("fraisMobileFixe"), 0, 100_000),
    delai_expiration_minutes: entier(formulaire.get("delai"), 1, 120),
    plafond_paiement_gnf: entier(formulaire.get("plafond"), 1_000, 10_000_000),
    plafond_remboursement_auto_permille: entier(formulaire.get("plafondRemboursement"), 0, 1000),
    seuil_litige_humain_gnf: entier(formulaire.get("seuilLitige"), 0, 10_000_000),
  };
  // Délai après un changement de numéro de versement (lot C1) : champ présent seulement une fois la migration appliquée.
  const blocageBrut = formulaire.get("blocageChangementCompte");
  const blocage = blocageBrut === null ? undefined : entier(blocageBrut, 0, 720);
  if (blocage === null) return { erreur: "Le délai après un changement de numéro doit être compris entre 0 et 720 heures." };
  if (Object.values(valeurs).some((v) => v === null)) return { erreur: "Une valeur est vide ou hors limites. Les taux sont en pour-mille (15 = 1,5 %), les montants en GNF entiers." };

  if (demo && (process.env.PAIEMENT_SIMULATION_CLE ?? "").length < 16) return { erreur: "La clé de la démonstration (PAIEMENT_SIMULATION_CLE) n'est pas configurée sur le serveur : la démo de paiement ne peut pas être allumée." };
  if (actif && fournisseur === "simulation" && (process.env.PAIEMENT_SIMULATION_CLE ?? "").length < 16) return { erreur: "La clé de la démonstration (PAIEMENT_SIMULATION_CLE) n'est pas configurée sur le serveur : activation impossible." };

  const valide = formulaire.get("valide") === "on";
  if (actif && fournisseur === "chapchap") {
    if ((process.env.CHAPCHAP_CLE_API ?? "").length < 8 || (process.env.CHAPCHAP_CLE_SIGNATURE ?? "").length < 8) return { erreur: "Les clés Chap Chap Pay ne sont pas configurées sur le serveur (CHAPCHAP_CLE_API et CHAPCHAP_CLE_SIGNATURE) : activation impossible." };
    if (!valide) return { erreur: "Cochez « Ces valeurs sont les valeurs réelles, validées » pour activer le paiement réel." };
  }
  const { error } = await db()
    .from("parametres_paiement")
    .update({ ...valeurs, ...(blocage !== undefined ? { blocage_changement_compte_heures: blocage } : {}), fournisseur, paiement_en_ligne_actif: actif, demo_paiement_actif: demo, valeurs_validees_le: valide ? new Date().toISOString() : null, mis_a_jour_le: new Date().toISOString() })
    .eq("id", true);
  if (error) return { erreur: "Les réglages n'ont pas pu être enregistrés." };
  await journaliserActionSysteme(contexte, {
    action: "paiement.reglages_modifies",
    cibleType: "parametres_paiement",
    cibleId: "global",
    motif: `interrupteur ${actif ? "allumé" : "éteint"}, démo de paiement ${demo ? "allumée" : "éteinte"}, fournisseur ${fournisseur}, commission ${valeurs.frais_speedfood_commande_gnf} GNF + ${valeurs.commission_speedfood_permille} pour-mille du repas, réduction excellent ${valeurs.commission_reduction_excellent_permille} pour-mille${blocage !== undefined ? `, blocage après changement de numéro ${blocage} h` : ""}, valeurs ${valide ? "validées" : "de simulation"}`,
  });
  revalidatePath("/system/paiements");
  return { succes: "Réglages enregistrés." };
}

const FORME_NUMERO = /^\+?[0-9]{8,15}$/;

/** Enregistre (ou remplace) le compte de versement d'un restaurant ou d'un livreur. Le compte n'est utilisé qu'après vérification. */
export async function enregistrerCompteVersementAction(_etat: EtatActionPaiementAdmin, formulaire: FormData): Promise<EtatActionPaiementAdmin> {
  const contexte = await verifierPermission("parametres.editer");
  const type = formulaire.get("type");
  const id = String(formulaire.get("id") ?? "");
  const operateur = String(formulaire.get("operateur") ?? "");
  const numero = String(formulaire.get("numero") ?? "").replace(/[\s.-]/g, "");
  const titulaire = String(formulaire.get("titulaire") ?? "").trim();
  if ((type !== "restaurant" && type !== "livreur") || !estUuid(id) || !estOperateur(operateur)) return { erreur: "Demande invalide." };
  if (!FORME_NUMERO.test(numero)) return { erreur: "Numéro invalide : 8 à 15 chiffres, avec ou sans le « + » de l'indicatif." };
  if (titulaire.length < 2 || titulaire.length > 80) return { erreur: "Indiquez le nom du titulaire du compte (2 à 80 caractères)." };

  const colonne = type === "restaurant" ? "restaurant_id" : "livreur_id";
  // Un seul compte actif : l'ancien est désactivé (jamais supprimé, pour garder la trace des versements passés).
  await db().from("comptes_versement").update({ actif: false }).eq(colonne, id).eq("actif", true);
  const { error } = await db()
    .from("comptes_versement")
    .insert({ proprietaire_type: type, [colonne]: id, operateur, numero, titulaire_nom: titulaire });
  if (error) return { erreur: "Le compte n'a pas pu être enregistré." };
  await journaliserActionSysteme(contexte, { action: "paiement.compte_enregistre", cibleType: type, cibleId: id, motif: `opérateur ${operateur}, à vérifier` });
  revalidatePath("/system/paiements/comptes");
  return { succes: "Compte enregistré. Il ne recevra de versement qu'après vérification." };
}

/** Marque le compte actif comme vérifié : le titulaire a été confirmé hors de l'application (appel, pièce, test de transfert). */
export async function verifierCompteVersementAction(type: string, id: string): Promise<EtatActionPaiementAdmin> {
  const contexte = await verifierPermission("parametres.editer");
  if ((type !== "restaurant" && type !== "livreur") || !estUuid(id)) return { erreur: "Demande invalide." };
  const colonne = type === "restaurant" ? "restaurant_id" : "livreur_id";
  const { data } = await db().from("comptes_versement").update({ verifie_le: new Date().toISOString() }).eq(colonne, id).eq("actif", true).is("verifie_le", null).select("id");
  if (!data || data.length === 0) return { erreur: "Aucun compte à vérifier pour ce bénéficiaire." };
  await journaliserActionSysteme(contexte, { action: "paiement.compte_verifie", cibleType: type, cibleId: id });
  revalidatePath("/system/paiements/comptes");
  return { succes: "Compte vérifié." };
}
