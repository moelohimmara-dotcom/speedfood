import type { Activite } from "./regles";

/** Côté navigateur : sans attente ni erreur visible, le suivi ne gêne jamais la commande. */
export function envoyerActivite(activite: Activite): void {
  void fetch("/api/activite", { method: "POST", body: JSON.stringify(activite), keepalive: true }).catch(() => {});
}
