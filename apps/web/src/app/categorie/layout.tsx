import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";

/** Pages de catégorie du nouveau design : introuvables (vrai 404) tant qu'il est éteint, vérifié ici, avant le squelette de chargement. */
export default async function CategorieLayout({ children }: { children: ReactNode }) {
  if (!(await nouveauDesignActif())) notFound();
  return children;
}
