import { CadreSite } from "@/components/CadreSite";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { CadreSpeedfood } from "@/speedfood/cadre-speedfood";

/** Recherche par article : même cadre que le parcours client (en-tête, navigation basse, barre de panier). Nouveau design allumé : cadre Speedfood, l'écran existant prend ses couleurs (habillage, en attendant sa refonte). */
export default async function RechercheLayout({ children }: { children: React.ReactNode }) {
  if (await nouveauDesignActif()) return <CadreSpeedfood actif="recherche"><div className="sf-habillage">{children}</div></CadreSpeedfood>;
  return <CadreSite>{children}</CadreSite>;
}
