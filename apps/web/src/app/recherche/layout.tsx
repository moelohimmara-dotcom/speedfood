import { CadreSite } from "@/components/CadreSite";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { CadreSpeedfood } from "@/speedfood/cadre-speedfood";

/** Recherche par article : même cadre que le parcours client (en-tête, navigation basse, barre de panier). Nouveau design allumé : cadre Speedfood ; la page est refaite (lot C4), seuls quelques composants partagés gardent l'habillage, posé par la page elle-même. */
export default async function RechercheLayout({ children }: { children: React.ReactNode }) {
  if (await nouveauDesignActif()) return <CadreSpeedfood actif="recherche">{children}</CadreSpeedfood>;
  return <CadreSite>{children}</CadreSite>;
}
