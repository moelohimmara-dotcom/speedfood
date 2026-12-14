"use client";
import { createContext, useContext, type ReactNode } from "react";

/** Commande en ligne ouverte ? Lu une fois au sommet du site ; sans fournisseur : fermée. Cache seulement les écrans, le serveur refuse de son côté. */
const Ouverture = createContext(false);

export function FournisseurCommande({ ouverte, children }: { ouverte: boolean; children: ReactNode }) {
  return <Ouverture.Provider value={ouverte}>{children}</Ouverture.Provider>;
}

export const useCommandeOuverte = () => useContext(Ouverture);
