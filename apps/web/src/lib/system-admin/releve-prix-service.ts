import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { creerClientAdmin } from "@/lib/db/admin";
import { lireTout } from "@/lib/db/lecture-complete";
import { estUuid } from "@/lib/commande/commun";
import { obtenirParametresApplication } from "@/lib/parametres/lire";
import { prixAConfirmer } from "@/lib/menu/prix-confirmation";
import type { TraceActionSysteme } from "./audit";
import { lireModeVente } from "./catalogue-restaurant-lecture";
import { lireReleve } from "./releve-prix-regles";

/**
 * Relevé de prix par l'équipe (09/12/2026). Réservé à `restaurant.moderer` (revérifié par l'action).
 * Ne s'applique qu'aux restaurants tenus par l'équipe (mode « speedfood ») OU de démonstration : un vrai restaurant autonome
 * garde la main sur ses prix. Tout est recalculé et vérifié ici : rien du navigateur n'est cru.
 * Un prix saisi est un prix relevé : il est enregistré ET reconfirmé (`prix_confirme_le`), même s'il est identique à l'ancien.
 */

const db = () => creerClientAdmin() as unknown as SupabaseClient;

export type ResultatReleve = { ok: true; message: string; trace: TraceActionSysteme } | { ok: false; message: string };

async function autorise(base: SupabaseClient, restaurantId: string): Promise<{ nom: string } | null> {
  const { data } = await base.from("restaurants").select("nom, mode_vente, donnees_demo").eq("id", restaurantId).maybeSingle();
  if (!data) return null;
  return lireModeVente(data.mode_vente) === "speedfood" || data.donnees_demo === true ? { nom: data.nom as string } : null;
}

export interface RestaurantReleve { id: string; nom: string; quartier: string; demo: boolean; plats: number; aJour: number }

export async function listerRestaurantsReleve(): Promise<RestaurantReleve[]> {
  const base = db();
  const [{ data: restos }, { data: plats }, parametres] = await Promise.all([
    base.from("restaurants").select("id, nom, donnees_demo, neighborhoods(nom)").or("mode_vente.eq.speedfood,donnees_demo.eq.true").order("nom").limit(500),
    lireTout<{ restaurant_id: string; prix_confirme_le: string | null }>((de, a) => base.from("menu_items").select("restaurant_id, prix_confirme_le").is("archive_le", null).order("id").range(de, a)),
    obtenirParametresApplication(),
  ]);
  const maintenant = new Date();
  const compte = new Map<string, { plats: number; aJour: number }>();
  for (const p of plats ?? []) {
    const c = compte.get(p.restaurant_id) ?? { plats: 0, aJour: 0 };
    c.plats++;
    if (!prixAConfirmer(p.prix_confirme_le, maintenant, parametres.prixFraicheurJours)) c.aJour++;
    compte.set(p.restaurant_id, c);
  }
  return ((restos ?? []) as unknown as Array<{ id: string; nom: string; donnees_demo: boolean; neighborhoods: { nom?: string } | null }>).map((r) => ({
    id: r.id, nom: r.nom, quartier: r.neighborhoods?.nom ?? "", demo: r.donnees_demo === true, plats: compte.get(r.id)?.plats ?? 0, aJour: compte.get(r.id)?.aJour ?? 0,
  }));
}

export interface PlatReleve { id: string; nom: string; prix: number; prixPromo: number | null; confirmeLe: string | null; aConfirmer: boolean }

