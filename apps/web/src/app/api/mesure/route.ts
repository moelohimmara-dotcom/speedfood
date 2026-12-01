import { NextResponse } from "next/server";
import { ErreurMetier } from "@/lib/contracts/erreurs";
import { limiterMesure } from "@/lib/securite/limitation-debit";
import { origineValide } from "@/lib/push/session";
import { noterMesures, validerLot } from "@/lib/decouverte/apprentissage";

/**
 * Lot 3 de la recherche (01/12/2026) : reçoit des compteurs ANONYMES (rubrique, bras, affiché ou touché) envoyés par le navigateur.
 * Aucune donnée personnelle n'est lue ni gardée : ni compte, ni adresse IP (elle ne sert qu'au limiteur de débit, en mémoire). Réponse vide.
 */
const SANS_CACHE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!origineValide(request)) return new NextResponse(null, { status: 403, headers: SANS_CACHE });
  let corps: unknown;
  try {
    corps = JSON.parse(await request.text());
  } catch {
    return new NextResponse(null, { status: 400, headers: SANS_CACHE });
  }
  const lignes = validerLot(corps);
  if (!lignes) return new NextResponse(null, { status: 400, headers: SANS_CACHE });
  try {
    await limiterMesure();
  } catch (erreur) {
    return new NextResponse(null, { status: erreur instanceof ErreurMetier && erreur.code === "TROP_DE_REQUETES" ? 429 : 503, headers: SANS_CACHE });
  }
  await noterMesures(lignes);
  return new NextResponse(null, { status: 204, headers: SANS_CACHE });
}
