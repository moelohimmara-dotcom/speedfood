import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { creerClientAdmin } from "@/lib/db/admin";
import { lireTout } from "@/lib/db/lecture-complete";
import { estUuid } from "@/lib/commande/commun";
import { obtenirParametresApplication } from "@/lib/parametres/lire";
import { prixAConfirmer } from "@/lib/menu/prix-confirmation";
import type { TraceActionSysteme } from "./audit";
import { lireModeVente } from "./catalogue-restaurant-lecture";
import { RELEVE_MAX_PLATS, lireReleve, type LigneReleve } from "./releve-prix-regles";
import { ecartPourcent, ecartSignale, lireFichierReleve } from "./releve-prix-fichier";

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

type PlatBase = { id: string; nom: string; prix: number; prix_promo: number | null };
type Preparation =
  | { ok: false; message: string }
  | { ok: true; nomResto: string; lignes: LigneReleve[]; plats: Map<string, PlatBase>; erreurs: string[] };

/** Contrôles communs à la saisie et à l'import : restaurant autorisé, prix valides, plats bien rattachés, promo respectée. Rien n'est écrit. */
async function preparer(base: SupabaseClient, restaurantId: string, champs: Array<[string, unknown]>): Promise<Preparation> {
  if (!estUuid(restaurantId)) return { ok: false, message: "Établissement introuvable." };
  const resto = await autorise(base, restaurantId);
  if (!resto) return { ok: false, message: "Cet établissement tient lui-même son catalogue : la saisie de prix est réservée aux restaurants Speedfood ou de démonstration." };
  const { prixPlatMaxGnf } = await obtenirParametresApplication();
  const lu = lireReleve(champs, prixPlatMaxGnf);
  if (lu.tropDeLignes) return { ok: false, message: `Trop de prix d'un coup : enregistrez par groupes de ${RELEVE_MAX_PLATS} au plus.` };
  if (lu.lignes.length === 0 && lu.erreurs.length === 0) return { ok: false, message: "Aucun prix saisi." };

  const { data } = await base.from("menu_items").select("id, nom, prix, prix_promo").eq("restaurant_id", restaurantId).is("archive_le", null).limit(1000);
  const plats = new Map(((data ?? []) as PlatBase[]).map((p) => [p.id, p]));
  const erreurs = lu.erreurs.map((e) => `${plats.get(e.platId)?.nom ?? "Plat inconnu"} : ${e.message}`);
  for (const l of lu.lignes) {
    const p = plats.get(l.platId);
    if (!p) erreurs.push("Un plat n'appartient pas à cet établissement.");
    else if (p.prix_promo !== null && l.prix < p.prix_promo) erreurs.push(`${p.nom} : le prix promo (${p.prix_promo.toLocaleString("fr-FR")}) dépasse ce prix, retirez d'abord la promo.`);
  }
  return { ok: true, nomResto: resto.nom, lignes: lu.lignes, plats, erreurs };
}

const resume = (erreurs: string[]) => `${erreurs.slice(0, 5).join(" ")}${erreurs.length > 5 ? ` (+ ${erreurs.length - 5} autres)` : ""}`;

export async function enregistrerReleve(restaurantId: string, champs: Array<[string, unknown]>): Promise<ResultatReleve> {
  const base = db();
  const p = await preparer(base, restaurantId, champs);
  if (!p.ok) return p;
  if (p.erreurs.length > 0) return { ok: false, message: `Rien n'a été enregistré. ${resume(p.erreurs)}` };

  const maintenant = new Date().toISOString();
  let echecs = 0;
  for (let i = 0; i < p.lignes.length; i += PAR_LOT) {
    const resultats = await Promise.all(p.lignes.slice(i, i + PAR_LOT).map((l) =>
      base.from("menu_items").update({ prix: l.prix, prix_confirme_le: maintenant }).eq("id", l.platId).eq("restaurant_id", restaurantId).is("archive_le", null)));
    echecs += resultats.filter((r) => r.error).length;
  }
  if (echecs > 0) return { ok: false, message: `${echecs} prix sur ${p.lignes.length} n'ont pas pu être enregistrés. Réessayez : les autres sont déjà pris en compte.` };

  const modifies = p.lignes.filter((l) => p.plats.get(l.platId)?.prix !== l.prix).length;
  return {
    ok: true,
    message: `${p.lignes.length} prix relevé${p.lignes.length > 1 ? "s" : ""} enregistré${p.lignes.length > 1 ? "s" : ""} dont ${modifies} modifié${modifies > 1 ? "s" : ""}.`,
    trace: { action: "catalogue.releve_prix", cibleType: "restaurants", cibleId: restaurantId, motif: `${p.lignes.length} prix relevés, ${modifies} modifiés` },
  };
}

/* ---------- Import d'un fichier tableau ---------- */

export interface LigneApercu { restaurant: string; plat: string; ancien: number; nouveau: number; ecart: number | null; signale: boolean }
export interface ApercuImport { restaurants: number; prix: number; modifies: number; signales: number; erreurs: string[]; lignes: LigneApercu[] }

