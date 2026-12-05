import { COOKIE_ZONE, dansLaZone, lireZoneCookie, ligneCookieZone, serialiserZone, zoneDAbord, type ZoneMemorisee } from "../../src/lib/site/zone-choisie";

/** Zone choisie à l'arrivée (lot C3) : cookie lu côté navigateur, jamais une position, valeur invalide = rien de choisi. */

let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) {
    ko++;
    console.log(`ECHEC ${nom}\n   obtenu : ${JSON.stringify(obtenu)}\n   attendu: ${JSON.stringify(attendu)}`);
  } else {
    console.log(`OK    ${nom}`);
  }
}

const KIPE: ZoneMemorisee = { niveau: "quartier", id: "11111111-1111-4111-8111-111111111111", slug: "kipe", nom: "Kipé" };
const RATOMA: ZoneMemorisee = { niveau: "commune", id: "22222222-2222-4222-8222-222222222222", slug: "ratoma", nom: "Ratoma" };

const v = serialiserZone(KIPE)!;
verifier("aller-retour d'un quartier (accents gardés)", lireZoneCookie(`a=1; ${COOKIE_ZONE}=${v}; b=2`), KIPE);
verifier("aller-retour d'une commune", lireZoneCookie(`${COOKIE_ZONE}=${serialiserZone(RATOMA)}`), RATOMA);
verifier("« aucune » : écran passé sans choisir", [serialiserZone("aucune"), lireZoneCookie(`${COOKIE_ZONE}=aucune`)], ["aucune", "aucune"]);
verifier("pas de cookie", [lireZoneCookie(null), lireZoneCookie(""), lireZoneCookie("autre=1")], [null, null, null]);
verifier("valeurs invalides ignorées (niveau, identifiant, adresse, encodage cassé, nom vide)", [
  lireZoneCookie(`${COOKIE_ZONE}=${encodeURIComponent("pays|11111111-1111-4111-8111-111111111111|kipe|Kipé")}`),
  lireZoneCookie(`${COOKIE_ZONE}=${encodeURIComponent("quartier|pas-un-id|kipe|Kipé")}`),
  lireZoneCookie(`${COOKIE_ZONE}=${encodeURIComponent("quartier|11111111-1111-4111-8111-111111111111|Kipé!|Kipé")}`),
  lireZoneCookie(`${COOKIE_ZONE}=%E0%A4%A`),
  lireZoneCookie(`${COOKIE_ZONE}=${encodeURIComponent("quartier|11111111-1111-4111-8111-111111111111|kipe|  ")}`),
], [null, null, null, null, null]);
verifier("zone mal formée : rien n'est écrit", serialiserZone({ ...KIPE, id: "x" }), null);
verifier("un nom avec « | » reste entier", lireZoneCookie(`${COOKIE_ZONE}=${serialiserZone({ ...KIPE, nom: "A|B" })}`), { ...KIPE, nom: "A|B" });
verifier("ligne de cookie : un an, Lax, Secure en https seulement", [ligneCookieZone("aucune", true), ligneCookieZone("aucune", false)], [
  "sf_zone=aucune; Path=/; Max-Age=31536000; SameSite=Lax; Secure",
  "sf_zone=aucune; Path=/; Max-Age=31536000; SameSite=Lax",
]);

const r = (nom: string, quartierId: string, communeId: string) => ({ nom, quartierId, communeId, prefectureId: "p", regionId: "r" });
const liste = [r("A", "autre", "autre"), r("B", KIPE.id, RATOMA.id), r("C", "autre", RATOMA.id), r("D", KIPE.id, RATOMA.id)];
verifier("quartier : ceux du quartier d'abord, ordre gardé, aucun retiré", zoneDAbord(liste, KIPE).map((x) => x.nom), ["B", "D", "A", "C"]);
verifier("commune : ceux de la commune d'abord", zoneDAbord(liste, RATOMA).map((x) => x.nom), ["B", "C", "D", "A"]);
verifier("sans zone : ordre d'origine", zoneDAbord(liste, null).map((x) => x.nom), ["A", "B", "C", "D"]);
verifier("dansLaZone par niveau", [dansLaZone(liste[1], KIPE), dansLaZone(liste[2], KIPE), dansLaZone(liste[2], RATOMA)], [true, false, true]);

if (ko > 0) {
  console.log(`\n${ko} échec(s).`);
  process.exit(1);
}
console.log("\nZone choisie vérifiée.");
