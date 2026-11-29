"use server";

import { revalidatePath } from "next/cache";
import { minimumCommandeSaisiValide } from "@/lib/commande/regles-commande";
import { lireDelaiPreparation } from "@/lib/commande/estimation";
import { creerClientServeur } from "@/lib/db/server";
import { obtenirContexteRestaurant } from "@/lib/auth/contexte";
import { televerserImage, supprimerImage, supprimerTeleversementOrphelin } from "@/lib/storage/images";
import { ErreurMetier } from "@/lib/contracts/erreurs";
import { estCouleurValide } from "@/lib/design/paletteMarque";
import { lireReglagesAssistance } from "@/lib/parametres/assistance";
import { analyserPosition } from "@/lib/restaurant/position";
import { moyensPaiementValides, normaliserMoyensPaiement } from "@/lib/restaurant/paiement";
import { lireCodeMarchand } from "@/lib/paiement/regles";
import type { Database } from "@/lib/db/database.types";

type MiseAJourRestaurant = Database["public"]["Tables"]["restaurants"]["Update"];

export interface EtatFormulaireProfil {
  erreur?: string;
  succes?: boolean;
}

export async function modifierProfilAction(
  _etatPrecedent: EtatFormulaireProfil,
  formData: FormData
): Promise<EtatFormulaireProfil> {
  const { membership } = await obtenirContexteRestaurant("/restaurant/profil");

  const horaires = String(formData.get("horaires") ?? "").trim();
  const consignes = String(formData.get("consignes") ?? "").trim();

  if (horaires.length > 500) {
    return { erreur: "Les horaires ne peuvent pas dépasser 500 caractères." };
  }
  if (consignes.length > 1000) {
    return { erreur: "Les consignes ne peuvent pas dépasser 1000 caractères." };
  }
  const delai = lireDelaiPreparation(formData.get("delai_preparation_minutes"));
  if (!delai.ok) {
    return { erreur: delai.message };
  }
  // Minimum de commande : champ absent (ancien formulaire) = inchangé ; sinon entier de 0 à 2 000 000 GNF.
  const minimumSaisi = formData.has("minimum_commande_gnf") ? minimumCommandeSaisiValide(String(formData.get("minimum_commande_gnf") ?? "").trim() || "0") : undefined;
  if (minimumSaisi === null) {
    return { erreur: "Le minimum de commande est un montant en GNF, entre 0 et 2 000 000." };
  }

  // Moyens de paiement déclarés : liste fermée, jamais une valeur libre.
  const moyensBruts = formData.getAll("moyens_paiement");
  if (!moyensPaiementValides(moyensBruts)) {
    return { erreur: "Moyen de paiement inconnu." };
  }
  const moyensPaiement = normaliserMoyensPaiement(moyensBruts);

  // Codes marchands (facultatifs) : un code n'a de sens que si le moyen de paiement correspondant est coché.
  const codeOrange = lireCodeMarchand(String(formData.get("code_orange") ?? ""));
  const codeMtn = lireCodeMarchand(String(formData.get("code_mtn") ?? ""));
  if (codeOrange === "invalide" || codeMtn === "invalide") {
    return { erreur: "Un code marchand contient 3 à 20 lettres ou chiffres, sans espace ni symbole." };
  }
  if (codeOrange && !moyensPaiement.includes("orange_money")) {
    return { erreur: "Cochez « Orange Money » dans les moyens de paiement pour utiliser ce code marchand." };
  }
  if (codeMtn && !moyensPaiement.includes("mtn_momo")) {
    return { erreur: "Cochez « MTN MoMo » dans les moyens de paiement pour utiliser ce code marchand." };
  }

  // Position sur carte : prise en compte seulement si l'administrateur a activé la fonction ET si le formulaire l'envoie.
  let position: ReturnType<typeof analyserPosition> | null = null;
  if (formData.has("latitude") && (await lireReglagesAssistance()).carteActive) {
    position = analyserPosition(String(formData.get("latitude") ?? ""), String(formData.get("longitude") ?? ""));
    if (!position.ok) {
      return { erreur: position.erreur };
    }
  }

  // Chaîne vide = pas de couleur d'accent (repli neutre) ; toute autre valeur
  // doit venir de la palette fermée — jamais un hex saisi librement.
  const couleurAccentBrut = String(formData.get("couleur_accent") ?? "").trim();
  if (couleurAccentBrut && !estCouleurValide(couleurAccentBrut)) {
    return { erreur: "Couleur invalide." };
  }
  const couleurAccent = couleurAccentBrut || null;

  const supabase = await creerClientServeur();

  // Photo et logo optionnels : gouvernés par l'appartenance au restaurant,
  // comme horaires/consignes — aucune permission système distincte requise.
  // Chacun est indépendant (on peut changer l'un sans l'autre).
  const payload: MiseAJourRestaurant = {
    horaires,
    consignes,
    delai_preparation_minutes: delai.valeur,
    ...(minimumSaisi !== undefined ? { minimum_commande_gnf: minimumSaisi } : {}),
    couleur_accent: couleurAccent,
    moyens_paiement: moyensPaiement,
  };
  if (position?.ok) {
    payload.latitude = position.position?.latitude ?? null;
    payload.longitude = position.position?.longitude ?? null;
  }
  const anciennesImages: { colonne: "photo_url" | "logo_url" }[] = [];

  for (const [champ, colonne, dossier] of [
    ["photo", "photo_url", "restaurants"],
    ["logo", "logo_url", "logos"],
  ] as const) {
    const fichier = formData.get(champ);
    if (fichier instanceof File && fichier.size > 0) {
      try {
        payload[colonne] = await televerserImage(fichier, dossier, membership.restaurant_id);
      } catch (erreur) {
        if (erreur instanceof ErreurMetier) {
          return { erreur: erreur.message };
        }
        return { erreur: "Impossible d'enregistrer l'image. Réessayez dans un instant." };
      }
      anciennesImages.push({ colonne });
    }
  }

  const { data: ancien } =
    anciennesImages.length > 0
      ? await supabase
          .from("restaurants")
          .select("photo_url, logo_url")
          .eq("id", membership.restaurant_id)
          .maybeSingle()
      : { data: null };

  const { error } = await supabase
    .from("restaurants")
    .update(payload)
    .eq("id", membership.restaurant_id);
  if (error) {
    for (const { colonne } of anciennesImages) {
      await supprimerTeleversementOrphelin(payload[colonne] as string | undefined);
    }
    return { erreur: "Impossible d'enregistrer les modifications. Réessayez dans un instant." };
  }

  // Codes marchands : ligne supprimée quand les deux sont vides, créée ou mise à jour sinon (RLS : membres seulement).
  if (codeOrange === null && codeMtn === null) {
    await supabase.from("restaurant_codes_marchand").delete().eq("restaurant_id", membership.restaurant_id);
  } else {
    const { error: erreurCodes } = await supabase.from("restaurant_codes_marchand").upsert({
      restaurant_id: membership.restaurant_id,
      orange: codeOrange,
      mtn: codeMtn,
      mis_a_jour_le: new Date().toISOString(),
    });
    if (erreurCodes) {
      return { erreur: "Le profil est enregistré, mais pas les codes marchands. Réessayez dans un instant." };
    }
  }

  for (const { colonne } of anciennesImages) {
    await supprimerImage(ancien?.[colonne] ?? null);
  }

  revalidatePath("/restaurant/profil", "layout");
  revalidatePath("/restaurant");
  return { succes: true };
}

