"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { creerClientServeur } from "@/lib/db/server";
import { VERSION_ACCORD, type Activite, type SujetChoix } from "./regles";
import { lireChoix, noterActivite, supprimerActivite } from "./service";

async function session() {
  const supabase = await creerClientServeur();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? { id: user.id, db: supabase as unknown as SupabaseClient } : null;
}

/** Écrit avec la session du client (sa policy) : il ne peut ajouter que ses propres choix. */
async function ajouterChoix(s: { id: string; db: SupabaseClient }, sujet: SujetChoix, accorde: boolean): Promise<boolean> {
  const { error } = await s.db.from("consentements_clients").insert({ utilisateur_id: s.id, sujet, accorde, version_texte: VERSION_ACCORD, source: "site" });
  return !error;
}

/** Faut-il poser la question ? `null` : visiteur (on redemandera après sa connexion). */
export async function doitDemanderAccordAction(): Promise<boolean | null> {
  const s = await session();
  if (!s) return null;
  const choix = await lireChoix(s.id);
  return choix !== null && choix.activite === null;
}

export async function accepterActiviteAction(): Promise<boolean> {
  const s = await session();
  return s ? ajouterChoix(s, "activite", true) : false;
}

export type EtatDonnees = { erreur?: string; succes?: string };

export async function enregistrerDonneesAction(_prec: EtatDonnees, formulaire: FormData): Promise<EtatDonnees> {
  const s = await session();
  if (!s) return { erreur: "Connectez-vous pour régler vos données." };
  const choix = await lireChoix(s.id);
  if (!choix) return { erreur: "Ces réglages sont momentanément indisponibles." };
  const activite = formulaire.get("activite") === "on";
  const offres = formulaire.get("offres") === "on";
  if (activite !== (choix.activite === true) && !(await ajouterChoix(s, "activite", activite))) return { erreur: "Impossible d'enregistrer. Réessayez dans un instant." };
  if (offres !== choix.offres && !(await ajouterChoix(s, "offres", offres))) return { erreur: "Impossible d'enregistrer. Réessayez dans un instant." };
  revalidatePath("/compte/preferences");
  return { succes: "Réglages enregistrés." };
}

export async function effacerHistoriqueAction(): Promise<EtatDonnees> {
  const s = await session();
  if (!s) return { erreur: "Connectez-vous pour effacer votre historique." };
  if (!(await supprimerActivite(s.id)) || !(await ajouterChoix(s, "effacement", true))) return { erreur: "L'effacement a échoué. Réessayez dans un instant." };
  return { succes: "Historique effacé." };
}

export async function noterActiviteAction(activite: Activite): Promise<void> {
  const s = await session();
  if (s) await noterActivite(s.id, activite);
}
