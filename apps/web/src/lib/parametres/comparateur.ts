import "server-only";
import { cache } from "react";
import { creerClientAdmin } from "@/lib/db/admin";
import type { ReglagesComparateur } from "@/lib/menu/prix-habituel";

/**
 * Seuils du comparateur de prix (lot C4b), lus dans `parametres_application`. Lecture TOLÉRANTE : tant que la migration
 * 20261205190000_formats_plats n'est pas appliquée, les colonnes manquent et on retombe sur les valeurs par défaut de la migration
 * (5 prix, 3 adresses, 10 %). Jamais figés ailleurs : l'administration les règle en base.
 */
export const REGLAGES_COMPARATEUR_REPLI: ReglagesComparateur = { minPrix: 5, minAdresses: 3, ecartPermille: 100 };

function entierPositif(v: unknown, repli: number): number {
  return typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : repli;
}

export const lireReglagesComparateur = cache(async (): Promise<ReglagesComparateur> => {
  try {
    const { data, error } = await creerClientAdmin().from("parametres_application").select("*").eq("id", true).maybeSingle();
    if (error || !data) return REGLAGES_COMPARATEUR_REPLI;
    const ligne = data as Record<string, unknown>;
    return {
      minPrix: entierPositif(ligne.comparateur_min_prix, REGLAGES_COMPARATEUR_REPLI.minPrix),
      minAdresses: entierPositif(ligne.comparateur_min_adresses, REGLAGES_COMPARATEUR_REPLI.minAdresses),
      ecartPermille: entierPositif(ligne.comparateur_ecart_permille, REGLAGES_COMPARATEUR_REPLI.ecartPermille),
    };
  } catch {
    return REGLAGES_COMPARATEUR_REPLI;
  }
});
