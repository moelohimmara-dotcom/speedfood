"use server";

import { revalidatePath } from "next/cache";
import { ErreurMetier } from "@/lib/contracts/erreurs";
import { journaliserActionSysteme } from "./audit";
import { verifierPermission } from "./contexte";
import { enregistrerReleve } from "./releve-prix-service";

export interface EtatReleve { succes?: string; erreur?: string }

/** Enregistre les prix relevés d'un restaurant (`restaurant.moderer`), puis les inscrit au journal d'audit. */
export async function enregistrerRelevePrixAction(_etat: EtatReleve, formData: FormData): Promise<EtatReleve> {
  const restaurantId = String(formData.get("restaurant_id") ?? "");
  try {
    const contexte = await verifierPermission("restaurant.moderer");
    const resultat = await enregistrerReleve(restaurantId, [...formData.entries()]);
    if (!resultat.ok) return { erreur: resultat.message };
    await journaliserActionSysteme(contexte, resultat.trace);
    revalidatePath("/system/catalogue/releve-prix");
    revalidatePath(`/system/catalogue/releve-prix/${restaurantId}`);
    return { succes: resultat.message };
  } catch (erreur) {
    return { erreur: erreur instanceof ErreurMetier ? erreur.message : "L'enregistrement n'a pas pu aboutir. Réessayez dans un instant." };
  }
}
