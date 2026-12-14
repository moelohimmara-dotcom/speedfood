import { commandeEnLigneOuverte } from "@/lib/commande/ouverture-serveur";
import { SeparateurBloc } from "@/components/site/SeparateurBloc";
import Link from "next/link";
import { VecteurParcours } from "@/components/site/vecteurs/VecteurParcours";
import type { Metadata } from "next";
import {
  EtapesInteractives,
  type EtapeAffichee,
} from "@/components/site/EtapesInteractives";
import { Illustration } from "@/components/illustrations/Illustration";
import {
  PALETTES,
  type Illustration as ModeleIllustration,
} from "@/lib/illustrations/modele";
import { origineDuSite } from "@/lib/partage/origine";
import { TicketVoyage } from "@/components/site/TicketVoyage";
import { lireAccueil, ticketExemple } from "@/lib/site/accueil";

export async function generateMetadata(): Promise<Metadata> {
  const origine = await origineDuSite();
  const commandeOuverte = await commandeEnLigneOuverte();
  return {
    title: "Comment ça marche",
    description: commandeOuverte ? "Chercher un plat, consulter les menus, envoyer sa commande et la suivre : les quatre étapes de Speedfood, en Guinée." : "Chercher un plat, consulter les menus, demander sa table et recevoir la confirmation : les quatre étapes de Speedfood, en Guinée.",
    alternates: { canonical: `${origine}/comment-ca-marche` },
  };
}

function grand(motif: string): ModeleIllustration {
  return {
    style: "assiette",
    motif,
    ...PALETTES.defaut,
    fond: "#ffd9b8",
    texte: "",
    genere: true,
  };
}

/** Chaque phrase décrit ce que l'application fait réellement (aide, propositions de prix, suivi, règlement hors Speedfood). */
const ETAPES = [
  {
    titre: "Cherchez un plat",
    texte: "Un plat, une boisson ou un produit, dans toute la Guinée.",
    detail:
      "Tapez ce qui vous fait envie : Speedfood vous montre les offres de tous les restaurants qui le proposent, près de vous ou plus loin. Vous pouvez aussi parcourir « Explorer les localités ». Vous choisissez ensuite la livraison ou le retrait : chaque restaurant indique s'il prend des commandes et les zones où il livre.",
    motif: "etape-choisir",
  },
  {
    titre: "Consultez les menus",
    texte: "Les plats, leurs prix et l'heure de confirmation du restaurant.",
    detail:
      "Chaque plat affiche l'heure à laquelle son restaurant l'a confirmé : si la confirmation est ancienne, il est marqué « à confirmer ». Vous voyez aussi les informations du restaurant avant de décider.",
    motif: "etape-commander",
  },
  {
    titre: "Envoyez votre commande",
    texte: "Un panier, un compte, un envoi au restaurant.",
    detail:
      "Ajoutez vos plats, connectez-vous ou créez votre compte, puis indiquez votre nom et votre téléphone (et une adresse pour une livraison). Rien n'est débité à la commande : vous payez le restaurant après son acceptation.",
    motif: "etape-suivre",
  },
  {
    titre: "Suivez et recevez votre commande",
    texte: "Les mises à jour du restaurant, puis à emporter ou livraison.",
    detail:
      "Votre lien de suivi indique si la commande est en attente, acceptée, prête ou terminée. Si le restaurant doit changer un prix, il vous le propose : rien ne part en préparation sans votre accord. Le restaurant précise les options à emporter ou en livraison ; son mode de règlement s'affiche sur votre page de suivi après son acceptation (le paiement en ligne via Chap Chap Pay arrive bientôt). Speedfood n'encaisse rien et ne promet aucun délai de livraison.",
    motif: "emporter",
  },
];

