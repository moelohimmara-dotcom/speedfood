import { CadrePagePublique } from "@/speedfood/cadre-public";

/** Page d'information du site public : même en-tête, même navigation et même pied de page que le reste du site. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <CadrePagePublique>{children}</CadrePagePublique>;
}