export type ChampStatut = "ouvert" | "accepte_commandes";

export interface ResultatStatut {
  ok: boolean;
  erreur?: string;
}

/**
 * Statuts opérationnels, distincts : « ouvert » (le restaurant est ouvert) et
 * « accepte_commandes » (il prend des commandes en ce moment). Le statut n'est
 * considéré comme enregistré qu'après confirmation du serveur ; l'heure du
 * changement est posée par la base (trigger), jamais par le navigateur.
 */
export async function definirStatutRestaurantAction(
  champ: ChampStatut,
  valeur: boolean
): Promise<ResultatStatut> {
  if ((champ !== "ouvert" && champ !== "accepte_commandes") || typeof valeur !== "boolean") {
    return { ok: false, erreur: "Statut inconnu." };
  }
  const { membership } = await obtenirContexteRestaurant("/restaurant");
  const supabase = await creerClientServeur();

  const miseAJour: MiseAJourRestaurant = champ === "ouvert" ? { ouvert: valeur } : { accepte_commandes: valeur };
  const { data, error } = await supabase
    .from("restaurants")
    .update(miseAJour)
    .eq("id", membership.restaurant_id)
    .select("id");

  if (error || !data || data.length === 0) {
    return { ok: false, erreur: "Impossible d'enregistrer le changement. Réessayez dans un instant." };
  }

  revalidatePath("/restaurant");
  revalidatePath("/restaurant/profil", "layout");
  return { ok: true };
}
