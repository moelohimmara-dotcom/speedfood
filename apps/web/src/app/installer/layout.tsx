import type { ReactNode } from "react";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { CadrePagePublique } from "@/speedfood/cadre-public";

/** Téléchargement de l'application : cadre Speedfood quand le nouveau design est allumé ; sinon la page reste telle quelle (aucun cadre, comme avant). */
export default async function InstallerLayout({ children }: { children: ReactNode }) {
  return (await nouveauDesignActif()) ? <CadrePagePublique>{children}</CadrePagePublique> : children;
}
