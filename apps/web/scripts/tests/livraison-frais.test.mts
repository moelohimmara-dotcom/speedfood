import {
  REGLAGES_PAR_DEFAUT,
  calculerFraisLivraison,
  distanceRouteEstimeeKm,
  distanceVolOiseauKm,
  dureeEstimeeMinutes,
  libelleFrais,
  pointValide,
  reglagesValides,
  rayonEffectifKm,
  ZONES_PAR_DEFAUT,
  type ReglagesLivraison,
} from "../../src/lib/livraison/frais";

let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) {
    ko++;
    console.log(`ECHEC ${nom}\n   obtenu : ${JSON.stringify(obtenu)}\n   attendu: ${JSON.stringify(attendu)}`);
  } else {
    console.log(`OK    ${nom}`);
  }
}

// Points réels de Conakry (valeurs approchées) : Kaloum (centre) et Ratoma.
const kaloum = { latitude: 9.5092, longitude: -13.7122 };
const ratoma = { latitude: 9.6, longitude: -13.62 };

verifier("distance : un point avec lui-même = 0", distanceVolOiseauKm(kaloum, kaloum), 0);
const d = distanceVolOiseauKm(kaloum, ratoma);
verifier("distance : Kaloum-Ratoma entre 11 et 16 km à vol d'oiseau", d > 11 && d < 16, true);
verifier("distance : symétrique", Math.abs(distanceVolOiseauKm(kaloum, ratoma) - distanceVolOiseauKm(ratoma, kaloum)) < 1e-9, true);
verifier("distance de route estimée = 1,3 × vol d'oiseau", Math.abs(distanceRouteEstimeeKm(kaloum, ratoma) - 1.3 * d) < 1e-9, true);
verifier("point valide / hors bornes / NaN / absent", [pointValide(kaloum), pointValide({ latitude: 91, longitude: 0 }), pointValide({ latitude: Number.NaN, longitude: 0 }), pointValide(null)], [true, false, false, false]);

const r: ReglagesLivraison = { baseGnf: 5000, prixKmGnf: 2000, minimumGnf: 8000, gratuitDesGnf: null, rayonMaxKm: 10, arrondiGnf: 500 };

verifier("frais : 1 km = base + 1 km, mais le minimum s'applique (7 000 < 8 000)", calculerFraisLivraison(1, 30000, r), { ok: true, fraisGnf: 8000, distanceKm: 1, gratuite: false });
verifier("frais : 3 km = 5 000 + 6 000 = 11 000", calculerFraisLivraison(3, 30000, r), { ok: true, fraisGnf: 11000, distanceKm: 3, gratuite: false });
verifier("frais : arrondi au multiple de 500 supérieur (3,3 km = 11 600 -> 12 000)", calculerFraisLivraison(3.3, 30000, r), { ok: true, fraisGnf: 12000, distanceKm: 3.3, gratuite: false });
verifier("frais : exactement au rayon maximal accepté", calculerFraisLivraison(10, 30000, r), { ok: true, fraisGnf: 25000, distanceKm: 10, gratuite: false });
verifier("frais : au-delà du rayon refusé", calculerFraisLivraison(10.01, 30000, r), { ok: false, raison: "hors_rayon", distanceKm: 10.01, rayonMaxKm: 10 });
verifier("frais : distance 0 = minimum", calculerFraisLivraison(0, 30000, r), { ok: true, fraisGnf: 8000, distanceKm: 0, gratuite: false });

const gratuit = { ...r, gratuitDesGnf: 100000 };
verifier("gratuité : 99 999 GNF payant", (calculerFraisLivraison(3, 99999, gratuit) as { gratuite: boolean }).gratuite, false);
verifier("gratuité : 100 000 GNF offert", calculerFraisLivraison(3, 100000, gratuit), { ok: true, fraisGnf: 0, distanceKm: 3, gratuite: true });
verifier("gratuité : la distance hors rayon reste refusée même si la commande est grosse", calculerFraisLivraison(12, 500000, gratuit), { ok: false, raison: "hors_rayon", distanceKm: 12, rayonMaxKm: 10 });

verifier("montants entiers : jamais de virgule", Number.isInteger((calculerFraisLivraison(2.777, 30000, r) as { fraisGnf: number }).fraisGnf), true);
verifier("réglages invalides : base négative", calculerFraisLivraison(3, 30000, { ...r, baseGnf: -1 }), { ok: false, raison: "reglages_invalides" });
verifier("réglages invalides : prix au km à virgule", calculerFraisLivraison(3, 30000, { ...r, prixKmGnf: 1999.5 }), { ok: false, raison: "reglages_invalides" });
verifier("réglages invalides : rayon nul", calculerFraisLivraison(3, 30000, { ...r, rayonMaxKm: 0 }), { ok: false, raison: "reglages_invalides" });
verifier("réglages invalides : arrondi nul", reglagesValides({ ...r, arrondiGnf: 0 }), false);
verifier("distance négative ou NaN refusée", [calculerFraisLivraison(-1, 1000, r), calculerFraisLivraison(Number.NaN, 1000, r)], [{ ok: false, raison: "reglages_invalides" }, { ok: false, raison: "reglages_invalides" }]);
verifier("sous-total à virgule refusé", calculerFraisLivraison(3, 1000.5, r), { ok: false, raison: "reglages_invalides" });
verifier("réglages par défaut valides", reglagesValides(REGLAGES_PAR_DEFAUT), true);

