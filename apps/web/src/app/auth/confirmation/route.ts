import { NextResponse } from "next/server";
import { estCheminInterneSur } from "@/lib/auth/redirection";
import { CHEMIN_NOUVEAU_MOT_DE_PASSE, NOM_COOKIE_RECUPERATION, optionsCookieRecuperation } from "@/lib/auth/marque-recuperation";
import { creerClientServeur } from "@/lib/db/server";

/**
 * Arrivée depuis le lien d'un e-mail d'authentification (réinitialisation du mot de passe) :
 * échange le code à usage unique contre une session, puis redirige vers un chemin INTERNE
 * (jamais une adresse fournie dans le lien). Lien invalide ou expiré : retour à la page d'oubli.
 * Vers « Nouveau mot de passe », la redirection porte la marque de récupération au nom du compte DU LIEN (voir marque-recuperation.ts).
 */
export async function GET(requete: Request): Promise<Response> {
  const url = new URL(requete.url);
  const code = url.searchParams.get("code");
  const suiteDemandee = url.searchParams.get("suite") ?? "";
  const suite = estCheminInterneSur(suiteDemandee) ? suiteDemandee : "/restaurant";

  if (code) {
    const supabase = await creerClientServeur();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const reponse = NextResponse.redirect(new URL(suite, url.origin));
      if (suite === CHEMIN_NOUVEAU_MOT_DE_PASSE && data.user?.id) {
        reponse.cookies.set(NOM_COOKIE_RECUPERATION, data.user.id, optionsCookieRecuperation());
      }
      return reponse;
    }
  }
  // Lien refusé : aucune marque ne survit, même d'un essai précédent.
  const echec = NextResponse.redirect(new URL("/connexion/oubli?lien=invalide", url.origin));
  echec.cookies.delete({ name: NOM_COOKIE_RECUPERATION, path: optionsCookieRecuperation().path });
  return echec;
}
