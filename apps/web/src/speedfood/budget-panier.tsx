"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { changerQuantite, prixLigne, sousTotalPanier, usePanier } from "@/components/panier/panier";
import { CLE_BUDGET, bilanBudget, lireBudget, type BudgetChoisi, type LivraisonPanier } from "@/lib/panier/budget";
import { lireZoneCookie } from "@/lib/site/zone-choisie";

/** Retient, pour cet onglet, le budget choisi dans la recherche : le panier le compare au total. */
export function MemoireBudget({ budgetGnf, quartierId, quartierNom }: BudgetChoisi) {
  useEffect(() => {
    try { sessionStorage.setItem(CLE_BUDGET, JSON.stringify({ budgetGnf, quartierId, quartierNom })); } catch { /* stockage refusé */ }
  }, [budgetGnf, quartierId, quartierNom]);
  return null;
}

const sansAbonnement = () => () => {};
const lireBrut = () => { try { return sessionStorage.getItem(CLE_BUDGET); } catch { return null; } };

export function BudgetPanier() {
  const panier = usePanier();
  const brut = useSyncExternalStore(sansAbonnement, lireBrut, () => null);
  const [retire, setRetire] = useState(false);
  const choisi = retire ? null : lireBudget(brut);
  // Sans quartier dans la recherche : celui choisi à l'arrivée.
  const zone = choisi && !choisi.quartierId ? lireZoneCookie(document.cookie) : null;
  const budget = choisi && zone && zone !== "aucune" && zone.niveau === "quartier" ? { ...choisi, quartierId: zone.id, quartierNom: zone.nom } : choisi;
  const sousTotal = sousTotalPanier(panier);
  const cle = budget?.quartierId && panier.restaurantId ? `restaurantId=${panier.restaurantId}&quartierId=${budget.quartierId}&sousTotal=${sousTotal}` : null;
  const [reponse, setReponse] = useState<{ cle: string; livraison: LivraisonPanier } | null>(null);

  useEffect(() => {
    if (!cle) return;
    let actif = true;
    fetch(`/api/panier/livraison?${cle}`)
      .then((r) => r.json())
      .then((livraison: LivraisonPanier) => { if (actif) setReponse({ cle, livraison }); })
      .catch(() => { if (actif) setReponse({ cle, livraison: { statut: "inconnu" } }); });
    return () => { actif = false; };
  }, [cle]);

  if (!budget || panier.lignes.length === 0) return null;
  const livraison: LivraisonPanier | null = !cle ? { statut: "inconnu" } : reponse?.cle === cle ? reponse.livraison : null;
  const bilan = livraison ? bilanBudget(panier.lignes.map((l) => ({ cle: l.cle, nom: l.nom, prixUnitaireGnf: prixLigne(l), quantite: l.quantite })), budget, livraison) : null;
  const retrait = bilan?.retrait;

  return (
    <section className="sf-faits sf-recap sf-budget" aria-label="Votre budget" data-depasse={bilan?.depasse || undefined}>
      <div>
        <span>Mon budget</span>
        <span className="ti-prix">{budget.budgetGnf.toLocaleString("fr-FR")} GNF</span>
      </div>
      <p role="status">{bilan ? bilan.texte : "Calcul de la livraison…"}</p>
      {retrait ? (
        <button type="button" className="ti-btn ti-btn--secondaire" onClick={() => changerQuantite(retrait.cle, retrait.quantite - 1)}>
          Retirer 1 {retrait.nom} : {retrait.totalGnf.toLocaleString("fr-FR")} GNF
        </button>
      ) : null}
      {bilan?.emporter ? <p className="ti-petit ti-doux">{bilan.emporter}</p> : null}
      {!budget.quartierId ? <p className="ti-petit ti-doux">Choisissez votre quartier dans la recherche pour compter la livraison.</p> : null}
      <button type="button" className="sf-lien" onClick={() => { try { sessionStorage.removeItem(CLE_BUDGET); } catch { /* stockage refusé */ } setRetire(true); }}>Retirer le budget</button>
    </section>
  );
}