const ETAPES_RESERVATION: typeof ETAPES = [
  { titre: "Cherchez un plat", texte: "Un plat, une boisson ou un produit, dans toute la Guinée.", detail: "Tapez ce qui vous fait envie : Speedfood vous montre les offres de tous les restaurants qui le proposent, près de vous ou plus loin.", motif: "etape-choisir" },
  { titre: "Consultez les menus", texte: "Les plats, leurs prix et l'heure de confirmation du restaurant.", detail: "Chaque plat affiche l'heure à laquelle son restaurant l'a confirmé : si la confirmation est ancienne, il est marqué « à confirmer ».", motif: "etape-commander" },
  { titre: "Demandez votre table", texte: "Le jour, l'heure et le nombre de personnes.", detail: "Sur la fiche d'un restaurant qui accepte les réservations, choisissez un créneau et envoyez votre demande avec votre compte client. Rien n'est à payer.", motif: "etape-suivre" },
  { titre: "Recevez la confirmation", texte: "Le restaurant confirme ou refuse.", detail: "La table est réservée quand le restaurant confirme. L'état de la demande est visible dans « Mes réservations », d'où vous pouvez aussi l'annuler.", motif: "etape-commander" },
];

/** Pastille ronde (même style que les étapes de l'accueil) pour la bande « Prêt ? ». */
function pastille(motif: string): ModeleIllustration {
  return {
    style: "pastille",
    motif,
    ...PALETTES.defaut,
    fond: "#ffe9c7",
    texte: "",
    genere: true,
  };
}

export default async function CommentCaMarchePage() {
  const commandeOuverte = await commandeEnLigneOuverte();
  const liste = commandeOuverte ? ETAPES : ETAPES_RESERVATION;
  const ticket = commandeOuverte ? ticketExemple(await lireAccueil()) : null;
  const etapes: EtapeAffichee[] = liste.map((e) => ({
    titre: e.titre,
    texte: e.texte,
    detail: e.detail,
    visuel: <Illustration valeur={grand(e.motif)} nom={e.titre} decoratif />,
  }));

  return (
    <main className="pub-conteneur pub-rubrique">
      <div className="pub-entete-vecteur">
      <div className="pub-entete-rubrique">
        <p className="pub-kicker">Quatre étapes</p>
        <h1 className="pub-titre pub-h1-page">
          De la recherche à <span className="pub-surligne">{commandeOuverte ? "la commande" : "votre table"}</span>
        </h1>
        <p className="pub-accueil-lead">
          Pas d&apos;application à installer, rien à payer à Speedfood. Voici ce
          qui se passe, dans l&apos;ordre.
        </p>
      </div>
      <VecteurParcours />
      </div>

      <EtapesInteractives etapes={etapes} />
      <p className="pub-etapes-pied">
        Tout cela sans application ni frais cachés.
      </p>

      {ticket ? (
        <>
          <SeparateurBloc />
          <section
            className="pub-section-ticket"
            aria-labelledby="ticket-titre"
          >
            <div className="pub-entete-rubrique">
              <p className="pub-kicker">Une commande, de bout en bout</p>
              <h2 id="ticket-titre" className="pub-titre pub-h2">
                Suivez chaque étape{" "}
                <span className="pub-surligne">en toute clarté</span>
              </h2>
              <p className="pub-accueil-lead">
                Le ticket se remplit, le restaurant l&apos;accepte, le prépare,
                puis la commande est terminée. Chaque état s&apos;affiche sur
                votre lien de suivi.
              </p>
            </div>
            <TicketVoyage
              restaurant={ticket.restaurant}
              lignes={ticket.lignes}
            />
          </section>
        </>
      ) : null}

      <noscript>
        <ol className="pub-liste-sans-js">
          {liste.map((e, i) => (
            <li key={e.titre}>
              <strong>
                {i + 1}. {e.titre}.
              </strong>{" "}
              {e.detail}
            </li>
          ))}
        </ol>
      </noscript>

      <SeparateurBloc />

      <div className="pub-bande-pro">
        <div className="pub-bande-contenu">
          <span className="pub-bande-icone">
            <Illustration valeur={pastille("etape-choisir")} nom="" decoratif />
          </span>
          <div>
            <p className="pub-kicker pub-kicker-encre">Prêt ?</p>
            <h2 className="pub-titre pub-h2">
              Commencez par choisir votre zone
            </h2>
          </div>
        </div>
        <Link href="/restaurants" className="pub-btn pub-btn-clair">
          Voir les restaurants
          <span className="pub-btn-point" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </span>
        </Link>
      </div>
    </main>
  );
}
