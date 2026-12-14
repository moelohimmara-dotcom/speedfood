import { commandeEnLigneOuverte } from "@/lib/commande/ouverture-serveur";
import { SeparateurBloc } from "@/components/site/SeparateurBloc";
import { VecteurAide } from "@/components/site/vecteurs/VecteurAide";
import type { Metadata } from "next";
import { origineDuSite } from "@/lib/partage/origine";
import { lireReglagesAssistance } from "@/lib/parametres/assistance";
import { AccesRapide } from "@/components/site/AccesRapide";
import { BoutonAssistance } from "@/components/BoutonAssistance";

const CONTACT = "moelohimmara@gmail.com";

export async function generateMetadata(): Promise<Metadata> {
  const origine = await origineDuSite();
  const commandeOuverte = await commandeEnLigneOuverte();
  return {
    title: "Aide et questions fréquentes",
    description: commandeOuverte ? "Comment commander sur Speedfood, payer, suivre sa commande et protéger vos données." : "Comment trouver un plat, réserver une table sur Speedfood et protéger vos données.",
    alternates: { canonical: `${origine}/aide` },
  };
}

/**
 * Questions fréquentes (lot D). Chaque réponse ne dit que ce que l'application fait réellement : pas de délai de
 * livraison promis, pas de paiement en ligne, pas d'annulation par le client (seul le restaurant peut annuler).
 */
const QUESTIONS: { question: string; reponse: string; ancre?: string }[] = [
  {
    question: "Comment fonctionne la recherche ?",
    reponse:
      "Sur l'accueil, « Qu'est-ce que vous cherchez ? » cherche un article : un plat, une boisson ou un produit. La recherche couvre tout le catalogue, toutes villes et tous quartiers confondus, sans demander votre position ni votre quartier. Les offres directes s'affichent avant les suggestions proches. Le quartier que vous choisissez ensuite renseigne seulement les conditions de livraison : il peut vous indiquer si un restaurant livre vers vous, mais ne cache pas les offres plus éloignées, que vous pouvez toujours retirer sur place. Vous pouvez aussi trier par prix, ou par distance depuis le centre du quartier choisi.",
  },
  {
    ancre: "aide-commander",
    question: "Faut-il un compte ou une application pour commander ?",
    reponse:
      "Il faut un compte pour envoyer une commande, mais aucune application à installer. Vous parcourez les restaurants librement, vous choisissez vos plats, puis vous vous connectez ou créez votre compte. Votre compte retient vos coordonnées pour la fois suivante et vous permet de retrouver votre suivi.",
  },
  {
    ancre: "aide-payer",
    question: "Comment payer ?",
    reponse:
      "Speedfood ne reçoit aucun paiement. Vous réglez directement avec le restaurant. Sa fiche indique les moyens de paiement qu'il déclare accepter (Orange Money, MTN MoMo). Quand le restaurant a accepté votre commande, votre page de suivi affiche, s'il en a un, son code marchand Orange Money ou MTN MoMo avec le montant à payer ; vérifiez que le nom du commerçant affiché sur votre téléphone est bien le sien, puis appuyez sur « J'ai payé ». Le restaurant confirme ensuite la réception et vous obtenez votre reçu. Ne donnez jamais votre code secret : Speedfood ne le demande pas.",
  },
  {
    question: "Que veut dire « confirmé » à côté d'un plat ?",
    reponse:
      "Le restaurant a confirmé que le plat était disponible, et l'heure de cette confirmation est affichée. Si la confirmation est ancienne, la fiche indique « à confirmer » : le restaurant la refera quand il traitera votre commande.",
  },
  {
    ancre: "aide-suivre",
    question: "Comment suivre ma commande ?",
    reponse:
      "Après l'envoi, vous recevez un lien de suivi privé : la page se met à jour quand le restaurant accepte, prépare ou termine votre commande. Gardez ce lien pour vous, il donne accès à votre commande.",
  },
  {
    question:
      "Le restaurant veut changer un prix ou des frais, que se passe-t-il ?",
    reponse:
      "Il vous soumet une proposition sur votre page de suivi. Rien ne part en préparation sans votre accord. Si vous refusez, ou si le délai indiqué est dépassé, la commande est annulée et rien n'est dû.",
  },
  {
    question: "Puis-je annuler ma commande ?",
    reponse:
      "Contactez directement le restaurant : seul lui peut annuler une commande en cours. Vous pouvez en revanche refuser une proposition de changement de prix, ce qui annule la commande.",
  },
  {
    question: "Speedfood livre-t-il ?",
    reponse:
      "Non. La livraison, quand elle existe, est assurée par le restaurant, qui fixe ses conditions et ses frais. Speedfood ne promet aucun délai de livraison.",
  },
  {
    question: "Que devient mon numéro de téléphone ?",
    reponse:
      "Il n'est visible que du restaurant que vous avez choisi, et il est effacé de nos systèmes quelque temps après la fin de votre commande. Pas de publicité, rien n'est vendu. Le détail est sur la page Confidentialité.",
  },
  {
    question: "Je suis restaurateur : comment apparaître sur Speedfood ?",
    reponse:
      "Créez votre compte et votre établissement, complétez votre page (photo, menu, horaires), puis une personne de l'équipe la valide avant publication. Les étapes sont détaillées sur la page « Devenir partenaire ».",
  },
];

