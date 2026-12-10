"use server";

import { revalidatePath } from "next/cache";
import { ErreurMetier } from "@/lib/contracts/erreurs";
import { journaliserActionSysteme } from "./audit";
import { verifierPermission } from "./contexte";
import { apercuImportReleve, appliquerImportReleve, enregistrerReleve, type ApercuImport } from "./releve-prix-service";
import { TAILLE_FICHIER_MAX } from "./releve-prix-fichier";

export interface EtatReleve { succes?: string; erreur?: string }
export interface EtatImportReleve extends EtatReleve { apercu?: ApercuImport }

const MESSAGE_ECHEC = "L'opération n'a pas pu aboutir. Réessayez dans un instant.";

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
    return { erreur: erreur instanceof ErreurMetier ? erreur.message : MESSAGE_ECHEC };
  }
}

async function lireFichier(formData: FormData): Promise<string | { erreur: string }> {
  const f = formData.get("fichier");
  if (!(f instanceof File) || f.size === 0) return { erreur: "Choisissez le fichier du tableau rempli (CSV)." };
  if (f.size > TAILLE_FICHIER_MAX) return { erreur: "Fichier trop volumineux : 1,5 Mo au plus." };
  return f.text();
}

/** Contrôle le fichier sans rien écrire. */
export async function apercuImportReleveAction(_etat: EtatImportReleve, formData: FormData): Promise<EtatImportReleve> {
  try {
    await verifierPermission("restaurant.moderer");
    const contenu = await lireFichier(formData);
    if (typeof contenu !== "string") return contenu;
    const r = await apercuImportReleve(contenu);
    return r.ok ? { apercu: r.apercu } : { erreur: r.message };
  } catch (erreur) {
    return { erreur: erreur instanceof ErreurMetier ? erreur.message : MESSAGE_ECHEC };
  }
}

/** Revérifie tout le fichier puis l'enregistre ; une trace d'audit par restaurant. */
export async function appliquerImportReleveAction(_etat: EtatImportReleve, formData: FormData): Promise<EtatImportReleve> {
  try {
    const contexte = await verifierPermission("restaurant.moderer");
    const contenu = await lireFichier(formData);
    if (typeof contenu !== "string") return contenu;
    const r = await appliquerImportReleve(contenu, formData.get("ecarts_confirmes") === "oui");
    for (const trace of r.traces) await journaliserActionSysteme(contexte, trace);
    if (r.traces.length > 0) revalidatePath("/system/catalogue/releve-prix");
    return r.ok ? { succes: r.message } : { erreur: r.message };
  } catch (erreur) {
    return { erreur: erreur instanceof ErreurMetier ? erreur.message : MESSAGE_ECHEC };
  }
}
