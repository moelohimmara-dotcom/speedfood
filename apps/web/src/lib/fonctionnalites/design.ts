import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { fonctionnaliteAllumee } from "./lire";
import { chargerContexteSysteme } from "@/lib/system-admin/contexte";

/**
 * Nouveau design Speedfood (variante D du 05/12/2026). Bascule d'un coup : l'interrupteur `design_speedfood` (console, `/system/mises-a-jour`)
 * le montre à tous. Coupé, seul un super administrateur connecté qui a demandé l'aperçu (`/apercu-design?etat=1`) le voit.
 * Une ligne absente ou une lecture en échec laisse le design actuel.
 */
export const COOKIE_APERCU_DESIGN = "sf_apercu_design";

export const nouveauDesignActif = cache(async (): Promise<boolean> => {
  if (await fonctionnaliteAllumee("design_speedfood")) return true;
  if ((await cookies()).get(COOKIE_APERCU_DESIGN)?.value !== "1") return false;
  const contexte = await chargerContexteSysteme().catch(() => null);
  return contexte?.role === "super_admin";
});
