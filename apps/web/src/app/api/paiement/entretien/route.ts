import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ErreurPasserelle } from "@/lib/paiement/en-ligne/fournisseur";
import { obtenirServicePaiement } from "@/lib/paiement/en-ligne/fabrique";
import type { NomFournisseur } from "@/lib/paiement/en-ligne/fournisseur";

const FOURNISSEURS: readonly NomFournisseur[] = ["simulation", "chapchap"];

/**
 * Entretien périodique du paiement en ligne, appelé par la tâche planifiée du Worker (`scheduled` dans worker-entree.js, toutes les 5
 * minutes) : expire les paiements restés en attente, relance les versements à faire ou en échec. Il traite aussi les paiements déjà
 * ouverts quand l'interrupteur est éteint (de l'argent peut être en route).
 *
 * Authentification : secret partagé `PAIEMENT_ENTRETIEN_SECRET` (secret du Worker, 16 caractères au moins) dans l'en-tête
 * `x-entretien-secret`. Sans secret configuré, la route n'existe pas (404). Rien ici n'est lisible par un visiteur.
 */
function secretValide(recu: string | null, attendu: string): boolean {
  if (!recu) return false;
  const a = Buffer.from(recu);
  const b = Buffer.from(attendu);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const attendu = process.env.PAIEMENT_ENTRETIEN_SECRET ?? "";
  if (attendu.length < 16) return new NextResponse(null, { status: 404 });
  if (!secretValide(request.headers.get("x-entretien-secret"), attendu)) return new NextResponse(null, { status: 404 });

  // Chaque passerelle n'entretient que SES paiements : on passe sur les deux, quel que soit le fournisseur des réglages (les démos passent
  // toujours par la simulation, et d'anciens paiements peuvent rester chez l'autre fournisseur). La simulation sans clé est sautée ; Chap Chap
  // sans clés passe quand même (l'expiration ne touche que la base) et ne bloque pas l'autre.
  // sans bloquer l'autre.
  const total = { expires: 0, reprises: 0 };
  let echec = false;
  for (const fournisseur of FOURNISSEURS) {
    try {
      const service = await obtenirServicePaiement(fournisseur);
      const r = await service.entretien();
      total.expires += r.expires;
      total.reprises += r.reprises;
    } catch (erreur) {
      if (erreur instanceof ErreurPasserelle && erreur.code === "non_configuree") continue;
      console.error("paiement_entretien_echec", fournisseur);
      echec = true;
    }
  }
  if (echec) return NextResponse.json({ ...total, erreur: "Entretien incomplet." }, { status: 500 });
  return NextResponse.json(total);
}
