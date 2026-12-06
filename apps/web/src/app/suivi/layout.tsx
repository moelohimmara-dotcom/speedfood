import { CadreSite } from "@/components/CadreSite";
import type { Metadata } from "next";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { CadreSpeedfood } from "@/speedfood/cadre-speedfood";

/** Suivi de commande : en-tête et pied de page, sans navigation basse. */
export const metadata: Metadata = { title: "Suivi de commande" };

export default async function SuiviLayout({ children }: { children: React.ReactNode }) {
  // Nouveau design (lot L5) : même suivi (paiement, livraison, notation, table), habillé aux couleurs Speedfood dans le nouveau cadre.
  if (await nouveauDesignActif()) return <CadreSpeedfood actif="commandes" sansMain sansPied><div className="sf-habillage">{children}</div></CadreSpeedfood>;
  return <CadreSite focus>{children}</CadreSite>;
}
