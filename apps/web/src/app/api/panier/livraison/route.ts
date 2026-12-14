import { NextResponse } from "next/server";
import { fonctionnaliteAllumee } from "@/lib/fonctionnalites/lire";
import { estimerLivraison } from "@/lib/livraison/lecture";

/**
 * Frais de livraison du panier vers un quartier, pour le compteur de budget : même calcul qu'à la commande. Lecture seule, sans compte ni position.
 * Route légère exclue de proxy.ts (limite de calcul du Worker).
 */
export const dynamic = "force-dynamic";
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SANS_LIVRAISON = ["pas_de_livraison", "zone_non_desservie", "hors_rayon"];

export async function GET(request: Request): Promise<NextResponse> {
  const p = new URL(request.url).searchParams;
  const restaurant = p.get("restaurantId") ?? "";
  const quartier = p.get("quartierId") ?? "";
  const sousTotal = Number(p.get("sousTotal"));
  if (!ID.test(restaurant) || !ID.test(quartier) || !Number.isInteger(sousTotal) || sousTotal < 0 || sousTotal > 100_000_000) {
    return NextResponse.json({ statut: "inconnu" }, { status: 400 });
  }
  if (!(await fonctionnaliteAllumee("commande_en_ligne"))) return NextResponse.json({ statut: "aucune" });
  try {
    const e = await estimerLivraison(restaurant, { quartierId: quartier }, sousTotal);
    if (e.statut === "ok") return NextResponse.json({ statut: "ok", fraisGnf: e.fraisGnf }, { headers: { "cache-control": "private, max-age=60" } });
    return NextResponse.json({ statut: e.statut === "erreur" && SANS_LIVRAISON.includes(e.code) ? "aucune" : "inconnu" });
  } catch {
    return NextResponse.json({ statut: "inconnu" });
  }
}
