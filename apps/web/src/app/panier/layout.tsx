import { redirect } from "next/navigation";
import { commandeEnLigneOuverte } from "@/lib/commande/ouverture-serveur";
import { CadreSite } from "@/components/CadreSite";
import type { Metadata } from "next";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { CadreSpeedfood } from "@/speedfood/cadre-speedfood";
import { PanierSpeedfood } from "@/speedfood/panier-speedfood";
import "../panier.css";

/** Le panier garde le cadre du site ; la barre de panier flottante se masque d'elle-même sur cette page. */
export const metadata: Metadata = { title: "Mon panier" };

// La page du panier est cliente (elle ne peut pas porter cette option) : ce gabarit serveur la porte. Rendue à chaque requête, elle suit
// les interrupteurs de fonctionnalités du super administrateur lus par le cadre du site (voir src/lib/fonctionnalites/lire.ts).
export const dynamic = "force-dynamic";

export default async function PanierLayout({ children }: { children: React.ReactNode }) {
  // Nouveau design (lot L4) : la page cliente ne peut pas lire l'interrupteur, le gabarit affiche donc lui-même le nouveau panier.
  if (!(await commandeEnLigneOuverte())) redirect("/restaurants");
  if (await nouveauDesignActif()) return <CadreSpeedfood><PanierSpeedfood /></CadreSpeedfood>;
  return <CadreSite>{children}</CadreSite>;
}
