import { commandeEnLigneOuverte } from "@/lib/commande/ouverture-serveur";
import Link from "next/link";
import { lirePagesPublieesPourNavigation } from "@/lib/cms/lecture";

/**
 * Pied de page du nouveau design : trois groupes de liens et une ligne de mentions. Les liens de compte et de panier sont déjà dans
 * la barre du bas et l'en-tête. Les pages publiées du CMS (Studio) y gardent leur entrée publique ; lecture cachée 60 s, jamais bloquante.
 */
export async function PiedSpeedfood() {
  const commandeOuverte = await commandeEnLigneOuverte();
  const pages = await lirePagesPublieesPourNavigation();
  return (
    <footer className="sf-pied">
      <div className="sf-pied__interieur">
        <Link href="/installer" className="sf-pied__appli">Télécharger Speedfood pour Android</Link>
        <nav className="sf-pied__groupe" aria-labelledby="sf-pied-speedfood">
          <details className="sf-pied__volet">
          <summary><h2 id="sf-pied-speedfood" className="sf-pied__titre">Speedfood</h2></summary>
          <Link href="/comment-ca-marche">Comment ça marche</Link>
          <Link href="/a-propos">À propos : mission et vision</Link>
          <Link href="/aide">Aide et questions</Link>
          </details>
        </nav>
        <nav className="sf-pied__groupe" aria-labelledby="sf-pied-restaurateurs">
          <details className="sf-pied__volet">
          <summary><h2 id="sf-pied-restaurateurs" className="sf-pied__titre">Restaurateurs</h2></summary>
          <Link href="/restaurateurs">Pour les restaurateurs</Link>
          <Link href="/inscription">Référencer mon établissement</Link>
          <Link href="/connexion?role=restaurateur">Espace restaurateur</Link>
          <Link href="/devenir-partenaire">Devenir partenaire</Link>
          </details>
        </nav>
        <nav className="sf-pied__groupe" aria-labelledby="sf-pied-infos">
          <details className="sf-pied__volet">
          <summary><h2 id="sf-pied-infos" className="sf-pied__titre">Informations</h2></summary>
          <Link href="/confidentialite">Confidentialité</Link>
          <Link href="/conditions">Conditions d&apos;utilisation</Link>
          <Link href="/credits-photos">Crédits des photos</Link>
          {pages.map((p) => <Link key={p.slug} href={`/p/${p.slug}`}>{p.titre}</Link>)}
          </details>
        </nav>
      </div>
      <p className="sf-pied__mentions">{commandeOuverte ? "Service en phase pilote : chaque restaurant indique s'il prend des commandes et où il livre." : "Service en phase pilote : chaque restaurant indique s'il accepte les réservations."}</p>
    </footer>
  );
}
