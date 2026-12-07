import type { ReactNode } from "react";
import { CadreSite } from "@/components/CadreSite";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { CadreSpeedfood } from "./cadre-speedfood";

/**
 * Cadre des pages publiques statiques (aide, à propos, conditions…). Nouveau design allumé : cadre Speedfood avec son pied de page, la page
 * existante garde son contenu (`theme-public` porte son CSS) et prend les couleurs du nouveau design (habillage). Sinon : l'ancien cadre.
 */
export async function CadrePagePublique({ focus, compact, children }: { focus?: boolean; compact?: boolean; children: ReactNode }) {
  if (await nouveauDesignActif()) return <CadreSpeedfood sansMain><div className="sf-habillage theme-public">{children}</div></CadreSpeedfood>;
  return <CadreSite focus={focus} compact={compact}>{children}</CadreSite>;
}
