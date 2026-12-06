import { CadreSite } from "@/components/CadreSite";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { CadreSpeedfood } from "@/speedfood/cadre-speedfood";

/** Écran de bienvenue du compte client : cadre allégé, sans navigation basse. Nouveau design allumé : cadre Speedfood, l'écran existant prend ses couleurs (habillage, en attendant sa refonte). */
export default async function CadreBienvenueLayout({ children }: { children: React.ReactNode }) {
  if (await nouveauDesignActif()) return <CadreSpeedfood actif="compte" sansMain><div className="sf-habillage">{children}</div></CadreSpeedfood>;
  return <CadreSite focus compact>{children}</CadreSite>;
}
