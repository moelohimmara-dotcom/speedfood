import { CadrePagePublique } from "@/speedfood/cadre-public";

/** Parcours client : en-tête et pied de page, comme le catalogue. */
export default function AideAuChoixLayout({ children }: { children: React.ReactNode }) {
  return <CadrePagePublique>{children}</CadrePagePublique>;
}
