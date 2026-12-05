import { identifiantCommande, etatEnCoursEnMots, heureEnMots, jourEnMots, numeroAffiche, resumeArticles, LIBELLES_MODE_PREFERE, MODES_PREFERES, formaterDateCommande, formaterMontantClient, libellePaiementClient, libelleStatutCommandeClient, lireModePrefere, validerAdresseClient } from "../../src/lib/client/espace";

let ko = 0;
function verifier(nom: string, obtenu: unknown, attendu: unknown) {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) {
    ko++;
    console.log(`ECHEC ${nom}\n   obtenu : ${JSON.stringify(obtenu)}\n   attendu: ${JSON.stringify(attendu)}`);
  } else {
    console.log(`OK    ${nom}`);
  }
}

verifier("statuts en cours : attente, acceptée, prête", ["en_attente", "acceptee", "prete"].map((s) => libelleStatutCommandeClient(s, "retrait").enCours), [true, true, true]);
verifier("statuts terminés : terminée, refusée, annulée", ["terminee", "refusee", "annulee"].map((s) => libelleStatutCommandeClient(s, "retrait").enCours), [false, false, false]);
verifier("terminée : « Livrée », « Servie » ou « Remise » selon le mode", ["livraison", "sur_place", "retrait"].map((m) => libelleStatutCommandeClient("terminee", m).libelle), ["Livrée", "Servie", "Remise"]);
verifier("prête en livraison : le client sait qu'elle part", libelleStatutCommandeClient("prete", "livraison").libelle, "Prête, en cours de livraison");
verifier("refusée et annulée : ton d'alerte ; acceptée : ton positif", [libelleStatutCommandeClient("refusee", "retrait").ton, libelleStatutCommandeClient("annulee", "retrait").ton, libelleStatutCommandeClient("acceptee", "retrait").ton], ["danger", "danger", "succes"]);
verifier("statut inconnu : neutre, jamais d'exception", libelleStatutCommandeClient("n_importe_quoi", "retrait"), { libelle: "Statut inconnu", ton: "neutre", enCours: false });

verifier("paiement : en ligne, classique, déclaré, espèces, contesté, rien", [
  libellePaiementClient("recu", "speedfood"),
  libellePaiementClient("recu", "orange_money"),
  libellePaiementClient("declare", "mtn_momo"),
  libellePaiementClient("especes", "especes"),
  libellePaiementClient("non_recu", "orange_money"),
  libellePaiementClient("non_demande", null),
], ["Payée en ligne", "Payée", "Paiement déclaré, en attente de confirmation du restaurant", "À régler en espèces", "Paiement non retrouvé par le restaurant", null]);

verifier("date : jour, mois abrégé, année, heure de Conakry", formaterDateCommande("2026-10-21T14:05:00Z"), "21 oct. 2026 à 14:05");
verifier("date : début d'année et minuit", formaterDateCommande("2027-01-01T00:07:00Z"), "1 janv. 2027 à 00:07");
verifier("date illisible : texte vide, pas d'exception", formaterDateCommande("pas une date"), "");
verifier("montant : milliers séparés, GNF, jamais négatif", [formaterMontantClient(25000), formaterMontantClient(1500), formaterMontantClient(999), formaterMontantClient(-5)], ["25 000 GNF", "1 500 GNF", "999 GNF", "0 GNF"]);

verifier("adresse valide : espaces nettoyés", validerAdresseClient("  Maison  ", " Kaloum,   près du marché "), { ok: true, libelle: "Maison", adresse: "Kaloum, près du marché" });
verifier("adresse : nom trop court ou trop long, adresse trop courte ou trop longue refusés", [
  validerAdresseClient("X", "Kaloum, près du marché").ok,
  validerAdresseClient("N".repeat(31), "Kaloum, près du marché").ok,
  validerAdresseClient("Maison", "abc").ok,
  validerAdresseClient("Maison", "a".repeat(301)).ok,
], [false, false, false, false]);
verifier("adresse : les messages d'erreur disent quoi faire", [validerAdresseClient("X", "Kaloum, près du marché"), validerAdresseClient("Maison", "abc")].map((r) => (r.ok ? "" : r.erreur.includes("Donnez") || r.erreur.includes("Décrivez"))), [true, true]);
verifier("mode préféré : trois modes, vide = aucune préférence, inconnu refusé", [lireModePrefere("livraison"), lireModePrefere(""), lireModePrefere(null), lireModePrefere("drone"), lireModePrefere(42)], ["livraison", null, null, undefined, undefined]);
verifier("chaque mode préféré a son libellé, le même partout : À emporter, Livraison, Sur place", MODES_PREFERES.map((m) => LIBELLES_MODE_PREFERE[m]), ["À emporter", "Livraison", "Sur place"]);

// Lot C5a : mes commandes au nouveau design.
verifier("heure en mots : « 13 h 16 », « 9 h 05 », illisible = vide", [heureEnMots("2026-12-05T13:16:00Z"), heureEnMots("2026-12-05T09:05:00Z"), heureEnMots("n'importe"), heureEnMots(null)], ["13 h 16", "9 h 05", "", ""]);
const dec = new Date("2026-12-05T12:00:00Z");
verifier("jour en mots : « Jeudi 3 décembre », année seulement si autre", [jourEnMots("2026-12-03T13:00:00Z", dec), jourEnMots("2025-11-28T13:00:00Z", dec)], ["Jeudi 3 décembre", "Vendredi 28 novembre 2025"]);
verifier("plats : additionnés par nom, quantité écrite, au-delà de 3 « et N autres »", [
  resumeArticles([{ nom: "Riz sauce arachide", quantite: 1 }, { nom: "Bissap", quantite: 1 }, { nom: "Bissap", quantite: 1 }]),
  resumeArticles([{ nom: "A", quantite: 1 }, { nom: "B", quantite: 1 }, { nom: "C", quantite: 1 }, { nom: "D", quantite: 1 }, { nom: "E", quantite: 1 }]),
  resumeArticles([{ nom: "A", quantite: 1 }, { nom: "B", quantite: 1 }, { nom: "C", quantite: 1 }, { nom: "D", quantite: 1 }]),
  resumeArticles([]),
], ["Riz sauce arachide, 2 Bissap", "A, B, C et 2 autres", "A, B, C et 1 autre", ""]);
verifier("numéro : court s'il existe, sinon la référence", [numeroAffiche(2431, "SF-4KVB9"), numeroAffiche(null, "SF-4KVB9"), numeroAffiche(0, "SF-4KVB9")], ["N° 2431", "Commande SF-4KVB9", "Commande SF-4KVB9"]);
verifier("identifiant pour lecteur d'écran : nu, sans « Commande »", [identifiantCommande(2431, "SF-4KVB9"), identifiantCommande(null, "SF-4KVB9")], ["n° 2431", "SF-4KVB9"]);
verifier("en cours : préparation avec ou sans heure, attente, prête", [
  etatEnCoursEnMots("acceptee", "livraison", "2026-12-05T13:16:00Z"), etatEnCoursEnMots("acceptee", "livraison", null), etatEnCoursEnMots("en_attente", "retrait", null), etatEnCoursEnMots("prete", "retrait", null),
], ["En préparation, prête vers 13 h 16", "En préparation", "En attente du restaurant", "Prête"]);

if (ko > 0) {
  console.log(`\n${ko} échec(s).`);
  process.exit(1);
}
console.log("\nEspace client vérifié.");
