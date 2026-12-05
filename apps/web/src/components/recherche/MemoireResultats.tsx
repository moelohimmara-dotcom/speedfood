"use client";

import { useEffect } from "react";
import { CLE_RETOUR_RESULTATS, restaurantDuLien } from "./retour-resultats";

/** Sur la page de recherche : retient l'offre touchée, pour que sa fiche propose « Retour aux résultats » (SF-04). N'affiche rien. */
export function MemoireResultats() {
  useEffect(() => {
    const surClic = (e: MouseEvent) => {
      const lien = (e.target as Element | null)?.closest?.("a.offre-carte, a.sf-offre");
      const restaurant = restaurantDuLien(lien?.getAttribute("href"));
      if (!restaurant) return;
      try {
        sessionStorage.setItem(CLE_RETOUR_RESULTATS, JSON.stringify({ url: location.pathname + location.search, restaurant, t: Date.now() }));
      } catch {
        /* stockage indisponible : la fiche gardera « Retour aux restaurants » */
      }
    };
    document.addEventListener("click", surClic, true);
    return () => document.removeEventListener("click", surClic, true);
  }, []);
  return null;
}
