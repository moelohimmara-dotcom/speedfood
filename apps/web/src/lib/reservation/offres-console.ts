import {
  HEURE_DEBUT_OFFRE_MIN, HEURE_FIN_OFFRE_MAX, heureOffre, lireCorpsCreationOffre,
  type OffreDuJour, type OffreRestaurant, type ValeursOffre,
} from "../contracts/offres-creneau";
import { PAS_CRENEAU_MINUTES } from "../contracts/reservation";

/**
 * Aides PURES des offres sur créneau côté site (lot 1c The Fork) : préparation du formulaire du restaurateur, résumé lisible d'une offre, heures d'une offre pour le client.
 * Aucune règle ici qui ne soit déjà dans le contrat : la forme est vérifiée par `lireCorpsCreationOffre`, les bornes de la remise et les chevauchements par l'API et la base.
 */

export const NOMS_JOURS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"] as const;

/** Heures proposées dans le formulaire du restaurateur : 10:00 à 23:00, tous les quarts d'heure. */
export function heuresPossiblesOffre(): { minutes: number; libelle: string }[] {
  const liste: { minutes: number; libelle: string }[] = [];
  for (let m = HEURE_DEBUT_OFFRE_MIN; m <= HEURE_FIN_OFFRE_MAX; m += PAS_CRENEAU_MINUTES) liste.push({ minutes: m, libelle: heureOffre(m) });
  return liste;
}

/** Remises proposées : des bornes de l'équipe, par paliers de 5. */
export function remisesPossibles(min: number, max: number): number[] {
  const liste: number[] = [];
  for (let p = Math.ceil(min / 5) * 5; p <= max; p += 5) liste.push(p);
  return liste;
}

export type PreparationOffre = { ok: true; corps: ValeursOffre } | { ok: false; message: string };

const entierOuNaN = (t: string) => (/^\d{1,6}$/.test(t.trim()) ? Number(t.trim()) : Number.NaN);

/** Champs du formulaire → corps de création, vérifié par le contrat (un seul jeu de règles). */
export function construireOffre(champ: (nom: string) => string, jours: string[]): PreparationOffre {
  const type = champ("type");
  const remise = type === "remise_pourcentage";
  const lu = lireCorpsCreationOffre({
    type,
    pourcentage: remise ? entierOuNaN(champ("pourcentage")) : null,
    portee: remise ? champ("portee") : null,
    articleOffert: remise ? null : champ("articleOffert"),
    jours: jours.map(Number),
    heureDebutMin: entierOuNaN(champ("heureDebutMin")),
    heureFinMin: entierOuNaN(champ("heureFinMin")),
    couvertsParJour: entierOuNaN(champ("couvertsParJour")),
    personnesMin: champ("personnesMin").trim() === "" ? 1 : entierOuNaN(champ("personnesMin")),
    debutLe: champ("debutLe"),
    finLe: champ("finLe"),
  });
  return lu.ok ? { ok: true, corps: lu.valeurs } : { ok: false, message: lu.message };
}

function dateCourte(jour: string): string {
  return new Date(`${jour}T00:00:00.000Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function libelleJours(jours: readonly number[]): string {
  return jours.length === 7 ? "Tous les jours" : jours.map((j) => NOMS_JOURS[j - 1]).join(", ");
}

export type EtatOffre = "active" | "a_venir" | "terminee" | "arretee";

export function etatOffre(o: OffreRestaurant, aujourdhui: string): EtatOffre {
  if (o.arretee) return "arretee";
  if (o.finLe < aujourdhui) return "terminee";
  return o.debutLe > aujourdhui ? "a_venir" : "active";
}

const LIBELLES_ETAT: Record<EtatOffre, string> = { active: "En cours", a_venir: "À venir", terminee: "Terminée", arretee: "Arrêtée" };
export const libelleEtatOffre = (e: EtatOffre) => LIBELLES_ETAT[e];

/** Une ligne lisible : jours, heures, période, places. */
export function resumeOffre(o: OffreRestaurant): string {
  const places = `${o.couvertsParJour} ${o.couvertsParJour === 1 ? "place" : "places"} par jour`;
  return `${libelleJours(o.jours)} · ${heureOffre(o.heureDebutMin)} à ${heureOffre(o.heureFinMin)} · du ${dateCourte(o.debutLe)} au ${dateCourte(o.finLe)} · ${places}`;
}

/** Pour le client : « de 15:00 à 17:00 · 4 places restantes ». */
export function resumeOffreDuJour(o: OffreDuJour): string {
  const places = o.placesRestantes === 0 ? "complète" : `${o.placesRestantes} ${o.placesRestantes === 1 ? "place restante" : "places restantes"}`;
  return `de ${heureOffre(o.heureDebutMin)} à ${heureOffre(o.heureFinMin)} · ${places}`;
}

/** Les heures du formulaire client (« HH:MM ») qui tombent dans la plage de l'offre (fin exclue, comme la base). */
export function heuresDansOffre(heures: readonly string[], o: Pick<OffreDuJour, "heureDebutMin" | "heureFinMin">): string[] {
  return heures.filter((h) => {
    const [hh, mm] = h.split(":").map(Number);
    const m = hh * 60 + mm;
    return m >= o.heureDebutMin && m < o.heureFinMin;
  });
}
