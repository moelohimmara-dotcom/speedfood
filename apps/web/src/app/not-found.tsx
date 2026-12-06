import type { Metadata } from "next";
import Link from "next/link";
import { CadreSite } from "@/components/CadreSite";
import { VecteurIntrouvable } from "@/components/site/vecteurs/VecteurIntrouvable";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { CadreSpeedfood } from "@/speedfood/cadre-speedfood";
// Importés ici aussi : sur cette page, la feuille de base du design système n'était pas chargée (boutons et polices bruts).
import "@/takeit/takeit.css";
import "@/speedfood/speedfood.css";

export const metadata: Metadata = { title: "Page introuvable" };

/**
 * Page introuvable : dans le cadre du site (en-tête, pied de page, navigation) pour ne jamais laisser
 * l'utilisateur dans une impasse. Le message est neutre : il sert aussi bien à une adresse mal saisie
 * qu'à un restaurant retiré du catalogue (audit du 4 octobre 2026, M6).
 */
export default async function NotFound() {
  // Nouveau design : même message, dans le cadre Speedfood (le suivi d'une commande à jeton invalide arrive ici).
  if (await nouveauDesignActif()) {
    return (
      <CadreSpeedfood>
        <section className="sf-section">
          <h1 className="ti-t1">Page introuvable</h1>
          <p className="ti-doux">Cette page n&apos;existe pas ou n&apos;est plus disponible. Si vous cherchiez un établissement, il a peut-être été retiré.</p>
          <p><Link href="/" className="ti-btn ti-btn--principal">Trouver un plat</Link></p>
        </section>
      </CadreSpeedfood>
    );
  }
  return (
    <CadreSite focus>
      <main className="page-introuvable">
        <VecteurIntrouvable />
        <p className="page-introuvable-code" aria-hidden="true">404</p>
        <h1>Page introuvable</h1>
        <p>
          Cette page n&apos;existe pas ou n&apos;est plus disponible. Si vous cherchiez un restaurant, il a peut-être
          été retiré du catalogue.
        </p>
        <div className="page-introuvable-actions">
          <Link href="/restaurants" className="btn btn-primary">
            Découvrir les restaurants
          </Link>
          <Link href="/a-propos" className="btn btn-secondary">
            Comment ça marche
          </Link>
        </div>
      </main>
    </CadreSite>
  );
}
