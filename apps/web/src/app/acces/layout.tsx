import { CadreSite } from "@/components/CadreSite";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { CadreSpeedfood } from "@/speedfood/cadre-speedfood";

/** Porte d'entrée : même en-tête et même pied de page que le reste du site, sans navigation basse. Nouveau design allumé : cadre Speedfood, comme les pages de connexion. */
export default async function AccesLayout({ children }: { children: React.ReactNode }) {
  if (await nouveauDesignActif()) return <CadreSpeedfood actif="compte" sansMain><div className="sf-habillage">{children}</div></CadreSpeedfood>;
  return <CadreSite focus compact>{children}</CadreSite>;
}
