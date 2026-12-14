import "server-only";
import { fonctionnaliteAllumee } from "@/lib/fonctionnalites/lire";

/** La commande en ligne est-elle ouverte ? Coupé ou illisible : non (SF-PIVOT-003). */
export const commandeEnLigneOuverte = () => fonctionnaliteAllumee("commande_en_ligne");
