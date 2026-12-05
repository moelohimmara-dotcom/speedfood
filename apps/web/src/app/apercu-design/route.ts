import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_APERCU_DESIGN } from "@/lib/fonctionnalites/design";

// Aperçu du nouveau design : `?etat=1` le demande, `?etat=0` le retire. Le cookie seul ne suffit pas : il ne sert qu'à un super administrateur
// connecté (voir nouveauDesignActif). Retour sur la page de démonstration ou l'accueil.
export function GET(requete: NextRequest) {
  const actif = requete.nextUrl.searchParams.get("etat") === "1";
  const reponse = NextResponse.redirect(new URL(actif ? "/design-speedfood" : "/", requete.url));
  if (actif) reponse.cookies.set(COOKIE_APERCU_DESIGN, "1", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
  else reponse.cookies.delete(COOKIE_APERCU_DESIGN);
  return reponse;
}
