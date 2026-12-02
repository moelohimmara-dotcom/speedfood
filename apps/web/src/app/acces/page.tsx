import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { creerClientServeur } from "@/lib/db/server";
import { SymboleAudience } from "@/components/site/SymboleAudience";
import { avecSuite, estCheminInterneSur } from "@/lib/auth/redirection";

/**
 * Porte d'entrée unique : deux pistes séparées dès le départ. « Je suis client » (commander, favoris, suivi)
 * et « Je suis restaurateur » (console, commandes, menu). Chaque piste a sa propre inscription et sa propre
 * connexion ; la connexion vérifie ensuite que le compte correspond à la piste choisie (`connexionAction`).
 */
export const metadata: Metadata = {
  title: "Choisir mon accès",
  description: "Client ou restaurateur : choisissez votre piste pour créer un compte ou vous connecter.",
};

export default async function AccesPage({ searchParams }: { searchParams: Promise<{ suite?: string }> }) {
  // Destination de retour (ex. /commande) : gardée jusqu'à la connexion ou l'inscription ; une commande en cours mène droit à la connexion client.
  const brute = (await searchParams).suite ?? "";
  const suite = estCheminInterneSur(brute) ? brute : "";
  if (suite === "/commande") redirect(avecSuite("/connexion?role=client", suite));
  const supabase = await creerClientServeur();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    if (suite) redirect(suite);
    const { data: membership } = await supabase
      .from("restaurant_memberships")
      .select("restaurant_id")
      .eq("utilisateur_id", user.id)
      .maybeSingle();
    redirect(membership ? "/restaurant" : "/compte");
  }

  return (
    <main className="page-compte">
      <h1 className="page-compte-titre acces-piste-titre">Qui êtes-vous ?</h1>
      <p className="page-compte-sous acces-piste-sous">
        Choisissez votre espace. Un même compte Speedfood peut ensuite servir à plusieurs espaces.
      </p>

      <div className="acces-piste-grille">
        <section className="acces-piste-carte" aria-labelledby="acces-piste-client">
          <SymboleAudience public="client" />
          <h2 id="acces-piste-client">Je suis client</h2>
          <p>Je veux commander, retrouver mes commandes, mes adresses et mes restaurants favoris.</p>
          <div className="acces-piste-actions">
            <Link href={avecSuite("/entrer", suite)} className="btn btn-primary btn-block">Créer mon compte client</Link>
            <Link href={avecSuite("/connexion?role=client", suite)} className="btn btn-secondary btn-block">J&apos;ai déjà un compte</Link>
          </div>
          <p className="acces-piste-note">
            Parcourir les restaurants et leurs menus se fait sans compte : <Link href="/restaurants" className="lien-texte">parcourir les restaurants</Link>. Le compte sert à envoyer la commande.
          </p>
        </section>

        <section className="acces-piste-carte" aria-labelledby="acces-piste-livreur">
          <SymboleAudience public="livreur" />
          <h2 id="acces-piste-livreur">Je suis livreur</h2>
          <p>Je veux proposer des livraisons et recevoir des offres de courses.</p>
          <div className="acces-piste-actions">
            <Link href="/aide" className="btn btn-primary btn-block">Devenir livreur : contacter l’équipe</Link>
            <Link href="/livreur" className="btn btn-secondary btn-block">Me connecter à mon poste</Link>
          </div>
        </section>

        <section className="acces-piste-carte acces-piste-carte-resto" aria-labelledby="acces-piste-resto">
          <SymboleAudience public="restaurateur" />
          <h2 id="acces-piste-resto">Je suis restaurateur</h2>
          <p>Je tiens un restaurant et je veux recevoir des commandes : l&apos;équipe Speedfood crée ma fiche avec moi et tient mon catalogue.</p>
          <div className="acces-piste-actions">
            <Link href="/inscription" className="btn btn-primary btn-block">Référencer mon établissement</Link>
            <Link href="/connexion?role=restaurateur" className="btn btn-secondary btn-block">Me connecter à ma console</Link>
          </div>
          <p className="acces-piste-note">
            <Link href="/restaurateurs" className="lien-texte">Comment ça marche pour un restaurateur ?</Link>
          </p>
        </section>

        {/* SF-08 (registre du 30/11/2026) : les trois espaces visiteur, comme dans l'appli. On devient livreur par un lien d'activation de l'équipe. */}
        <section className="acces-piste-carte" aria-labelledby="acces-piste-livreur">
          <SymboleAudience public="livreur" />
          <h2 id="acces-piste-livreur">Je suis livreur</h2>
          <p>Je livre pour Speedfood ou pour un restaurant : je vois mes courses, j&apos;indique ma disponibilité et je suis mes gains.</p>
          <div className="acces-piste-actions">
            <Link href="/connexion?suite=/livreur" className="btn btn-primary btn-block">Me connecter à mon espace livreur</Link>
            <Link href="/aide" className="btn btn-secondary btn-block">Devenir livreur : contacter l&apos;équipe</Link>
          </div>
          <p className="acces-piste-note">L&apos;équipe Speedfood vous envoie un lien d&apos;activation après un échange avec vous.</p>
        </section>
      </div>

      <p className="acces-piste-equipe">
        Investisseur, mécène ou entreprise ? <Link href="/devenir-partenaire" className="lien-texte">Devenir partenaire</Link>
        <br />
        Équipe Speedfood ? <Link href="/connexion?suite=/system" className="lien-texte">Administration</Link>
      </p>
    </main>
  );
}
