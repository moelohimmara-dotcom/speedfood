import { CadreSite } from "@/components/CadreSite";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { CadreSpeedfood } from "@/speedfood/cadre-speedfood";
import { MenuCompte } from "@/speedfood/menu-compte";
import type { Metadata } from "next";

export const metadata: Metadata = { title: { absolute: "Sécurité du compte · Speedfood" } };

/** Pages de compte : même en-tête et même pied de page que le reste du site, sans navigation basse. Nouveau design allumé : cadre Speedfood, l'écran existant prend ses couleurs (habillage, en attendant sa refonte). */
export default async function CadreCompteLayout({ children }: { children: React.ReactNode }) {
  if (await nouveauDesignActif()) return <CadreSpeedfood sansMain><div className="sf-habillage sf-compte"><MenuCompte /><div className="sf-compte__corps">{children}</div></div></CadreSpeedfood>;
  return <CadreSite focus compact>{children}</CadreSite>;
}
