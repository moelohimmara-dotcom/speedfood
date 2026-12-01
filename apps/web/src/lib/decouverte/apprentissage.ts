import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { creerClientAdmin } from "@/lib/db/admin";
import type { LigneMesure, Paire, RubriqueMesuree, StatBras } from "@/lib/menu/apprentissage";

/**
 * Lot 3 de la recherche (01/12/2026) : lectures et écritures des compteurs ANONYMES (`mesures_suggestions`) et des paires de plats commandés
 * ensemble (`paires_commandees`). Tout passe par la clé de service, côté serveur ; une panne rend des données vides (l'ordre d'origine est gardé).
 * La validation des lots est partagée avec l'API de l'appli (`@speedfood/shared/menu/apprentissage`).
 */
export { RUBRIQUES_MESUREES, validerLot, type LigneMesure, type RubriqueMesuree } from "@/lib/menu/apprentissage";

const admin = () => creerClientAdmin() as unknown as SupabaseClient;

export async function noterMesures(lignes: readonly LigneMesure[]): Promise<void> {
  try {
    const { error } = await admin().rpc("fn_noter_mesures", { p_lignes: lignes });
    if (error) console.error("mesures_echec", { code: error.code });
  } catch {
    console.error("mesures_echec", { code: "exception" });
  }
}

/** Statistiques par bras d'une rubrique sur les `jours` derniers jours (mémorisées par requête). */
export const lireStatsRubrique = cache(async (rubrique: RubriqueMesuree, jours = 30): Promise<Map<string, StatBras>> => {
  const stats = new Map<string, StatBras>();
  try {
    const depuis = new Date(Date.now() - jours * 86_400_000).toISOString().slice(0, 10);
    const { data, error } = await admin().from("mesures_suggestions").select("bras, evenement, nombre").eq("rubrique", rubrique).gte("jour", depuis).limit(5000);
    if (error) return stats;
    for (const l of (data ?? []) as { bras: string; evenement: string; nombre: number }[]) {
      const s = stats.get(l.bras) ?? { affiches: 0, touches: 0 };
      if (l.evenement === "affiche") s.affiches += l.nombre;
      else s.touches += l.nombre;
      stats.set(l.bras, s);
    }
  } catch {
    /* données vides : ordre d'origine */
  }
  return stats;
});

/** Paires de plats d'un restaurant commandés ensemble (calculées chaque nuit), les plus fréquentes d'abord. */
export const lirePairesRestaurant = cache(async (restaurantId: string): Promise<Paire[]> => {
  try {
    const { data, error } = await admin().from("paires_commandees").select("article_a, article_b, nombre").eq("restaurant_id", restaurantId).order("nombre", { ascending: false }).limit(50);
    if (error) return [];
    return ((data ?? []) as { article_a: string; article_b: string; nombre: number }[]).map((p) => ({ articleA: p.article_a, articleB: p.article_b, nombre: p.nombre }));
  } catch {
    return [];
  }
});
