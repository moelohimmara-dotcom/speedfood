import { commandeEnLigneOuverte } from "@/lib/commande/ouverture-serveur";
import type { Metadata } from "next";
import { LienRetour } from "@/components/LienRetour";
import { creerClientAdmin } from "@/lib/db/admin";

export const metadata: Metadata = {
  title: "Confidentialité",
  description: "Les informations que Speedfood demande, pourquoi, qui les voit et combien de temps elles sont gardées.",
};

// Lue à chaque affichage : la durée annoncée est TOUJOURS celle réellement appliquée (réglage
// `conservation_coordonnees_jours`, voir docs/CONSERVATION-ET-CONFIDENTIALITE.md §6).
export const dynamic = "force-dynamic";

const RESPONSABLE = "Mo elohim";
const CONTACT = "moelohimmara@gmail.com";
const DERNIERE_MISE_A_JOUR = "1er décembre 2026";
const DUREE_PAR_DEFAUT = 90;

async function lireDureeConservation(): Promise<number> {
  const { data } = await creerClientAdmin()
    .from("parametres_application")
    .select("conservation_coordonnees_jours")
    .eq("id", true)
    .maybeSingle();
  return data?.conservation_coordonnees_jours ?? DUREE_PAR_DEFAUT;
}

export default async function ConfidentialitePage() {
  const duree = await lireDureeConservation();
  const commandeOuverte = await commandeEnLigneOuverte();

  return (
    <main className="confidentialite-page">
      <LienRetour href="/restaurants">Retour aux restaurants</LienRetour>
      <h1 className="confidentialite-titre">Vos données sur Speedfood</h1>
      <p>
        Speedfood est un portail qui vous aide à trouver un restaurant et à {commandeOuverte ? "lui envoyer une demande de commande" : "y réserver une table"}. Voici,
        simplement, ce qui se passe avec vos informations.
      </p>

      {/* SF-12 (registre du 30/11/2026) : sommaire, pour aller droit à la partie cherchée. */}
      <nav aria-label="Sommaire" className="confidentialite-sommaire">
        <p className="confidentialite-sommaire-titre">Sommaire</p>
        <ol>
          <li>
            <a href="#conf-1">Ce que nous demandons</a>
          </li>
          <li>
            <a href="#conf-2">Votre position (facultatif)</a>
          </li>
          {commandeOuverte && (
          <li>
            <a href="#conf-3">Votre position pour une livraison (facultatif)</a>
          </li>
          )}
          <li>
            <a href="#conf-4">Si vous êtes livreur : votre position</a>
          </li>
          <li>
            <a href="#conf-5">Liste d&apos;attente d&apos;une zone (facultatif)</a>
          </li>
          <li>
            <a href="#conf-6">Pourquoi</a>
          </li>
          <li>
            <a href="#conf-7">Qui peut les voir</a>
          </li>
          <li>
            <a href="#conf-8">Si vous créez un compte (facultatif)</a>
          </li>
          <li>
            <a href="#conf-suggestions">Vos goûts et votre activité</a>
          </li>
          <li>
            <a href="#conf-9">Paiement</a>
          </li>
          <li>
            <a href="#conf-10">Combien de temps</a>
          </li>
          <li>
            <a href="#conf-11">Vos droits</a>
          </li>
          <li>
            <a href="#conf-12">Où elles sont stockées</a>
          </li>
          <li>
            <a href="#conf-13">Responsable</a>
          </li>
        </ol>
      </nav>

      <h2 id="conf-1">Ce que nous demandons</h2>
      {!commandeOuverte ? (<>
      <p>Pour réserver une table, il faut un compte client. Nous demandons :</p>
      <ul className="aide-liste">
        <li><strong>Nom et téléphone</strong> : pour que le restaurant sache qui vient et puisse vous appeler.</li>
        <li><strong>Date, heure et nombre de personnes</strong> : pour préparer votre table.</li>
        <li><strong>Note</strong> (facultatif) : ce que vous souhaitez dire au restaurant.</li>
      </ul>
      </>) : (<>
      <p>Pour envoyer une commande, deux chemins existent : avec un compte (Google ou Facebook) ou en visiteur, en saisissant vos coordonnées à chaque commande. Dans les deux cas, nous demandons :</p>
      <ul className="aide-liste">
        <li><strong>Nom et téléphone</strong> : ils sont le récapitulatif de la commande et le restaurant peut vous appeler.</li>
        <li><strong>Repère ou adresse</strong> (livraison seulement) : ce que vous écrivez sur le quartier, par exemple « près de la pharmacie », pour guider le livreur.</li>
        <li><strong>Quartier</strong> : il indique où livrer et si la livraison est confirmée ; les restaurants hors du quartier restent visibles et peuvent être commandés à retirer sur place.</li>
        <li><strong>Code promo</strong> (facultatif) : le code est contrôlé par le serveur et la remise éventuelle est déduite du total.</li>
      </ul>
      </>)}

      <h2 id="conf-2">Votre position (facultatif)</h2>
      <p>
        Le bouton « Utiliser ma position » de l&apos;accueil ne s&apos;active que si vous cliquez dessus et acceptez que votre appareil
        la partage. Elle sert uniquement à retrouver votre commune ou votre quartier : elle est arrondie (environ 100 mètres),
        envoyée au service de cartographie libre OpenStreetMap (Nominatim) qui renvoie le nom du lieu, puis oubliée. Speedfood ne
        l&apos;enregistre pas. Vous pouvez toujours choisir votre zone à la main.
      </p>

      {commandeOuverte && (<>
      <h2 id="conf-3">Votre position pour une livraison (facultatif)</h2>
      <p>
        Quand vous commandez en livraison, vous pouvez partager votre position avec « Utiliser ma position » pour indiquer où vous livrer. Elle n&apos;est
        envoyée qu&apos;après votre clic et l&apos;accord de votre appareil, pour cette commande seulement. Elle est alors arrondie (environ 10 mètres) et
        conservée avec la commande, comme l&apos;adresse de livraison : Speedfood s&apos;en sert pour calculer les frais de livraison, et le restaurant et le
        livreur la voient pour vous trouver. Vous pouvez toujours choisir votre quartier à la place.
      </p>
      </>)}

      <h2 id="conf-4">Si vous êtes livreur : votre position</h2>
      <p>
        Si vous êtes livreur, Speedfood collecte votre position précise (GPS) seulement quand vous êtes en ligne. Cette
        position sert à vous proposer les courses proches de vous et à permettre au client de suivre sa livraison en cours.
        Si vous choisissez « Autoriser le suivi », votre position peut être collectée même écran éteint ou application
        fermée, et une notification reste affichée pendant le suivi. Le suivi s&apos;arrête dès que vous vous mettez hors
        ligne, et votre dernière position est alors effacée. Speedfood ne garde que votre dernière position : elle est
        remplacée à chaque nouvel envoi, sans historique de vos déplacements, et toute position de plus de 24 heures est
        effacée par un nettoyage régulier. Pendant une livraison en cours, votre position peut être vue par le client qui
        suit sa commande et par le restaurant concerné. L&apos;équipe Speedfood peut aussi y accéder pour vous aider ou
        traiter un litige.
      </p>

      <h2 id="conf-5">Liste d&apos;attente d&apos;une zone (facultatif)</h2>
      <p>
        Si aucun restaurant n&apos;est encore référencé dans votre zone, vous pouvez laisser votre e-mail ou votre numéro pour être
        prévenu(e) une seule fois à l&apos;ouverture d&apos;un restaurant. Vous cochez une case de consentement avant l&apos;envoi. Votre
        contact n&apos;est lu que par le serveur, jamais affiché dans l&apos;administration (seul le nombre de personnes en attente par
        zone l&apos;est), jamais partagé ni vendu. Pour le retirer, écrivez à {CONTACT}.
      </p>

      <h2 id="conf-6">Pourquoi</h2>
      <p>
        Uniquement pour que le restaurant puisse traiter votre {commandeOuverte ? "commande" : "réservation"} et vous joindre. Nous ne vous envoyons pas de
        publicité et nous ne vendons pas vos informations. Si vous choisissez des plats à l&apos;avance avec votre réservation, le restaurant voit ce choix.
      </p>
      {commandeOuverte && (<>
      <p>Les statuts lus dans l’application se rangent ainsi :</p>
      <ul className="aide-liste">
        <li><strong>Article confirmé</strong> : le restaurant a dit que le plat est prêt ou disponible (informations fournies par le restaurant).</li>
        <li><strong>Restaurant ouvert</strong> : il accepte les commandes sur Speedfood au moment de l’envoi.</li>
        <li><strong>Livraison vers une commune ou un quartier</strong> : une zone doit être déclarée par le restaurant pour être marquée livrable ; sinon, les plats vous sont proposés à retirer sur place.</li>
        <li><strong>Retrait</strong> : vous vous déplacez chercher la commande, sans frais de livraison.</li>
      </ul>
      </>)}

      <h2 id="conf-7">Qui peut les voir</h2>
      {!commandeOuverte ? (
      <p>
        Le restaurant où vous réservez voit votre nom, votre téléphone, la date, le nombre de personnes et votre note. L’équipe Speedfood peut voir ces éléments pour
        l’assistance ou en cas de litige. Pour les commandes passées auparavant, le restaurant et le livreur concernés gardent l’accès prévu à l’époque. Nous ne partageons ni ne vendons votre historique.
      </p>
      ) : (
      <p>
        Le restaurant livrant voit vos coordonnées, l’article, le code promo et la remise ; le livreur voit le nom, le téléphone et le
        repère ou l’adresse de la commande. L’équipe Speedfood peut voir ces éléments pour l’assistance ou en cas de litige.
        Nous ne partageons ni ne vendons votre historique. Votre lien de suivi est secret : ne le partagez pas. Détails dans « Liste d’attente d’une zone ».
      </p>
      )}

      <h2 id="conf-8">Si vous créez un compte (facultatif)</h2>
      <p>
        Vous pouvez créer un compte avec Facebook ou avec Google. Facebook ou Google nous transmet votre nom et votre adresse e-mail, jamais vos amis,
        vos contacts, vos publications, vos pages ni vos messages. Speedfood garde l&apos;identifiant de votre compte, votre pseudo et l&apos;avatar que vous avez
        choisis, pour vous reconnaître d&apos;une visite à l&apos;autre. Ces informations ne sont vues que par vous et par l&apos;équipe
        Speedfood en cas d&apos;aide, et elles sont conservées tant que votre compte existe. Vous pouvez supprimer votre compte
        vous-même depuis la page « Mon compte » : le pseudo, l&apos;avatar et l&apos;accès sont alors effacés. Les commandes passées
        suivent les durées indiquées plus bas.
      </p>
      {commandeOuverte && (
      <p>
        À la commande, une case facultative « Mémoriser ces informations dans mon compte » vous permet de garder votre nom, votre
        numéro de téléphone et votre adresse pour préremplir vos prochaines commandes. Elle n&apos;est jamais cochée d&apos;office. Ces
        informations ne sont vues que par vous, et vous pouvez les effacer à tout moment depuis « Mon compte » ; elles sont aussi
        effacées si vous supprimez votre compte. Votre adresse n&apos;est transmise à un restaurant que pour une livraison.
      </p>
      )}

      <h2 id="conf-suggestions">Ce que Speedfood apprend pour vous proposer des plats</h2>
      <ul className="aide-liste">
        <li><strong>Pour tout le monde, sans vous identifier</strong> : nous comptons en groupe ce qui est affiché et touché, les recherches sans résultat et les plats souvent commandés ensemble.</li>
        <li><strong>Vos commandes</strong> (avec un compte) : plats, restaurants et dates servent aux suggestions « Pour vous » et à l&apos;ordre des résultats. Activé au départ, désactivable (« Propositions selon mes commandes »).</li>
        <li><strong>Votre activité</strong> (avec un compte, seulement si vous l&apos;acceptez) : plats consultés, recherches, panier, budget choisi, heure, jour et quartier choisi. Gardée 90 jours.</li>
        <li><strong>Offres</strong> (seulement si vous l&apos;acceptez) : messages commerciaux. Désactivé au départ.</li>
      </ul>
      <p>
        Dans « Mon compte », « Mes préférences », chaque réglage se coupe à tout moment. « Effacer mon historique » supprime votre activité enregistrée, et vos
        commandes antérieures ne servent plus aux suggestions ; elles restent enregistrées comme commandes (voir « Combien de temps »). Nous gardons la trace de
        vos choix, avec leur date.
      </p>
      <p>
        Nous ne déduisons rien sur votre santé, votre religion ou vos opinions (les allergies ne sont enregistrées que si vous les déclarez vous-même et
        l&apos;acceptez). Aucun accès à vos contacts ni à vos autres applications, pas d&apos;historique de vos déplacements, le même prix pour tous, aucune vente de vos données.
      </p>

      <h2 id="conf-9">Paiement</h2>
      <p>Speedfood ne reçoit aucun paiement. Vous réglez directement avec le restaurant.</p>

      <h2 id="conf-10">Combien de temps</h2>
      <p>
        <strong>Réservations :</strong> le nom, le téléphone et la note sont effacés <strong>{duree} jours</strong> après la date de la réservation ou sa clôture (pour une
        demande restée sans suite, après un délai distinct fixé par l’équipe, 30 jours par défaut). La date, le nombre de personnes, les plats précommandés et l’état restent dans l’historique.
      </p>
      <p>
        <strong>Fichier clients du restaurant :</strong> chaque restaurant voit, dans son espace, un fichier établi à partir de <em>ses seules</em> réservations (nombre de visites et d&apos;absences, dernière venue,
        plats les plus souvent précommandés) et peut y ajouter une note de service, par exemple une allergie que vous lui avez signalée. Les restaurants ne partagent pas leurs fichiers entre eux et Speedfood ne les
        recoupe pas. Le nom, le téléphone et la note disparaissent du fichier en même temps que les coordonnées de la réservation, après <strong>{duree} jours</strong>.
      </p>
      <p>
        {!commandeOuverte && <strong>Commandes passées auparavant : </strong>}Votre nom, votre téléphone et votre adresse sont effacés de nos systèmes <strong>{duree} jours</strong> après la fin de
        votre commande. Les montants et les plats restent, sans vous identifier.
      </p>

      <h2 id="conf-11">Vos droits</h2>
      <p>
        Vous pouvez demander à voir, corriger ou effacer vos informations, à tout moment, en écrivant à{" "}
        {/* Lien en pleine phrase : la marge verticale n'agrandit pas la ligne, mais porte la
            zone tactile à 44 px (WCAG 2.5.5, exception « lien en ligne »). */}
        <a href={`mailto:${CONTACT}`} className="lien-texte">
          {CONTACT}
        </a>
        . Nous répondons sous 30 jours. Pour aller plus vite, indiquez la référence de votre {commandeOuverte ? "commande (de la forme SF-XXXXX)" : "réservation (de la forme SF-R-XXXXX)"}.
      </p>

      <h2 id="conf-12">Où elles sont stockées</h2>
      <p>
        Dans un service d&apos;hébergement situé en Irlande (Supabase) et servies par Cloudflare. Ces prestataires peuvent voir des
        informations techniques de connexion (comme l&apos;adresse IP) selon leurs propres règles ; Speedfood ne les conserve pas.
        Pour vérifier qu&apos;une demande n&apos;est pas envoyée par un robot, nous utilisons le contrôle anti-robot de Cloudflare
        (Turnstile).
      </p>

      <h2 id="conf-13">Responsable</h2>
      <p>
        {RESPONSABLE}. Dernière mise à jour : {commandeOuverte ? DERNIERE_MISE_A_JOUR : "14 décembre 2026"}.
      </p>
    </main>
  );
}
