import { commandeEnLigneOuverte } from "@/lib/commande/ouverture-serveur";
import Link from "next/link";
import { obtenirContexteRestaurant } from "@/lib/auth/contexte";
import { deconnexionAction } from "@/lib/auth/actions";
import { aUnRoleSysteme } from "@/lib/auth/doubleAcces";
import { ModeService } from "@/components/restaurant/ModeService";
import { RappelDoubleAuthentification } from "@/components/RappelDoubleAuthentification";
import { AlerteCommandes } from "@/components/AlerteCommandes";
import { AdminMenuMobile } from "@/components/admin/AdminMenuMobile";
import { IconeAdmin } from "@/components/admin/icones";
import { NavRestaurantBas, NavRestaurantCote } from "@/components/restaurant/NavRestaurant";
import { lireClesVapid } from "@/lib/push/envoi";
import { lireCommandesATraiter } from "@/lib/commande/a-traiter-lecture";
import "../recap.css";

/**
 * Espace restaurateur (refonte du 4 octobre 2026) : même squelette que l'administration (barre latérale sombre sur grand écran,
 * en-tête et tiroir sur téléphone) pour une identité commune, avec en plus une barre de navigation sous le pouce sur téléphone et
 * tablette : le restaurateur est au comptoir, une main occupée. Quatre tâches, la pastille indique les commandes à traiter.
 * Un lien vers `/system` n'apparaît que si ce compte a aussi un rôle système (ADR-010).
 */
export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user, membership } = await obtenirContexteRestaurant("/restaurant");
  const [aAussiUnRoleSysteme, aTraiter, { data: restaurant }] = await Promise.all([
    aUnRoleSysteme(supabase, user.id),
    // Les commandes qui attendent la réponse du CLIENT (proposition de prix en cours) ne sont pas « à traiter » : même règle que la page Commandes.
    lireCommandesATraiter(supabase, membership.restaurant_id),
    supabase.from("restaurants").select("nom, publie, logo_url").eq("id", membership.restaurant_id).maybeSingle(),
  ]);
  const nombreATraiter = aTraiter.commandes.length;
  const commandeOuverte = await commandeEnLigneOuverte();

  const marque = (
    <div className="ad-marque">
      {/* Le logo du restaurant prend la place de l'icône Speedfood quand il existe : le restaurateur retrouve SON identité (photo d'abord). */}
      {/* eslint-disable-next-line @next/next/no-img-element -- logo : URL Supabase Storage dynamique ; icône locale sinon. */}
      <img src={restaurant?.logo_url ?? "/icons/icon-192.png"} alt="" width={40} height={40} className="u-of-cover" />
      <div>
        <span className="ad-marque-nom">Speedfood</span>
        <span className="ad-marque-role">{restaurant?.nom ?? "Espace restaurateur"}</span>
      </div>
    </div>
  );

  const liensBas = (
    <div className="ad-liens-bas">
      <Link href={`/restaurants/${membership.restaurant_id}`} className="ad-lien-bas" target="_blank" rel="noopener noreferrer">
        <IconeAdmin nom="boutique" />
        {restaurant?.publie ? "Voir ma page publique" : "Aperçu de ma page"}
        <span className="sr-only"> (nouvel onglet)</span>
      </Link>
      <Link href="/restaurant/affiche" className="ad-lien-bas">
        <IconeAdmin nom="boutique" />
        Affiche et QR code
      </Link>
      <Link href="/restaurant/reservations" className="ad-lien-bas">
        <IconeAdmin nom="tableau" />
        Réservations
      </Link>
      {commandeOuverte ? (
        <Link href="/restaurant/tables" className="ad-lien-bas">
          <IconeAdmin nom="carte" />
          QR de tables
        </Link>
      ) : null}
      <Link href="/restaurant/positionnement" className="ad-lien-bas">
        <IconeAdmin nom="etoile" />
        Positionnement prix
      </Link>
      <Link href="/restaurant/documents" className="ad-lien-bas">
        <IconeAdmin nom="commandes" />
        Reçus et factures
      </Link>
      <Link href="/compte/securite" className="ad-lien-bas">
        <IconeAdmin nom="securite" />
        Sécurité du compte
      </Link>
      {aAussiUnRoleSysteme ? (
        <Link href="/system" className="ad-lien-bas">
          <IconeAdmin nom="acces" />
          Console admin
        </Link>
      ) : null}
      <form action={deconnexionAction}>
        <button type="submit" className="ad-lien-bas">
          <IconeAdmin nom="sortie" />
          Se déconnecter
        </button>
      </form>
    </div>
  );

  const contenuLateral = (
    <div className="ad-lateral-interieur">
      {marque}
      <NavRestaurantCote aTraiter={nombreATraiter} />
      {liensBas}
    </div>
  );

  return (
    <div className="ad-app console-resto">
      <a href="#contenu" className="lien-evitement">
        Aller au contenu
      </a>

      <aside className="ad-barre-laterale" aria-label="Espace restaurateur">
        {contenuLateral}
      </aside>

      <div className="ad-colonne">
        <header className="ad-entete-mobile">
          {marque}
          <AdminMenuMobile>{contenuLateral}</AdminMenuMobile>
        </header>

        <main id="contenu" tabIndex={-1} className="ad-contenu">
          {/* Montée UNE SEULE fois : le menu latéral et le tiroir mobile reproduisaient tout leur contenu, donc l'alerte (deux sondages, deux
              carillons) et son état, invisible sur téléphone (aside masqué, tiroir fermé). Ici l'état reste lisible sur toute la largeur. */}
          <div className="rc-alerte-barre">
            <AlerteCommandes clePublique={lireClesVapid()?.clePublique ?? null} />
            <ModeService />
          </div>
          <RappelDoubleAuthentification supabase={supabase} administrateur={aAussiUnRoleSysteme} />
          {children}
        </main>
      </div>

      <NavRestaurantBas aTraiter={nombreATraiter} />
    </div>
  );
}
