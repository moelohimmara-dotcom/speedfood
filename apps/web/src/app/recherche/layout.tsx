import { CadreSite } from "@/components/CadreSite";

/** Recherche par article : même cadre que le parcours client (en-tête, navigation basse, barre de panier). */
export default function RechercheLayout({ children }: { children: React.ReactNode }) {
  return <CadreSite>{children}</CadreSite>;
}
