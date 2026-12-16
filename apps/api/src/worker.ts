import type { ExecutionContext } from "hono";
import { VERSION_APPLICATION } from "@speedfood/shared/application/version";
import { lireReglagesAssistance } from "@/lib/parametres/assistance";
import { connexionClientActive } from "@/lib/client/reglage";
import { lireRolesCompte } from "@/lib/api/moi-service";
import { creerClientAdmin } from "@/lib/db/admin";
import { limiterAnnulationClient, limiterClientApplication, limiterDisponibiliteReservation, limiterLectureSuivi, limiterMesure, limiterReponseProposition } from "@/lib/securite/limitation-debit";
import { estJetonValide } from "@/lib/commande/jetons";
import { chargerSuiviParJeton } from "@/lib/commande/requetes";
import { annulerParClient } from "@/lib/commande/annulation-client";
import { repondreProposition } from "@/lib/commande/propositions";
import { declarerPaiement } from "@/lib/commande/declaration-paiement";
import { validerCreationCommande } from "@/lib/commande/validation";
import { executerCreationCoeur } from "@/lib/commande/creation-coeur";
import { listerMesCommandes } from "@/lib/client/mes-commandes";
import { actionAdresseClient, basculerFavoriClient, enregistrerProfilClient, lireEspaceClient, supprimerCompteClient } from "@/lib/client/espace-service";
import { estimerPourClient } from "@/lib/livraison/estimation-service";
import { chargerLivraisonClientParJeton } from "@/lib/livraison/vues";
import { lireStatsRubrique, noterMesures } from "@/lib/decouverte/apprentissage";
import { creerApp } from "./app.ts";
import { configJetonSupabase, creerVerificateurLocal, creerVerificateurStrict } from "./identite/jeton.ts";
import { fournirJetonInterne } from "./commandes/jeton-interne.ts";
import { fournirAlerteSite } from "./commandes/alerte-site.ts";
import { lireRestaurants, lireMenu, lireQuartiers, lireArticles } from './catalogue/service';
import { servicePreferences } from './preferences/cablage';
import { configurationPublique } from './identite/configuration-publique';
import { serviceRestaurant } from './restaurant/cablage.ts';
import { serviceAppareils } from './appareils/cablage.ts';
import { serviceLivreur } from './livreur/cablage.ts';
import { serviceOffres, serviceReservations, serviceReservationsRestaurant, servicePrecommandes, serviceCarnet, serviceSalle, serviceFichierClients, serviceStatistiques, serviceAcomptes, serviceAcompteClient } from './reservation/cablage.ts';

// Câblage de PRODUCTION : les routes reçoivent les services du site, jamais une copie de leurs règles. Les secrets sont lus à l'APPEL (jamais au chargement du module).
let local: ReturnType<typeof creerVerificateurLocal> | undefined;

const app = creerApp({
  configurationConnexion: () => { return configurationPublique(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY); },
  preferences: servicePreferences,
  catalogue: { restaurants: lireRestaurants, menu: lireMenu, quartiers: lireQuartiers, articles: lireArticles },
  version: VERSION_APPLICATION,
  lireAssistance: async () => {
    const { whatsapp } = await lireReglagesAssistance();
    return { whatsapp };
  },
  connexionClientActive,
  verificateurs: {
    strict: creerVerificateurStrict(() => creerClientAdmin()),
    // Mode local : les clés publiques sont lues une fois par isolat. Non utilisé par les routes de ce plan (toutes strictes) ; câblé pour le plan 1c.
    local: (jeton) => {
      local ??= creerVerificateurLocal(configJetonSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""));
      return local(jeton);
    },
  },
  limiterClientApplication,
  limiterDisponibiliteReservation,
  mesures: { limiter: limiterMesure, noter: noterMesures, stats: (rubrique) => lireStatsRubrique(rubrique) },
  lireRoles: lireRolesCompte,
  client: {
    lireEspace: lireEspaceClient,
    basculerFavori: basculerFavoriClient,
    enregistrerProfil: enregistrerProfilClient,
    actionAdresse: actionAdresseClient,
    supprimerCompte: supprimerCompteClient,
  },
  estimerPourClient,
  secretRelais: () => process.env.RELAIS_SECRET,
  // Clé MapTiler : secret du Worker (`wrangler secret put MAPTILER_KEY`), lu à l'appel, jamais renvoyé ni journalisé.
  tuiles: { cle: () => process.env.MAPTILER_KEY, chercher: (url) => fetch(url) },
  // Suivi : le jeton de suivi (dans le corps) est la clé d'accès ; aucun jeton porteur.
  suivi: {
    jetonValide: estJetonValide,
    limiterLecture: limiterLectureSuivi,
    lire: chargerSuiviParJeton,
    livraison: chargerLivraisonClientParJeton,
    limiterAnnulation: limiterAnnulationClient,
    annuler: annulerParClient,
    limiterReponseProposition,
    repondreProposition,
    declarerPaiement,
  },
  restaurant: serviceRestaurant,
  appareils: serviceAppareils,
  livreur: serviceLivreur,
  reservations: serviceReservations,
  reservationsRestaurant: serviceReservationsRestaurant,
  offres: serviceOffres,
  precommandes: servicePrecommandes,
  carnet: serviceCarnet,
  salle: serviceSalle,
  fichierClients: serviceFichierClients,
  statistiques: serviceStatistiques,
  acomptes: serviceAcomptes,
  acompteClient: serviceAcompteClient,
  commandes: {
    valider: validerCreationCommande,
    // antiRobot: false : l'application native ne produit pas de jeton Turnstile ; la protection est le jeton porteur strict + les plafonds.
    // apres = ctx.waitUntil (fourni par la route) : l'alerte du restaurant part après la réponse, seulement pour une commande nouvelle.
    // La garde et la liaison proviennent de c.env, jamais du payload. Absence => refus avant insertion.
    creer: (valeurs, utilisateurId, apres, environnement) => executerCreationCoeur(valeurs, utilisateurId, {
      antiRobot: false, apres, fournirJeton: fournirJetonInterne(() => environnement ?? {}),
      // L'alerte du restaurant est envoyée PAR LE SITE (secrets FCM/VAPID uniquement sur le site), par la liaison SITE_JETONS lue dans c.env, à l'appel.
      alerter: fournirAlerteSite(() => environnement ?? {}),
    }),
    lister: (utilisateurId) => listerMesCommandes(utilisateurId, { avecJeton: true }),
  },
});

// Le troisième argument (contexte d'exécution) est transmis explicitement : `c.executionCtx` en dépend (`waitUntil`).
export default { fetch: (requete: Request, env: unknown, ctx: ExecutionContext) => app.fetch(requete, env, ctx) };
