"use client";

import { useEffect } from "react";

/**
 * Garde et restaure la position de défilement de la recherche (SF-04) : en partant vers une fiche,
 * la position est notée pour cette adresse exacte ; au retour par « Retour aux résultats », elle est
 * restaurée une fois. Sans JavaScript, le lien de retour suffit (adresse complète restaurée).
 */
export function DefilementRecherche() {
  useEffect(() => {
    const cle = `sf-defilement:${location.pathname}${location.search}`;
    let restauree = false;
    const sauvegarde = sessionStorage.getItem(cle);
    if (sauvegarde) {
      const y = Number(sauvegarde);
      sessionStorage.removeItem(cle);
      if (Number.isFinite(y) && y > 0) {
        restauree = true;
        requestAnimationFrame(() => window.scrollTo(0, y));
      }
    }
    let minuterie: ReturnType<typeof setTimeout> | undefined;
    const noter = () => {
      // La position restaurée ne se réécrit pas : une visite fraîche de la même adresse repart en haut.
      if (restauree) { restauree = false; return; }
      if (minuterie) clearTimeout(minuterie);
      minuterie = setTimeout(() => { try { sessionStorage.setItem(cle, String(window.scrollY)); } catch { /* stockage refusé */ } }, 150);
    };
    // « Suivant » et « Précédent » repartent en haut : la position de la page quittée n'est pas gardée.
    let changePage = false;
    const surClic = (e: MouseEvent) => {
      if (!(e.target as Element | null)?.closest?.("[data-pages] a")) return;
      changePage = true;
      if (minuterie) clearTimeout(minuterie);
      window.removeEventListener("scroll", noter);
      sessionStorage.removeItem(cle);
    };
    document.addEventListener("click", surClic, true);
    window.addEventListener("scroll", noter, { passive: true });
    return () => {
      window.removeEventListener("scroll", noter);
      document.removeEventListener("click", surClic, true);
      if (minuterie) clearTimeout(minuterie);
      // Départ rapide après un défilement : la dernière position connue est notée avant de partir.
      try { if (!changePage && window.scrollY > 0) sessionStorage.setItem(cle, String(window.scrollY)); } catch { /* stockage refusé */ }
    };
  }, []);
  return null;
}