verifier("libellé payant", libelleFrais({ ok: true, fraisGnf: 11000, distanceKm: 3, gratuite: false }).replace(/\s/g, " "), "Livraison : 11 000 GNF (3,0 km)");
verifier("libellé offert", libelleFrais({ ok: true, fraisGnf: 0, distanceKm: 3, gratuite: true }), "Livraison offerte (3,0 km)");

// Tarif par zone (lot C1, décision du 05/12/2026) : 10 000 GNF jusqu'à 2 km, 15 000 GNF jusqu'à 4 km, 20 000 GNF jusqu'à 7 km, 25 000 GNF jusqu'à 10 km.
const z: ReglagesLivraison = { ...REGLAGES_PAR_DEFAUT, zones: ZONES_PAR_DEFAUT };
verifier("zone 1 : 1,5 km = 10 000 GNF", calculerFraisLivraison(1.5, 40000, z), { ok: true, fraisGnf: 10000, distanceKm: 1.5, gratuite: false, zone: 1 });
verifier("zone 1 : 2 km pile reste en zone 1", calculerFraisLivraison(2, 40000, z), { ok: true, fraisGnf: 10000, distanceKm: 2, gratuite: false, zone: 1 });
verifier("zone 2 : 3 km = 15 000 GNF", calculerFraisLivraison(3, 40000, z), { ok: true, fraisGnf: 15000, distanceKm: 3, gratuite: false, zone: 2 });
verifier("zone 2 : 2,01 km passe en zone 2", calculerFraisLivraison(2.01, 40000, z), { ok: true, fraisGnf: 15000, distanceKm: 2.01, gratuite: false, zone: 2 });
verifier("zone 3 : 7 km = 20 000 GNF", calculerFraisLivraison(7, 40000, z), { ok: true, fraisGnf: 20000, distanceKm: 7, gratuite: false, zone: 3 });
verifier("zone 4 : 7,5 km = 25 000 GNF (les 7 à 10 km restent livrés)", calculerFraisLivraison(7.5, 40000, z), { ok: true, fraisGnf: 25000, distanceKm: 7.5, gratuite: false, zone: 4 });
verifier("au-delà de la zone 4 : refusée, rayon 10 km", calculerFraisLivraison(10.5, 40000, z), { ok: false, raison: "hors_rayon", distanceKm: 10.5, rayonMaxKm: 10 });
verifier("zones : gratuité respectée", calculerFraisLivraison(3, 100000, { ...z, gratuitDesGnf: 100000 }), { ok: true, fraisGnf: 0, distanceKm: 3, gratuite: true, zone: 2 });
verifier("zones : le minimum ne s'applique pas", calculerFraisLivraison(1, 0, { ...z, minimumGnf: 50000 }).ok && (calculerFraisLivraison(1, 0, { ...z, minimumGnf: 50000 }) as { fraisGnf: number }).fraisGnf, 10000);
verifier("rayon effectif : dernière zone", rayonEffectifKm(z), 10);
verifier("rayon effectif : sans zones, le rayon maximal", rayonEffectifKm(REGLAGES_PAR_DEFAUT), 10);
verifier("zones null : calcul à la distance inchangé", calculerFraisLivraison(3, 1000, { ...REGLAGES_PAR_DEFAUT, zones: null }), calculerFraisLivraison(3, 1000, REGLAGES_PAR_DEFAUT));
verifier("zones non croissantes refusées", reglagesValides({ ...z, zones: [{ jusquKm: 4, fraisGnf: 10000 }, { jusquKm: 2, fraisGnf: 15000 }] }), false);
verifier("zone à prix décimal refusée", reglagesValides({ ...z, zones: [{ jusquKm: 2, fraisGnf: 10000.5 }] }), false);
verifier("liste de zones vide refusée", reglagesValides({ ...z, zones: [] }), false);
verifier("zones par défaut valides", reglagesValides(z), true);
verifier("libellé avec zone", libelleFrais({ ok: true, fraisGnf: 15000, distanceKm: 3, gratuite: false, zone: 2 }).replace(/\s/g, " "), "Livraison : 15 000 GNF (zone 2, 3,0 km)");

verifier("durée : 3 km à 20 km/h = 9 min", dureeEstimeeMinutes(3, 20), 9);
verifier("durée : au moins 1 minute", dureeEstimeeMinutes(0.01, 30), 1);
verifier("durée : vitesse nulle = 0 (inconnue)", dureeEstimeeMinutes(3, 0), 0);

if (ko > 0) {
  console.log(`\n${ko} échec(s)`);
  process.exit(1);
}
