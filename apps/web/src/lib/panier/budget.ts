// Pur, sans dépendance : testable seul (npm run test:unit). Compteur de budget du panier (écran 5 validé le 08/12/2026).

export const CLE_BUDGET = "sf_budget";

export interface BudgetChoisi { budgetGnf: number; quartierId: string | null; quartierNom: string | null }
export type LivraisonPanier = { statut: "ok"; fraisGnf: number } | { statut: "aucune" } | { statut: "inconnu" };
export interface LigneBudget { cle: string; nom: string; prixUnitaireGnf: number; quantite: number }

export function lireBudget(brut: string | null): BudgetChoisi | null {
  try {
    const v = JSON.parse(brut ?? "") as Partial<BudgetChoisi>;
    if (!Number.isInteger(v.budgetGnf) || (v.budgetGnf as number) <= 0) return null;
    return { budgetGnf: v.budgetGnf as number, quartierId: typeof v.quartierId === "string" ? v.quartierId : null, quartierNom: typeof v.quartierNom === "string" ? v.quartierNom : null };
  } catch {
    return null;
  }
}

export interface BilanBudget {
  depasse: boolean;
  texte: string;
  /** Une seule unité à retirer pour revenir dans le budget, en sacrifiant le moins possible. */
  retrait: { cle: string; nom: string; quantite: number; totalGnf: number } | null;
  emporter: string | null;
}

export function bilanBudget(lignes: readonly LigneBudget[], budget: BudgetChoisi, livraison: LivraisonPanier): BilanBudget {
  const f = (n: number) => `${n.toLocaleString("fr-FR")} GNF`;
  const reste = (n: number) => (n <= budget.budgetGnf ? `il vous reste ${f(budget.budgetGnf - n)}` : `vous dépassez de ${f(n - budget.budgetGnf)}`);
  const sousTotal = lignes.reduce((s, l) => s + l.prixUnitaireGnf * l.quantite, 0);
  const frais = livraison.statut === "ok" ? livraison.fraisGnf : 0;
  const total = sousTotal + frais;
  const depasse = total > budget.budgetGnf;
  const lieu = budget.quartierNom ? ` à ${budget.quartierNom}` : "";
  const texte =
    livraison.statut === "ok" ? `${f(total)} livraison${lieu} comprise : ${reste(total)}`
    : livraison.statut === "aucune" ? `Pas de livraison${lieu}. À emporter ${f(total)} : ${reste(total)}`
    : `Plats ${f(total)}, sans la livraison : ${reste(total)}`;
  const unites = lignes.reduce((s, l) => s + l.quantite, 0);
  let retrait: BilanBudget["retrait"] = null;
  if (depasse && unites > 1) {
    for (const l of lignes) {
      const apres = total - l.prixUnitaireGnf;
      if (apres <= budget.budgetGnf && (!retrait || apres > retrait.totalGnf)) retrait = { cle: l.cle, nom: l.nom, quantite: l.quantite, totalGnf: apres };
    }
  }
  const emporter = depasse && livraison.statut === "ok" && sousTotal <= budget.budgetGnf ? `Ou à emporter : ${f(sousTotal)}, ${reste(sousTotal)}` : null;
  return { depasse, texte, retrait, emporter };
}
