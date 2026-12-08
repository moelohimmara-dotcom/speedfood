import { NextResponse } from "next/server";
import { creerClientServeur } from "@/lib/db/server";
import { origineValide } from "@/lib/push/session";
import { lireChoix, noterActivite } from "@/lib/suivi/service";

/**
 * Suivi d'activité en route légère : une action serveur re-chargeait la page entière et dépassait la limite de calcul du Worker (08/12/2026).
 * Exclue de proxy.ts : la session est vérifiée une seule fois, ici.
 */
const SANS_CACHE = { "Cache-Control": "no-store" };

async function utilisateurConnecte(): Promise<string | null> {
  const supabase = await creerClientServeur();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

/** Faut-il poser la question de l'accord ? `null` : visiteur (on redemandera après sa connexion). */
export async function GET() {
  const id = await utilisateurConnecte();
  const choix = id ? await lireChoix(id) : null;
  return NextResponse.json({ demander: id ? choix !== null && choix.activite === null : null }, { headers: SANS_CACHE });
}

export async function POST(request: Request) {
  if (!origineValide(request)) return new NextResponse(null, { status: 403, headers: SANS_CACHE });
  const activite = await request.json().catch(() => null);
  const id = await utilisateurConnecte();
  if (id && activite) await noterActivite(id, activite);
  return new NextResponse(null, { status: 204, headers: SANS_CACHE });
}