export async function lirePlatsReleve(restaurantId: string): Promise<{ nom: string; plats: PlatReleve[] } | null> {
  if (!estUuid(restaurantId)) return null;
  const base = db();
  const resto = await autorise(base, restaurantId);
  if (!resto) return null;
  const [{ data }, parametres] = await Promise.all([
    base.from("menu_items").select("id, nom, prix, prix_promo, prix_confirme_le").eq("restaurant_id", restaurantId).is("archive_le", null).order("nom").order("id").limit(1000),
    obtenirParametresApplication(),
  ]);
  const maintenant = new Date();
  return {
    nom: resto.nom,
    plats: ((data ?? []) as Array<{ id: string; nom: string; prix: number; prix_promo: number | null; prix_confirme_le: string | null }>).map((p) => ({
      id: p.id, nom: p.nom, prix: p.prix, prixPromo: p.prix_promo, confirmeLe: p.prix_confirme_le, aConfirmer: prixAConfirmer(p.prix_confirme_le, maintenant, parametres.prixFraicheurJours),
    })),
  };
}

const PAR_LOT = 10;

export async function enregistrerReleve(restaurantId: string, champs: Array<[string, unknown]>): Promise<ResultatReleve> {
  if (!estUuid(restaurantId)) return { ok: false, message: "Établissement introuvable." };
  const base = db();
  if (!(await autorise(base, restaurantId))) {
    return { ok: false, message: "Cet établissement tient lui-même son catalogue : la saisie de prix est réservée aux restaurants Speedfood ou de démonstration." };
  }
  const { prixPlatMaxGnf } = await obtenirParametresApplication();
  const lu = lireReleve(champs, prixPlatMaxGnf);
  if (lu.tropDeLignes) return { ok: false, message: "Trop de prix d'un coup : enregistrez par groupes de 200 au plus." };
  if (lu.lignes.length === 0 && lu.erreurs.length === 0) return { ok: false, message: "Aucun prix saisi." };

  const { data } = await base.from("menu_items").select("id, nom, prix, prix_promo").eq("restaurant_id", restaurantId).is("archive_le", null).limit(1000);
  const plats = new Map(((data ?? []) as Array<{ id: string; nom: string; prix: number; prix_promo: number | null }>).map((p) => [p.id, p]));
  const erreurs = lu.erreurs.map((e) => `${plats.get(e.platId)?.nom ?? "Plat inconnu"} : ${e.message}`);
  for (const l of lu.lignes) {
    const p = plats.get(l.platId);
    if (!p) erreurs.push("Un plat n'appartient pas à cet établissement.");
    else if (p.prix_promo !== null && l.prix < p.prix_promo) erreurs.push(`${p.nom} : le prix promo (${p.prix_promo.toLocaleString("fr-FR")}) dépasse ce prix, retirez d'abord la promo.`);
  }
  if (erreurs.length > 0) return { ok: false, message: `Rien n'a été enregistré. ${erreurs.slice(0, 5).join(" ")}${erreurs.length > 5 ? ` (+ ${erreurs.length - 5} autres)` : ""}` };

  const maintenant = new Date().toISOString();
  let echecs = 0;
  for (let i = 0; i < lu.lignes.length; i += PAR_LOT) {
    const resultats = await Promise.all(lu.lignes.slice(i, i + PAR_LOT).map((l) =>
      base.from("menu_items").update({ prix: l.prix, prix_confirme_le: maintenant }).eq("id", l.platId).eq("restaurant_id", restaurantId).is("archive_le", null)));
    echecs += resultats.filter((r) => r.error).length;
  }
  if (echecs > 0) return { ok: false, message: `${echecs} prix sur ${lu.lignes.length} n'ont pas pu être enregistrés. Réessayez : les autres sont déjà pris en compte.` };

  const modifies = lu.lignes.filter((l) => plats.get(l.platId)?.prix !== l.prix).length;
  return {
    ok: true,
    message: `${lu.lignes.length} prix relevé${lu.lignes.length > 1 ? "s" : ""} enregistré${lu.lignes.length > 1 ? "s" : ""} dont ${modifies} modifié${modifies > 1 ? "s" : ""}.`,
    trace: { action: "catalogue.releve_prix", cibleType: "restaurants", cibleId: restaurantId, motif: `${lu.lignes.length} prix relevés, ${modifies} modifiés` },
  };
}
