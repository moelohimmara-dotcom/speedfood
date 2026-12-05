import { estTypeCentre, groupeDuJour, ligneCentre, momentNotification, rangerNotifications, type NotificationLue } from "../../src/lib/client/centre-notifications-regles";

/** Centre de notifications du client (lot C5b) : textes, rangement par jour, « Nouveau » en tête. */
let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) {
    ko++;
    console.log(`ECHEC ${nom}\n   obtenu : ${JSON.stringify(obtenu)}\n   attendu: ${JSON.stringify(attendu)}`);
  } else {
    console.log(`OK    ${nom}`);
  }
}

const base = { id: 1, creeLe: "2026-12-05T13:00:00Z", nouvelle: true, etablissement: "Chez Mama Kadiatou" };
const cmd = (type: NotificationLue["type"], mode = "livraison"): NotificationLue => ({ ...base, type, commande: { id: "c", identifiant: "n° 2431", mode } });

verifier("commande acceptée", ligneCentre(cmd("acceptee")), { titre: "Commande n° 2431 acceptée", texte: "Chez Mama Kadiatou la prépare." });
verifier("terminée selon le mode : livrée, retirée, servie", ["livraison", "retrait", "sur_place"].map((m) => ligneCentre(cmd("terminee", m)).titre), ["Commande n° 2431 livrée", "Commande n° 2431 retirée", "Commande n° 2431 servie"]);
verifier("terminée : invitation à noter", ligneCentre(cmd("terminee")).texte, "Notez Chez Mama Kadiatou en 10 secondes.");
verifier("refusée : rien encaissé", ligneCentre(cmd("refusee")).texte, "Chez Mama Kadiatou ne peut pas l'honorer. Speedfood n'a rien encaissé.");
verifier("réservation confirmée : jour, heure, personnes", ligneCentre({ ...base, type: "reservation_confirmee", reservation: { id: "r", creneau: "2026-12-06T13:00:00Z", personnes: 4 } }), { titre: "Réservation confirmée", texte: "Chez Mama Kadiatou : Dimanche 6 décembre, 13 h 00, 4 personnes." });
verifier("établissement inconnu : repli neutre", ligneCentre({ ...cmd("acceptee"), etablissement: " " }).texte, "L'établissement la prépare.");
verifier("types reconnus, inconnu refusé", [estTypeCentre("prete"), estTypeCentre("reservation_refusee"), estTypeCentre("promo")], [true, true, false]);

const m = new Date("2026-12-05T15:00:00Z");
verifier("groupes : aujourd'hui, hier, cette semaine, plus ancien", ["2026-12-05T00:10:00Z", "2026-12-04T23:50:00Z", "2026-11-30T08:00:00Z", "2026-11-28T08:00:00Z"].map((d) => groupeDuJour(d, m)), ["Aujourd'hui", "Hier", "Cette semaine", "Plus ancien"]);
verifier("moment : heure seule aujourd'hui, jour et heure avant-hier", [momentNotification("2026-12-05T12:49:00Z", m), momentNotification("2026-12-03T13:20:00Z", m)], ["12 h 49", "Jeudi 3 décembre, 13 h 20"]);
const r = rangerNotifications([
  { id: 1, creeLe: "2026-12-05T13:00:00Z", nouvelle: false },
  { id: 2, creeLe: "2026-12-05T09:00:00Z", nouvelle: true },
  { id: 3, creeLe: "2026-12-03T09:00:00Z", nouvelle: false },
], m);
verifier("rangement : nouvelles en tête du jour, groupes vides omis", r.map((g) => [g.groupe, g.lignes.map((l) => l.id)]), [["Aujourd'hui", [2, 1]], ["Cette semaine", [3]]]);

if (ko > 0) {
  console.log(`\n${ko} échec(s).`);
  process.exit(1);
}
console.log("\nCentre de notifications vérifié.");
