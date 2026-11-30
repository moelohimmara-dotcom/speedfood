/**
 * ADM-02 (registre du 30/11/2026) : quand le serveur ne joint pas le service d'authentification (calcul coupé par Cloudflare, réseau,
 * service en panne), `getUser()` renvoie une erreur et aucun utilisateur. Le site traitait alors la personne connectée comme déconnectée
 * (« Page introuvable » dans la console, page de connexion ailleurs) alors que sa session était intacte. Une telle erreur doit dire
 * « service momentanément indisponible », jamais simuler une déconnexion. Fonctions pures (testables seules).
 */

/** Forme minimale des erreurs d'authentification Supabase (`AuthError`). */
export interface ErreurAuthMinimale {
  name?: string;
  status?: number;
}

/**
 * Vrai si l'échec vient du service ou du réseau (à réessayer), faux s'il dit vraiment « pas de session valide »
 * (jeton absent, expiré ou refusé : statuts 400, 401, 403, 404, 422).
 */
export function sessionIndisponible(erreur: ErreurAuthMinimale | null | undefined): boolean {
  if (!erreur) return false;
  if (erreur.name === "AuthRetryableFetchError") return true;
  const statut = typeof erreur.status === "number" ? erreur.status : undefined;
  if (statut === undefined || statut === 0) return erreur.name !== "AuthSessionMissingError";
  return statut === 429 || statut >= 500;
}

/** Levée par les contrôles de page : la page d'erreur de la console s'affiche (« réessayez »), pas une 404 ni la connexion. */
export class ErreurSessionIndisponible extends Error {
  constructor() {
    super("Le service de connexion ne répond pas pour le moment. Réessayez dans un instant.");
    this.name = "ErreurSessionIndisponible";
  }
}

/** Corps de la réponse 503 servie par le proxy (pas de mise en page : le proxy ne rend pas React). */
export const PAGE_INDISPONIBLE_HTML = `<!doctype html>
<html lang="fr">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Service momentanément indisponible</title></head>
  <body style="font-family: system-ui, sans-serif; text-align: center; padding: 4rem 1rem; background: #FFF6ED; color: #2B211D;">
    <h1>Service momentanément indisponible</h1>
    <p>Speedfood n'a pas pu vérifier votre connexion. Vous êtes toujours connecté : réessayez dans un instant.</p>
    <p><a href="" style="color: #B82A20; font-weight: 700;">Réessayer</a></p>
  </body>
</html>`;
