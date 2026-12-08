// Pur, sans dépendance : testable seul (npm run test:unit). Lots S1 et S2 du suivi.

/** Version du texte d'accord montré au client : gardée avec chaque choix. À changer quand le texte change. */
export const VERSION_ACCORD = "2026-12-08";

export type SujetChoix = "gouts" | "activite" | "offres" | "effacement";
export type TypeActivite = "recherche" | "plat_vu" | "panier";

export interface Activite {
  type: TypeActivite;
  restaurantId?: string | null;
  articleId?: string | null;
  terme?: string | null;
  budgetGnf?: number | null;
  quartierId?: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (v: unknown): string | null => (typeof v === "string" && UUID.test(v) ? v : null);

/** Ligne à enregistrer, ou `null` si l'événement ne dit rien (tout champ douteux est écarté, jamais corrigé). */
export function ligneActivite(utilisateurId: string, brut: unknown) {
  const a = (typeof brut === "object" && brut !== null ? brut : {}) as Record<string, unknown>;
  const type = a.type === "recherche" || a.type === "plat_vu" || a.type === "panier" ? a.type : null;
  if (!type) return null;
  const terme = typeof a.terme === "string" && a.terme.trim() ? a.terme.trim().slice(0, 100) : null;
  const budget = typeof a.budgetGnf === "number" && Number.isInteger(a.budgetGnf) && a.budgetGnf > 0 && a.budgetGnf <= 10_000_000 ? a.budgetGnf : null;
  const articleId = uuid(a.articleId);
  if (type === "recherche" ? !terme && !budget : !articleId) return null;
  return { utilisateur_id: utilisateurId, type, restaurant_id: uuid(a.restaurantId), article_id: articleId, terme, budget_gnf: budget, quartier_id: uuid(a.quartierId) };
}
