import { CadreSite } from "@/components/CadreSite";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { CadreSpeedfood } from "@/speedfood/cadre-speedfood";

/** Parcours client : en-tête et pied de page, comme le catalogue. Nouveau design allumé : cadre Speedfood (lot C5e). */
export default async function AideAuChoixLayout({ children }: { children: React.ReactNode }) {
  if (await nouveauDesignActif()) return <CadreSpeedfood actif="recherche">{children}</CadreSpeedfood>;
  return <CadreSite>{children}</CadreSite>;
}