/** Commande en ligne fermée (SF-PIVOT-003) : seule la réservation de table est proposée. */
const QUESTIONS_RESERVATION: typeof QUESTIONS = [
  { question: "Comment fonctionne la recherche ?", reponse: "La recherche porte sur les plats, les boissons et les produits de tous les restaurants, sans demander votre position. Vous pouvez trier par prix, ou par distance depuis le centre du quartier choisi." },
  { ancre: "aide-reserver", question: "Comment réserver une table ?", reponse: "Sur la fiche d'un restaurant qui accepte les réservations, choisissez le jour, l'heure (entre 10 h et 22 h 45) et le nombre de personnes (1 à 12), puis envoyez votre demande. Elle se fait au moins 30 minutes et au plus 60 jours à l'avance. Il faut un compte client." },
  { ancre: "aide-confirmer", question: "Ma table est-elle réservée dès l'envoi ?", reponse: "Non. C'est une demande : la table est réservée quand le restaurant la confirme. S'il la refuse, il vous donne le motif. L'état de votre demande est visible dans « Mes réservations »." },
  { ancre: "aide-payer", question: "Faut-il payer pour réserver ?", reponse: "Non. La réservation est gratuite et Speedfood ne reçoit aucun paiement. Vous réglez le restaurant sur place." },
  { question: "Puis-je annuler ma réservation ?", reponse: "Oui, depuis « Mes réservations ». Prévenez le plus tôt possible : la table pourra servir à quelqu'un d'autre." },
  { question: "Peut-on commander en ligne ou se faire livrer ?", reponse: "Non. Speedfood ne prend plus de commandes en ligne et ne propose pas de livraison. Les commandes déjà passées restent consultables dans votre compte." },
  { question: "Que devient mon numéro de téléphone ?", reponse: "Il est visible du restaurant où vous réservez. Pas de publicité, rien n'est vendu. Le détail est sur la page Confidentialité." },
  QUESTIONS[QUESTIONS.length - 1],
];

export default async function AidePage() {
  const commandeOuverte = await commandeEnLigneOuverte();
  const questions = commandeOuverte ? QUESTIONS : QUESTIONS_RESERVATION;
  const { whatsapp } = await lireReglagesAssistance();
  const donneesStructurees = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: questions.map((q) => ({
      "@type": "Question",
      name: q.question,
      acceptedAnswer: { "@type": "Answer", text: q.reponse },
    })),
  };

  return (
    <main className="pub-conteneur pub-rubrique">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(donneesStructurees).replace(/</g, "\\u003c"),
        }}
      />
      <div className="pub-entete-vecteur">
      <div className="pub-entete-rubrique">
        <p className="pub-kicker">Aide</p>
        <h1 className="pub-titre pub-h1-page">
          Une question&nbsp;?{" "}
          <span className="pub-surligne">Voilà les réponses.</span>
        </h1>
        <p className="pub-accueil-lead">
          {commandeOuverte ? "Commander, payer, suivre sa commande" : "Trouver un plat, réserver sa table"} : l&apos;essentiel en quelques
          réponses.
        </p>
      </div>
      <VecteurAide />
      </div>

      {/* SF-12 (registre du 30/11/2026) : les trois questions les plus fréquentes en un geste. */}
      <AccesRapide
        libelle="Accès rapide"
        liens={commandeOuverte ? [
          { ancre: "aide-commander", texte: "Commander" },
          { ancre: "aide-payer", texte: "Payer" },
          { ancre: "aide-suivre", texte: "Suivre ma commande" },
        ] : [
          { ancre: "aide-reserver", texte: "Réserver" },
          { ancre: "aide-confirmer", texte: "Confirmation" },
          { ancre: "aide-payer", texte: "Payer" },
        ]}
      />
      <div className="pub-faq">
        {questions.map((q) => (
          <details key={q.question} id={q.ancre} className="pub-faq-item">
            <summary>{q.question}</summary>
            <p>{q.reponse}</p>
          </details>
        ))}
      </div>

      <SeparateurBloc />

      <div className="pub-bande-pro">
        <div>
          <p className="pub-kicker pub-kicker-encre">
            Une question qui n&apos;est pas ici ?
          </p>
          <p className="pub-accueil-lead pub-lead-encre">
            Écrivez à{" "}
            <a href={`mailto:${CONTACT}`} className="lien-texte">
              {CONTACT}
            </a>
            , en indiquant la référence de votre {commandeOuverte ? "commande (de la forme SF-XXXXX)" : "réservation (de la forme SF-R-XXXXX)"}
            si vous en avez une.
          </p>
        </div>
        {whatsapp ? (
          <BoutonAssistance
            numero={whatsapp}
            className="pub-btn pub-btn-clair"
          />
        ) : null}
      </div>
    </main>
  );
}
