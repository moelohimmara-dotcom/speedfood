// Lot C1 (décisions du 05/12/2026) : référence globale, reconfirmation des prix à 7 jours, commission de 10 %.
import { formaterReferenceGlobale, lireReferenceGlobale } from "@speedfood/shared/commande/reference-globale";
import { PRIX_FRAICHEUR_JOURS_DEFAUT, prixAConfirmer } from "@speedfood/shared/menu/prix-confirmation";
import { COMMISSION_SPEEDFOOD_PERMILLE_DEFAUT, tauxCommissionDepuisPermille } from "@speedfood/shared/paiement/commission";
import { TAUX_COMMISSION_DEFAUT, calculerCommission } from "../../src/lib/system-admin/finances-regles";
import { calculerRepartition } from "../../src/lib/paiement/en-ligne/repartition";
import { FRAIS_SPEEDFOOD_COMMANDE_GNF_DEFAUT } from "@speedfood/shared/paiement/commission";

let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) {
    ko++;
    console.log(`ECHEC ${nom}\n   obtenu : ${JSON.stringify(obtenu)}\n   attendu: ${JSON.stringify(attendu)}`);
  } else {
    console.log(`OK    ${nom}`);
  }
}
const leve = (f: () => unknown) => { try { f(); return false; } catch { return true; } };

// ---- référence globale
const le5 = new Date("2026-12-05T11:58:00Z");
verifier("référence : exemple des maquettes", formaterReferenceGlobale(le5, "MK", 31), "SF-261205-MK-031");
verifier("référence : 4 caractères et 3 chiffres", formaterReferenceGlobale(le5, "BTAO", 7), "SF-261205-BTAO-007");
verifier("référence : au-delà de 999, pas de troncature", formaterReferenceGlobale(le5, "MK2", 1234), "SF-261205-MK2-1234");
verifier("référence : date UTC (23 h 30 UTC reste le jour même)", formaterReferenceGlobale(new Date("2026-12-31T23:30:00Z"), "MK", 1), "SF-261231-MK-001");
verifier("référence : code en minuscules refusé", leve(() => formaterReferenceGlobale(le5, "mk", 1)), true);
verifier("référence : numéro 0 refusé", leve(() => formaterReferenceGlobale(le5, "MK", 0)), true);
verifier("lecture : saisie en minuscules et espaces", lireReferenceGlobale(" sf-261205-mk-031 "), { jour: "2026-12-05", codeEtablissement: "MK", numeroCourt: 31 });
verifier("lecture : ancienne référence ignorée", lireReferenceGlobale("SF-4KVB9"), null);
verifier("lecture : date impossible refusée", lireReferenceGlobale("SF-261332-MK-001"), null);
verifier("lecture : aller-retour", lireReferenceGlobale(formaterReferenceGlobale(le5, "GC", 17)), { jour: "2026-12-05", codeEtablissement: "GC", numeroCourt: 17 });

// ---- prix à reconfirmer après 7 jours
const maintenant = new Date("2026-12-05T12:00:00Z");
verifier("prix : seuil par défaut 7 jours", PRIX_FRAICHEUR_JOURS_DEFAUT, 7);
verifier("prix : jamais confirmé = à confirmer", prixAConfirmer(null, maintenant), true);
verifier("prix : date illisible = à confirmer", prixAConfirmer("pas une date", maintenant), true);
verifier("prix : confirmé il y a 6 jours = frais", prixAConfirmer("2026-11-29T12:00:00Z", maintenant), false);
verifier("prix : 7 jours pile = encore frais", prixAConfirmer("2026-11-28T12:00:00Z", maintenant), false);
verifier("prix : 7 jours et 1 minute = à confirmer", prixAConfirmer("2026-11-28T11:59:00Z", maintenant), true);
verifier("prix : seuil réglé à 14 jours", prixAConfirmer("2026-11-25T12:00:00Z", maintenant, 14), false);
verifier("prix : date future = frais", prixAConfirmer("2026-12-06T12:00:00Z", maintenant), false);

// ---- commission 10 % du sous-total, une seule source
verifier("commission : repli 100 pour mille", COMMISSION_SPEEDFOOD_PERMILLE_DEFAUT, 100);
verifier("commission : taux de repli des finances = 0,10", TAUX_COMMISSION_DEFAUT, 0.1);
verifier("commission : 10 % de 60 000 GNF", calculerCommission(60000), 6000);
verifier("commission : valeur en base respectée", tauxCommissionDepuisPermille(80), 0.08);
verifier("commission : 0 en base respecté (choix de la console)", tauxCommissionDepuisPermille(0), 0);
verifier("commission : ligne absente = repli 10 %", tauxCommissionDepuisPermille(undefined), 0.1);
verifier("commission : valeur hors bornes = repli 10 %", tauxCommissionDepuisPermille(1500), 0.1);

// Le prélèvement réel du paiement : 10 % du repas et rien d'autre (frais fixe retiré).
{
  const r = calculerRepartition({ repasGnf: 30000, fraisLivraisonGnf: 15000, livraisonPar: "restaurant", fraisSpeedfoodGnf: FRAIS_SPEEDFOOD_COMMANDE_GNF_DEFAUT, tauxCommissionPermille: COMMISSION_SPEEDFOOD_PERMILLE_DEFAUT, tauxFraisMobilePermille: 0 });
  verifier("paiement : frais fixe de repli à 0", FRAIS_SPEEDFOOD_COMMANDE_GNF_DEFAUT, 0);
  verifier("paiement : 30 000 GNF de repas = 3 000 GNF pour Speedfood (10 %)", r.ok && r.repartition.speedfoodBrutGnf, 3000);
  verifier("paiement : le restaurant garde 27 000 GNF + la livraison de zone 2", r.ok && r.repartition.restaurantGnf, 42000);
}

if (ko > 0) {
  console.log(`\n${ko} échec(s)`);
  process.exit(1);
}