/** Contrôle tout le fichier sans rien écrire : lignes reconnues, écarts, erreurs. Relancé tel quel avant toute écriture. */
async function analyserFichier(base: SupabaseClient, contenu: unknown): Promise<{ erreur: string } | { apercu: ApercuImport; groupes: Array<{ restaurantId: string; champs: Array<[string, unknown]> }> }> {
  const lu = lireFichierReleve(contenu);
  if ("erreur" in lu) return lu;
  const parResto = new Map<string, Array<[string, unknown]>>();
  for (const l of lu.lignes) parResto.set(l.restaurantId, [...(parResto.get(l.restaurantId) ?? []), [`prix_${l.platId}`, l.brut]]);
  const erreurs = lu.doublons.map((n) => `Ligne ${n} : ce plat apparaît déjà plus haut dans le fichier.`);
  if (parResto.size === 0 && erreurs.length === 0) return { erreur: "Aucun prix relevé dans le fichier : la colonne prix_releve est vide." };

  const groupes: Array<{ restaurantId: string; champs: Array<[string, unknown]> }> = [];
  for (const [restaurantId, champs] of parResto) for (let i = 0; i < champs.length; i += RELEVE_MAX_PLATS) groupes.push({ restaurantId, champs: champs.slice(i, i + RELEVE_MAX_PLATS) });

  const lignes: LigneApercu[] = [];
  let prix = 0;
  let modifies = 0;
  for (let i = 0; i < groupes.length; i += 5) {
    const preparations = await Promise.all(groupes.slice(i, i + 5).map((g) => preparer(base, g.restaurantId, g.champs)));
    preparations.forEach((p, k) => {
      if (!p.ok) { erreurs.push(`Restaurant ${groupes[i + k].restaurantId.slice(0, 8)} : ${p.message}`); return; }
      p.erreurs.forEach((e) => erreurs.push(`${p.nomResto} : ${e}`));
      for (const l of p.lignes) {
        const ancien = p.plats.get(l.platId)?.prix;
        if (ancien === undefined) continue;
        prix++;
        if (ancien !== l.prix) { modifies++; lignes.push({ restaurant: p.nomResto, plat: p.plats.get(l.platId)!.nom, ancien, nouveau: l.prix, ecart: ecartPourcent(ancien, l.prix), signale: ecartSignale(ancien, l.prix) }); }
      }
    });
  }
  lignes.sort((a, b) => Number(b.signale) - Number(a.signale) || Math.abs(b.ecart ?? 1e9) - Math.abs(a.ecart ?? 1e9));
  return { apercu: { restaurants: parResto.size, prix, modifies, signales: lignes.filter((l) => l.signale).length, erreurs, lignes: lignes.slice(0, 300) }, groupes };
}

export async function apercuImportReleve(contenu: unknown): Promise<{ ok: true; apercu: ApercuImport } | { ok: false; message: string }> {
  const r = await analyserFichier(db(), contenu);
  return "erreur" in r ? { ok: false, message: r.erreur } : { ok: true, apercu: r.apercu };
}

/** Écrit le fichier : refusé en bloc s'il contient une erreur, ou un écart signalé non confirmé. Une trace d'audit par restaurant. */
export async function appliquerImportReleve(contenu: unknown, ecartsConfirmes: boolean): Promise<{ ok: true; message: string; traces: TraceActionSysteme[] } | { ok: false; message: string; traces: TraceActionSysteme[] }> {
  const base = db();
  const r = await analyserFichier(base, contenu);
  if ("erreur" in r) return { ok: false, message: r.erreur, traces: [] };
  if (r.apercu.erreurs.length > 0) return { ok: false, message: `Rien n'a été enregistré : corrigez le fichier. ${resume(r.apercu.erreurs)}`, traces: [] };
  if (r.apercu.signales > 0 && !ecartsConfirmes) return { ok: false, message: `${r.apercu.signales} écart(s) supérieur(s) à 50 % : cochez la confirmation pour les enregistrer.`, traces: [] };
  const traces: TraceActionSysteme[] = [];
  let faits = 0;
  for (const g of r.groupes) {
    const e = await enregistrerReleve(g.restaurantId, g.champs);
    if (!e.ok) return { ok: false, message: `${faits} prix déjà enregistrés, puis l'import s'est arrêté : ${e.message}`, traces };
    traces.push(e.trace);
    faits += g.champs.length;
  }
  return { ok: true, message: `${faits} prix relevés enregistrés (${r.apercu.modifies} modifiés) pour ${r.apercu.restaurants} restaurant${r.apercu.restaurants > 1 ? "s" : ""}.`, traces };
}

/* ---------- Tableau à remplir ---------- */

export async function lireModeleReleve(restaurantId: string | null): Promise<Array<(string | number)[]> | null> {
  const base = db();
  const restos = await listerRestaurantsReleve();
  const cibles = restaurantId ? restos.filter((r) => r.id === restaurantId) : restos;
  if (restaurantId && cibles.length === 0) return null;
  const parId = new Map(cibles.map((r) => [r.id, r]));
  const { data, error } = await lireTout<{ id: string; restaurant_id: string; nom: string; prix: number }>((de, a) =>
    base.from("menu_items").select("id, restaurant_id, nom, prix").is("archive_le", null).in("restaurant_id", [...parId.keys()]).order("restaurant_id").order("nom").order("id").range(de, a));
  if (error) return null;
  return (data ?? []).map((p) => {
    const r = parId.get(p.restaurant_id)!;
    return [p.restaurant_id, r.nom, r.quartier, p.id, p.nom, p.prix, ""];
  });
}
