import { NextResponse } from "next/server";
import { creerClientAdmin } from "@/lib/db/admin";
import { expirerAcomptes, secretEntretienValide } from "@/lib/reservation/acomptes-entretien";

/**
 * Expiration des acomptes de réservation, appelée par la tâche planifiée du Worker (`scheduled` dans worker-entree.js, toutes les 5 minutes) avec le
 * même secret que l'entretien du paiement. Sans secret configuré, la route n'existe pas (404). Tourne aussi interrupteur `acompte_reservation` coupé :
 * un acompte déjà attendu doit pouvoir expirer. Ne renvoie qu'un compteur.
 */
export async function POST(request: Request) {
  const attendu = process.env.PAIEMENT_ENTRETIEN_SECRET ?? "";
  if (!secretEntretienValide(request.headers.get("x-entretien-secret"), attendu)) return new NextResponse(null, { status: 404 });
  try {
    const liberees = await expirerAcomptes(creerClientAdmin());
    return NextResponse.json({ liberees });
  } catch {
    console.error("acomptes_expiration_echec");
    return NextResponse.json({ erreur: "Expiration impossible." }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
