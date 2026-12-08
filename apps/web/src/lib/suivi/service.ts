import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { creerClientAdmin } from "@/lib/db/admin";
import { ligneActivite, type Activite, type SujetChoix } from "./regles";

const admin = () => creerClientAdmin() as unknown as SupabaseClient;

export interface ChoixDonnees {
  /** `null` : jamais demandé. */
  activite: boolean | null;
  offres: boolean;
  /** Dernier « Effacer mon historique » : les commandes antérieures ne servent plus aux suggestions. */
  effaceLe: string | null;
}

/** `null` : lecture impossible (table pas encore créée, panne) ; rien n'est alors demandé ni enregistré. */
export async function lireChoix(utilisateurId: string): Promise<ChoixDonnees | null> {
  try {
    const dernier = (sujet: SujetChoix) =>
      admin().from("consentements_clients").select("accorde, cree_le").eq("utilisateur_id", utilisateurId).eq("sujet", sujet).order("id", { ascending: false }).limit(1);
    const [activite, offres, effacement] = await Promise.all([dernier("activite"), dernier("offres"), dernier("effacement")]);
    if (activite.error || offres.error || effacement.error) return null;
    return {
      activite: activite.data?.[0]?.accorde ?? null,
      offres: offres.data?.[0]?.accorde === true,
      effaceLe: effacement.data?.[0]?.cree_le ?? null,
    };
  } catch {
    return null;
  }
}

/** N'enregistre RIEN sans accord en cours. Ne lève jamais. */
export async function noterActivite(utilisateurId: string, activite: Activite): Promise<void> {
  try {
    const ligne = ligneActivite(utilisateurId, activite);
    if (!ligne || (await lireChoix(utilisateurId))?.activite !== true) return;
    const { error } = await admin().from("activite_clients").insert(ligne);
    if (error) console.error("activite_echec", { code: error.code });
  } catch {
    console.error("activite_echec", { code: "exception" });
  }
}

export async function supprimerActivite(utilisateurId: string): Promise<boolean> {
  const { error } = await admin().from("activite_clients").delete().eq("utilisateur_id", utilisateurId);
  return !error;
}
