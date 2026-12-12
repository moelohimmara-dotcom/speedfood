"use client";

import { useEffect, useState, type ReactNode } from "react";
import { jetonDuFragment } from "@/lib/commande/fragment-suivi";
import { InitialiserSessionSuivi } from "./InitialiserSessionSuivi";

/**
 * Une session de suivi est déjà ouverte : le serveur rend la commande du cookie, sans voir le fragment.
 * Si l'adresse porte le lien d'une commande, on l'échange avant d'afficher quoi que ce soit d'autre.
 */
export function PorteSuivi({ children }: { children: ReactNode }) {
  const [nouveauLien, setNouveauLien] = useState(false);

  useEffect(() => {
    const examiner = () => {
      if (jetonDuFragment(window.location.hash)) setNouveauLien(true);
    };
    const id = window.requestAnimationFrame(examiner);
    window.addEventListener("hashchange", examiner);
    return () => {
      window.cancelAnimationFrame(id);
      window.removeEventListener("hashchange", examiner);
    };
  }, []);

  return nouveauLien ? <InitialiserSessionSuivi /> : children;
}
