import { CadrePagePublique } from "@/speedfood/cadre-public";
import type { Metadata } from "next";

/** Pages de compte : même en-tête et même pied de page que le reste du site, sans navigation basse. */
export const metadata: Metadata = { title: "Référencer mon établissement" };

export default function CadreCompteLayout({ children }: { children: React.ReactNode }) {
  return <CadrePagePublique focus compact>{children}</CadrePagePublique>;
}
