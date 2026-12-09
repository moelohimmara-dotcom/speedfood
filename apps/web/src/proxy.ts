import { optionsCookieSession } from "@/lib/db/cookies";
import { PAGE_INDISPONIBLE_HTML, sessionIndisponible } from "@/lib/auth/session-indisponible";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Corps minimal d'une 404 servie par le proxy pour /system (copie de la page introuvable). */
const PAGE_INTROUVABLE_HTML = `<!doctype html>
<html lang="fr">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Page introuvable</title></head>
  <body style="font-family: system-ui, sans-serif; text-align: center; padding: 4rem 1rem;">
    <h1>Page introuvable</h1>
    <p>Cette page n&apos;existe pas.</p>
  </body>
</html>`;

/**
 * Rafraîchit la session Supabase à chaque requête (pattern officiel @supabase/ssr),
 * redirige vers /connexion si personne n'est connecté sur /restaurant/*, et
 * refuse les visiteurs sans session sur /system (CMS système, bloc 8a).
 *
 * Ce fichier s'appelle `proxy.ts` (pas `middleware.ts`, déprécié depuis Next.js 16 —
 * voir node_modules/next/dist/docs/.../file-conventions/proxy.md). Par prudence,
 * l'authentification n'est PAS vérifiée uniquement ici : chaque page sous
 * /restaurant refait aussi son propre contrôle (src/app/restaurant/**) et chaque
 * page sous /system via src/lib/system-admin/contexte.ts, comme recommandé par la
 * documentation officielle ("Always verify authentication and authorization
 * inside each Server Function rather than relying on Proxy alone").
 */
export async function proxy(request: NextRequest) {
  let reponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !cle) {
    return reponse;
  }

  // Visiteur sans cookie de session (la grande majorité des pages vues) : ni client d'authentification ni appel, il n'y a rien à vérifier ni à
  // rafraîchir. Chaque requête coûte du calcul au Worker (revue de charge du 19 octobre 2026) : ce chemin rapide l'économise. Le motif est celui de
  // `lireVueFiche` ; un cookie de session partiel ou expiré passe, lui, par le chemin complet ci-dessous.
  const aUneSession = request.cookies.getAll().some((c) => /^sb-.+-auth-token/.test(c.name));
  const supabase = aUneSession ? creerClientProxy() : null;

  function creerClientProxy() {
    return createServerClient(url as string, cle as string, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesASetter) {
          for (const { name, value } of cookiesASetter) {
            request.cookies.set(name, value);
          }
          reponse = NextResponse.next({ request });
          for (const { name, value, options } of cookiesASetter) {
            reponse.cookies.set(name, value, optionsCookieSession(options));
          }
        },
      },
    });
  }

  const lecture = supabase ? await supabase.auth.getUser() : null;
  const user = lecture?.data.user ?? null;
  // ADM-02 : le service d'authentification n'a pas répondu (et non « pas de session ») : on ne fait pas croire à une déconnexion.
  const verificationImpossible = !user && sessionIndisponible(lecture?.error);

  // "/restaurant/..." et "/restaurant" exact = console protégée ; "/restaurants/..."
  // = fiches publiques du catalogue, qui doivent rester accessibles sans compte.
  const cheminProtege =
    request.nextUrl.pathname === "/restaurant" ||
    request.nextUrl.pathname.startsWith("/restaurant/") ||
    request.nextUrl.pathname === "/livreur";

  const cheminCompte = request.nextUrl.pathname === "/compte" || request.nextUrl.pathname.startsWith("/compte/");
  if (verificationImpossible && (cheminProtege || cheminCompte || request.nextUrl.pathname === "/system" || request.nextUrl.pathname.startsWith("/system/"))) {
    return new NextResponse(PAGE_INDISPONIBLE_HTML, {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8", "Retry-After": "30", "Cache-Control": "no-store" },
    });
  }

  if (!user && cheminProtege) {
    const urlConnexion = request.nextUrl.clone();
    urlConnexion.pathname = "/connexion";
    urlConnexion.searchParams.set("suite", request.nextUrl.pathname);
    return NextResponse.redirect(urlConnexion);
  }

  // "/system/..." et "/system" exact = CMS système (bloc 8a, ADR-010). Un
  // visiteur sans session reçoit une 404 identique à une URL inexistante :
  // aucune redirection vers /connexion qui révélerait l'existence du CMS.
  // Le rôle système lui-même n'est PAS vérifié ici (pas de requête en plus) :
  // chaque page /system le refait via src/lib/system-admin/contexte.ts.
  const cheminSysteme =
    request.nextUrl.pathname === "/system" ||
    request.nextUrl.pathname.startsWith("/system/");

  if (!user && cheminSysteme) {
    return new NextResponse(PAGE_INTROUVABLE_HTML, {
      status: 404,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  // Double authentification (facultative mais, une fois activée, EXIGÉE) : un compte qui a un
  // facteur confirmé ne peut pas utiliser les consoles avec une session au seul mot de passe
  // (niveau aal1). Il est renvoyé saisir son code. Les comptes sans double authentification
  // ne sont pas touchés. La même règle est appliquée côté base (migration
  // double_authentification_aal2) pour les appels directs à l'API.
  if (supabase && user && (cheminProtege || cheminSysteme)) {
    const { data: niveau } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (niveau && niveau.nextLevel === "aal2" && niveau.currentLevel !== "aal2") {
      const urlVerification = request.nextUrl.clone();
      urlVerification.pathname = "/connexion/verification";
      urlVerification.search = "";
      urlVerification.searchParams.set("suite", request.nextUrl.pathname);
      return NextResponse.redirect(urlVerification);
    }
  }

  // Questions de sécurité (facultatives) : même principe, pour les comptes qui les ont activées et sans application
  // d'authentification. Une page ne s'affiche pas tant que la session n'a pas répondu ; chaque page et chaque action
  // serveur le revérifient (src/lib/auth/contexte.ts et src/lib/system-admin/contexte.ts).
  if (supabase && user && (cheminProtege || cheminSysteme)) {
    const { data: etatQuestions, error: erreurQuestions } = await supabase.rpc("fn_questions_etat");
    const requise = !erreurQuestions
      ? (etatQuestions as { requise?: boolean } | null)?.requise === true
      : erreurQuestions.code !== "PGRST202" && erreurQuestions.code !== "42883";
    if (requise) {
      const urlQuestions = request.nextUrl.clone();
      urlQuestions.pathname = "/connexion/questions";
      urlQuestions.search = "";
      urlQuestions.searchParams.set("suite", request.nextUrl.pathname);
      return NextResponse.redirect(urlQuestions);
    }
  }

  return reponse;
}

export const config = {
  matcher: ["/((?!api/activite|api/panier/livraison|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
