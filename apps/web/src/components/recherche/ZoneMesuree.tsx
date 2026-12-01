"use client";

import { useEffect, useRef } from "react";

/**
 * Lot 3 de la recherche (01/12/2026) : compte, de façon ANONYME, ce qui est affiché et touché dans une rubrique de suggestions.
 * Chaque élément mesuré porte `data-bras` (une famille, une base, « voisin »…). À l'affichage de la zone, un lot « affiche » est envoyé ;
 * au toucher d'un élément, un « touche ». Envoi par `sendBeacon` (ne retarde jamais la navigation), sans cookie ni identifiant.
 * Rien n'est envoyé si le navigateur demande à ne pas être suivi (Do Not Track / Global Privacy Control).
 */
type Evenement = "affiche" | "touche";

function refuseLeSuivi(): boolean {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean; doNotTrack?: string };
  return n.globalPrivacyControl === true || n.doNotTrack === "1";
}

function envoyer(lignes: { rubrique: string; bras: string; evenement: Evenement }[]) {
  if (lignes.length === 0 || refuseLeSuivi()) return;
  const corps = JSON.stringify(lignes.slice(0, 40));
  try {
    if (navigator.sendBeacon?.("/api/mesure", new Blob([corps], { type: "application/json" }))) return;
  } catch {
    /* on tente fetch ci-dessous */
  }
  void fetch("/api/mesure", { method: "POST", body: corps, headers: { "Content-Type": "application/json" }, keepalive: true, credentials: "omit" }).catch(() => undefined);
}

export function ZoneMesuree({ rubrique, children, className }: { rubrique: string; children: React.ReactNode; className?: string }) {
  const zone = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const racine = zone.current;
    if (!racine) return;
    // Compté une fois, quand la zone apparaît à l'écran (pas pour une rubrique jamais vue en bas de page).
    const observateur = new IntersectionObserver(
      (entrees) => {
        if (!entrees.some((e) => e.isIntersecting)) return;
        observateur.disconnect();
        const bras = [...racine.querySelectorAll<HTMLElement>("[data-bras]")].map((e) => e.dataset.bras ?? "").filter(Boolean);
        envoyer(bras.map((b) => ({ rubrique, bras: b, evenement: "affiche" })));
      },
      { threshold: 0 }
    );
    observateur.observe(racine);
    return () => observateur.disconnect();
  }, [rubrique]);
  return (
    <div
      ref={zone}
      className={className}
      onClickCapture={(e) => {
        const cible = (e.target as HTMLElement).closest<HTMLElement>("[data-bras]");
        if (cible?.dataset.bras) envoyer([{ rubrique, bras: cible.dataset.bras, evenement: "touche" }]);
      }}
    >
      {children}
    </div>
  );
}
