// Pur, sans dépendance serveur : testable seul (npm run test:unit). Centre de notifications du client (lot C5b, compléments écran 7).
import { heureEnMots, jourEnMots } from "./espace";

export const TYPES_CENTRE = ["acceptee", "prete", "refusee", "annulee", "terminee", "reservation_confirmee", "reservation_refusee", "reservation_annulee"] as const;
export type TypeCentre = (typeof TYPES_CENTRE)[number];

export function estTypeCentre(v: unknown): v is TypeCentre {
  return typeof v === "string" && (TYPES_CENTRE as readonly string[]).includes(v);
}

/** Ce que l'on sait d'une notification au moment de l'afficher. Le texte n'est jamais stocké : il est composé ici. */
export interface NotificationLue {
  id: number;
  type: TypeCentre;
  creeLe: string;
  nouvelle: boolean;
  etablissement: string;
  /** Commande : identifiant affiché (« n° 2431 » ou la référence) et mode. */
  commande?: { id: string; identifiant: string; mode: string };
  /** Réservation : créneau (ISO) et nombre de personnes. */
  reservation?: { id: string; creneau: string; personnes: number };
}

export interface LigneCentre {
  titre: string;
  texte: string;
}

/** Titre et phrase d'une notification, en mots simples ; jamais de montant ni d'adresse. */
export function ligneCentre(n: NotificationLue): LigneCentre {
  const etab = n.etablissement.trim().slice(0, 60) || "L'établissement";
  const cmd = n.commande ? `Commande ${n.commande.identifiant}` : "Votre commande";
  const livraison = n.commande?.mode === "livraison";
  switch (n.type) {
    case "acceptee":
      return { titre: `${cmd} acceptée`, texte: `${etab} la prépare.` };
    case "prete":
      return { titre: `${cmd} prête`, texte: livraison ? `${etab} l'a préparée, la livraison se prépare.` : `Elle vous attend chez ${etab}.` };
    case "refusee":
      return { titre: `${cmd} refusée`, texte: `${etab} ne peut pas l'honorer. Speedfood n'a rien encaissé.` };
    case "annulee":
      return { titre: `${cmd} annulée`, texte: `Votre commande chez ${etab} a été annulée.` };
    case "terminee":
      return { titre: `${cmd} ${livraison ? "livrée" : n.commande?.mode === "sur_place" ? "servie" : "retirée"}`, texte: `Notez ${etab} en 10 secondes.` };
    case "reservation_confirmee":
    case "reservation_refusee":
    case "reservation_annulee": {
      const r = n.reservation;
      const quand = r ? `${jourEnMots(r.creneau)}, ${heureEnMots(r.creneau)}, ${r.personnes} ${r.personnes > 1 ? "personnes" : "personne"}.` : "";
      const titre = n.type === "reservation_confirmee" ? "Réservation confirmée" : n.type === "reservation_refusee" ? "Réservation refusée" : "Réservation annulée par l'établissement";
      return { titre, texte: `${etab}${quand ? ` : ${quand}` : "."}` };
    }
  }
}

export type GroupeJour = "Aujourd'hui" | "Hier" | "Cette semaine" | "Plus ancien";

/** Rangement par jour, à l'heure de Conakry (UTC). */
export function groupeDuJour(iso: string, maintenant: Date): GroupeJour {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "Plus ancien";
  const jour = (x: number) => Math.floor(x / 86_400_000);
  const ecart = jour(maintenant.getTime()) - jour(t);
  if (ecart <= 0) return "Aujourd'hui";
  if (ecart === 1) return "Hier";
  if (ecart < 7) return "Cette semaine";
  return "Plus ancien";
}

/** Moment affiché : l'heure aujourd'hui et hier, sinon le jour et l'heure. */
export function momentNotification(iso: string, maintenant: Date): string {
  const g = groupeDuJour(iso, maintenant);
  return g === "Aujourd'hui" || g === "Hier" ? heureEnMots(iso) : `${jourEnMots(iso, maintenant)}, ${heureEnMots(iso)}`;
}

/** Les groupes non vides, dans l'ordre, les non lues en tête de chaque groupe puis les plus récentes. */
export function rangerNotifications<T extends { creeLe: string; nouvelle: boolean }>(liste: readonly T[], maintenant: Date): { groupe: GroupeJour; lignes: T[] }[] {
  const ordre: GroupeJour[] = ["Aujourd'hui", "Hier", "Cette semaine", "Plus ancien"];
  return ordre
    .map((groupe) => ({
      groupe,
      lignes: liste
        .filter((n) => groupeDuJour(n.creeLe, maintenant) === groupe)
        .sort((a, b) => Number(b.nouvelle) - Number(a.nouvelle) || Date.parse(b.creeLe) - Date.parse(a.creeLe)),
    }))
    .filter((g) => g.lignes.length > 0);
}
