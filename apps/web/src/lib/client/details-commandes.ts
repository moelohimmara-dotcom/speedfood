import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { creerClientAdmin } from "@/lib/db/admin";
import { calculerPretEstimeeLe } from "@/lib/commande/estimation";
import { versStatutCommande } from "@/lib/commande/commun";
import type { EvenementStatutCommande } from "@/lib/contracts/commande";
import { resumeArticles } from "./espace";

/**
 * Compléments de « Mes commandes » au nouveau design (lot C5a) : numéro court, plats, note laissée, heure prévue. Lus avec la clé de service
 * SEULEMENT pour des commandes déjà filtrées sur le compte de la session par `listerMesCommandes` : l'appelant ne passe que ces identifiants.
 * Chaque lecture est TOLÉRANTE : une erreur (colonne absente, panne) laisse le complément vide, jamais la page cassée.
 */
export interface DetailsCommande {
  numeroCourt: number | null;
  articles: string;
  /** Note (1 à 5) laissée par le client sur le restaurant pour cette commande (même notée à table avant rattachement) ; `null` sans avis. */
  note: number | null;
  pretEstimeeLe: string | null;
}

type Commande = { id: string; restaurantId: string; statut: string };

export async function lireDetailsMesCommandes(commandes: readonly Commande[]): Promise<Map<string, DetailsCommande>> {
  const resultat = new Map<string, DetailsCommande>();
  if (commandes.length === 0) return resultat;
  const db = creerClientAdmin() as unknown as SupabaseClient;
  const ids = commandes.map((c) => c.id);
  const acceptees = commandes.filter((c) => c.statut === "acceptee");
  const sur = async <T>(p: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> => {
    try {
      const r = await p;
      return r.error ? [] : (r.data ?? []);
    } catch {
      return [];
    }
  };

  const [numeros, lignes, avis, evenements, restaurants] = await Promise.all([
    sur<{ id: string; numero_court: number | null }>(db.from("orders").select("id, numero_court").in("id", ids).limit(ids.length)),
    // Borne : 50 commandes au plus (COMMANDES_MAX_AFFICHEES), quelques lignes chacune.
    sur<{ order_id: string; nom: string; quantite: number }>(db.from("order_items").select("order_id, nom, quantite").in("order_id", ids).limit(2000)),
    sur<{ order_id: string; note: number }>(
      db.from("avis").select("order_id, note").in("order_id", ids).eq("auteur", "client").eq("cible", "restaurant").neq("statut", "annule").limit(ids.length)
    ),
    acceptees.length
      ? sur<{ order_id: string; statut_precedent: string | null; statut_suivant: string; acteur: string; horodatage: string }>(
          db.from("order_status_events").select("order_id, statut_precedent, statut_suivant, acteur, horodatage").in("order_id", acceptees.map((c) => c.id)).order("horodatage", { ascending: false }).limit(500)
        )
      : Promise.resolve([]),
    acceptees.length
      ? sur<{ id: string; delai_preparation_minutes: number | null }>(db.from("restaurants").select("id, delai_preparation_minutes").in("id", [...new Set(acceptees.map((c) => c.restaurantId))]).limit(acceptees.length))
      : Promise.resolve([]),
  ]);

  const numeroPar = new Map(numeros.map((n) => [n.id, typeof n.numero_court === "number" ? n.numero_court : null]));
  const notePar = new Map(avis.map((a) => [a.order_id, a.note]));
  const delaiPar = new Map(restaurants.map((r) => [r.id, r.delai_preparation_minutes]));
  for (const c of commandes) {
    const historique = evenements
      .filter((e) => e.order_id === c.id)
      // Lus du plus récent au plus ancien (la borne garde les derniers) ; l'estimation les attend dans l'ordre du temps.
      .sort((a, b) => Date.parse(a.horodatage) - Date.parse(b.horodatage))
      .map((e): EvenementStatutCommande => ({ commandeId: c.id, statutPrecedent: e.statut_precedent ? versStatutCommande(e.statut_precedent) : null, statutSuivant: versStatutCommande(e.statut_suivant), acteur: e.acteur, horodatage: e.horodatage }));
    resultat.set(c.id, {
      numeroCourt: numeroPar.get(c.id) ?? null,
      articles: resumeArticles(lignes.filter((l) => l.order_id === c.id)),
      note: notePar.get(c.id) ?? null,
      pretEstimeeLe: c.statut === "acceptee" ? calculerPretEstimeeLe("acceptee", delaiPar.get(c.restaurantId) ?? null, historique) : null,
    });
  }
  return resultat;
}
