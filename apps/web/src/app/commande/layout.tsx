import { redirect } from "next/navigation";
import { commandeEnLigneOuverte } from "@/lib/commande/ouverture-serveur";
import { CadreSite } from "@/components/CadreSite";
import type { Metadata } from "next";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { CadreSpeedfood } from "@/speedfood/cadre-speedfood";
import "../commande.css";

/** Commande : en-tête et pied de page, sans navigation basse (écran de saisie, une seule tâche). */
export const metadata: Metadata = { title: "Ma commande" };

export default async function CommandeLayout({ children }: { children: React.ReactNode }) {
  // Nouveau design (lot L4) : même formulaire (mêmes règles et vérifications), habillé aux couleurs Speedfood dans le nouveau cadre.
  if (!(await commandeEnLigneOuverte())) redirect("/restaurants");
  if (await nouveauDesignActif()) return <CadreSpeedfood sansMain sansPied><div className="sf-habillage">{children}</div></CadreSpeedfood>;
  return <CadreSite focus>{children}</CadreSite>;
}
