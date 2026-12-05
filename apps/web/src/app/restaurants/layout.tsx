import { CadreSite } from "@/components/CadreSite";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { CadreSpeedfood } from "@/speedfood/cadre-speedfood";

/**
 * Parcours client : en-tête et pied de page (grand écran), navigation basse et barre de panier (téléphone).
 * Nouveau design allumé : cadre Speedfood (la fiche reste à la même adresse, pour les liens partagés et les QR codes).
 */
export default async function RestaurantsLayout({ children }: { children: React.ReactNode }) {
  if (await nouveauDesignActif()) return <CadreSpeedfood actif="accueil"><div className="sf-habillage">{children}</div></CadreSpeedfood>;
  return <CadreSite>{children}</CadreSite>;
}
