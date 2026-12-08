import type { ReactNode } from "react";
import { CadreSpeedfoodBase, type Rubrique } from "./cadre-base";
import { PiedSpeedfood } from "./pied-speedfood";
import { AccordActivite } from "./accord-activite";

export type { Rubrique };

/** Cadre des écrans client du nouveau design, avec le pied de page. `sansPied` : parcours de commande et de suivi, ou chargement. */
export function CadreSpeedfood({ actif, sansMain, sansPied, children }: { actif?: Rubrique; sansMain?: boolean; sansPied?: boolean; children: ReactNode }) {
  return <CadreSpeedfoodBase actif={actif} sansMain={sansMain} pied={sansPied ? null : <PiedSpeedfood />}>{children}{sansPied ? null : <AccordActivite />}</CadreSpeedfoodBase>;
}
