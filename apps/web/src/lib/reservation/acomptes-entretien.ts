import { timingSafeEqual } from "node:crypto";

/** Entretien des acomptes de réservation (SF-PIVOT-003, lot 7) : libère les places dont l'acompte n'est pas arrivé à temps. */

export interface ClientRpc {
  rpc(nom: string): PromiseLike<{ data: unknown; error: unknown }>;
}

/** Appelle la fonction SQL d'expiration ; renvoie le nombre de réservations annulées. Une panne est une erreur, jamais un zéro silencieux. */
export async function expirerAcomptes(client: ClientRpc): Promise<number> {
  const { data, error } = await client.rpc("fn_acomptes_expirer");
  if (error || typeof data !== "number" || !Number.isInteger(data) || data < 0) throw new Error("ACOMPTES_EXPIRATION_ECHEC");
  return data;
}

/** Même contrôle que les autres routes d'entretien : secret d'au moins 16 caractères, comparé en temps constant. */
export function secretEntretienValide(recu: string | null, attendu: string): boolean {
  if (attendu.length < 16 || !recu) return false;
  const a = Buffer.from(recu);
  const b = Buffer.from(attendu);
  return a.length === b.length && timingSafeEqual(a, b);
}
