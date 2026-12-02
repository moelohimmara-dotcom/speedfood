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
    window.addEventListener("scroll", noter, { passive: true });
    return () => {
      window.removeEventListener("scroll", noter);
      if (minuterie) clearTimeout(minuterie);
      // Départ rapide après un défilement : la dernière position connue est notée avant de partir.
      try { if (window.scrollY > 0) sessionStorage.setItem(cle, String(window.scrollY)); } catch { /* stockage refusé */ }
    };
  }, []);
  return null;
}
