/**
 * Réinitialisation du mot de passe (incident du 30/11/2026) : le lien de l'e-mail avait échoué (déjà utilisé), mais le navigateur était encore
 * connecté à UN AUTRE compte ; la page « Nouveau mot de passe », qui vérifiait seulement « quelqu'un est connecté », a changé le mot de passe
 * de cet autre compte. Désormais, la page et l'action exigent une marque posée UNIQUEMENT par un lien de réinitialisation réussi, au nom du
 * compte de ce lien, valable 15 minutes et effacée après usage. Fonctions pures (testables seules).
 */
export const NOM_COOKIE_RECUPERATION = "sf_recuperation";
export const CHEMIN_NOUVEAU_MOT_DE_PASSE = "/connexion/nouveau-mot-de-passe";
export const DUREE_RECUPERATION_SECONDES = 15 * 60;

export function optionsCookieRecuperation(): { httpOnly: true; secure: true; sameSite: "lax"; path: string; maxAge: number } {
  return { httpOnly: true, secure: true, sameSite: "lax", path: "/connexion", maxAge: DUREE_RECUPERATION_SECONDES };
}

/** La marque vaut seulement pour le compte connecté qui a ouvert le lien : jamais pour un autre compte resté connecté. */
export function recuperationAutorisee(marque: string | null | undefined, utilisateurId: string | null | undefined): boolean {
  return typeof marque === "string" && marque.length > 0 && typeof utilisateurId === "string" && marque === utilisateurId;
}

/** Adresse affichée avant d'enregistrer, masquée au milieu : on sait quel compte change, sans l'exposer en entier sur l'écran. */
export function adresseMasquee(email: string | null | undefined): string {
  if (typeof email !== "string" || !email.includes("@")) return "votre compte";
  const [nom, domaine] = email.split("@");
  const visible = nom.length <= 2 ? nom.slice(0, 1) : nom.slice(0, 2) + "…" + nom.slice(-1);
  return `${visible}@${domaine}`;
}
