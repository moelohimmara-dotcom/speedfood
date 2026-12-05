import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PaiementEnLigneSuivi } from "@/lib/contracts/commande";
import { estEtatPaiement, estOperateur } from "./types";

/**
 * Ce que le client voit du paiement en ligne de sa commande (page de suivi). Deux lectures légères, et seulement quand le paiement est
 * ouvert : réglages (interrupteur, fournisseur) et ligne de paiement. Aucun montant interne (frais, répartition) n'en sort.
 */
export async function lirePaiementEnLigneSuivi(db: SupabaseClient, orderId: string, paiementOuvert: boolean, estTest = false): Promise<PaiementEnLigneSuivi> {
  const inactif: PaiementEnLigneSuivi = { disponible: false, simulation: false, demo: false, etat: null, operateur: null, totalGnf: null };
  if (!paiementOuvert) return inactif;
  const [{ data: reglages }, { data: p }] = await Promise.all([
    db.from("parametres_paiement").select("*").maybeSingle(),
    db.from("paiements").select("etat, operateur, total_gnf, fournisseur, demonstration").eq("order_id", orderId).maybeSingle(),
  ]);
  // Démo : vrai paiement éteint, interrupteur de démonstration allumé, commande de test seulement.
  const demo = reglages?.paiement_en_ligne_actif !== true && reglages?.demo_paiement_actif === true && estTest;
  const actif = reglages?.paiement_en_ligne_actif === true || demo;
  const etat = p && estEtatPaiement(p.etat) ? p.etat : null;
  // Un paiement déjà ouvert reste affiché même si l'interrupteur s'éteint entre-temps (le client doit voir où il en est).
  if (!actif && !etat) return inactif;
  return {
    disponible: actif,
    // La démonstration passe toujours par la simulation : elle ne prélève jamais d'argent (décision du 05/12/2026).
    simulation: p ? p.fournisseur !== "chapchap" : demo || reglages?.fournisseur !== "chapchap",
    demo: p ? p.demonstration === true : demo,
    etat,
    operateur: p && estOperateur(p.operateur) ? p.operateur : null,
    totalGnf: p ? Number(p.total_gnf) : null,
  };
}
