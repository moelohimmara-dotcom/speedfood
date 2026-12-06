import { CadreSite } from "@/components/CadreSite";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { CadreSpeedfood } from "@/speedfood/cadre-speedfood";

/** Pages de connexion : même en-tête et même pied de page que le reste du site, sans navigation basse. Nouveau design allumé : cadre Speedfood, l'écran existant prend ses couleurs (habillage, en attendant sa refonte). */
export default async function CadreConnexionLayout({ children }: { children: React.ReactNode }) {
  if (await nouveauDesignActif()) return <CadreSpeedfood actif="compte" sansMain><div className="sf-habillage">{children}</div></CadreSpeedfood>;
  return <CadreSite focus compact>{children}</CadreSite>;
}
