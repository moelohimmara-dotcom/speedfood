"use client";

import Link from "next/link";
import { avecSuite } from "@/lib/auth/redirection";
import { VecteurPanierVide } from "@/components/site/vecteurs/VecteurPanierVide";
import { usePanier, usePanierPret, sousTotalPanier, nombreArticlesPanier, prixLigne } from "@/components/panier/panier";
import { useEffect, useState } from "react";
import { Card, Alert } from "@/components/ui";
import { useTableMemorisee } from "@/lib/commande/table-memoire";
import { lireServiceSurPlaceAction } from "@/lib/table/actions";
import { LienRetour } from "@/components/LienRetour";
import { FormulaireCommande } from "./FormulaireCommande";
import { ConnexionForm } from "@/app/connexion/ConnexionForm";
import type { OptionChoix } from "@/components/ui/ListeChoix";
import { DerniereEtapeSpeedfood, RecapCommandeSpeedfood } from "@/speedfood/commande-speedfood";
import { CarteChargement, EtatVide } from "@/takeit/composants";

/**
 * Checkout invité (TDR.md §6 « Parcours client », ADR-005) : sans compte,
 * adresse obligatoire seulement en livraison, règlement hors portail.
 */
/** État du compte client vu par la page de commande (lu côté serveur). */
export interface CompteCommande {
  /** La connexion des clients est activée par l'administrateur. */
  actif: boolean;
  /** Une personne est connectée (condition pour envoyer une commande, TDR v0.2 §5.1). */
  connecte: boolean;
  /** Une personne est connectée ET a un profil client (peut mémoriser ses coordonnées). */
  estClient: boolean;
  /** Coordonnées mémorisées, ou `null`. */
  prefill: { nom: string; telephone: string; adresse: string } | null;
  /** Adresses enregistrées dans l'espace client (cinq au plus), proposées en livraison. */
  adresses: { id: string; libelle: string; adresse: string; parDefaut: boolean }[];
  /** Mode de remise préféré du client, proposé d'abord. */
  modePrefere: "retrait" | "livraison" | "sur_place" | null;
}

export function CommandeClient({
  cleSiteTurnstile,
  compte,
  quartiersLivraison,
  design = false,
}: {
  cleSiteTurnstile?: string;
  compte: CompteCommande;
  quartiersLivraison: OptionChoix[];
  /** Nouveau design Speedfood (lot C2) : même logique, autre affichage. */
  design?: boolean;
}) {
  const panier = usePanier();
  const pret = usePanierPret();
  // Convive sans compte : possible seulement à table (QR scanné) ET si ce restaurant l'a autorisé ; le serveur revérifie à l'envoi.
  const tableScannee = useTableMemorisee(panier.restaurantId);
  const [restaurantAutorise, setRestaurantAutorise] = useState<string | null>(null);
  const restaurantTable = !compte.connecte && tableScannee ? panier.restaurantId : null;
  useEffect(() => {
    if (!restaurantTable) return;
    let annule = false;
    lireServiceSurPlaceAction(restaurantTable)
      .then((r) => {
        if (!annule) setRestaurantAutorise(r?.accepteSurPlace && r.sansCompte ? restaurantTable : null);
      })
      .catch(() => {
        if (!annule) setRestaurantAutorise(null);
      });
    return () => {
      annule = true;
    };
  }, [restaurantTable]);
  const invitePossible = restaurantTable !== null && restaurantAutorise === restaurantTable;

  if (design) {
    if (!pret) {
      return (
        <>
          <h1 className="ti-t1">Votre commande</h1>
          <div role="status" aria-busy="true">
            <span className="ti-masque">Chargement de votre commande…</span>
            <CarteChargement />
          </div>
        </>
      );
    }
    if (panier.lignes.length === 0 || panier.restaurantId === null) {
      return (
        <>
          <h1 className="ti-t1">Votre commande</h1>
          <EtatVide titre="Votre panier est vide" texte="Rien à commander pour le moment." action={<Link href="/" className="ti-btn ti-btn--principal">Trouver un plat</Link>} />
        </>
      );
    }
    return (
      <>
        <h1 className="ti-t1">Votre commande</h1>
        <RecapCommandeSpeedfood panier={panier} />
        {compte.connecte || invitePossible ? (
          <FormulaireCommande panier={panier} cleSiteTurnstile={cleSiteTurnstile} compte={compte} quartiersLivraison={quartiersLivraison} invite={!compte.connecte} design />
        ) : (
          <DerniereEtapeSpeedfood totalGnf={sousTotalPanier(panier)}>
            <ConnexionForm suite="/commande" role="client" />
            <Link href={avecSuite("/entrer", "/commande")} className="ti-btn ti-btn--contour ti-btn--large">Créer un compte</Link>
          </DerniereEtapeSpeedfood>
        )}
        <p className="ti-petit ti-doux">Une fois envoyée, votre commande attend la réponse de l&apos;établissement. Vous suivez tout sur la page de suivi.</p>
      </>
    );
  }

  if (!pret) {
    return (
      <main className="commande-page">
        <h1 className="commande-titre">Votre commande</h1>
        <div className="squelette" role="status" aria-busy="true">
          <span className="sr-only">Chargement de votre commande…</span>
        </div>
      </main>
    );
  }

  if (panier.lignes.length === 0 || panier.restaurantId === null) {
    return (
      <main className="commande-page">
        <h1 className="commande-titre">Votre commande</h1>
        <Card className="commande-vide">
          <VecteurPanierVide />
          <p className="commande-vide-texte">Votre panier est vide : rien à commander pour le moment.</p>
          <Link href="/restaurants" className="btn btn-primary">
            Voir les restaurants
          </Link>
        </Card>
      </main>
    );
  }

  return (
    <main className="commande-page">
      <LienRetour href="/panier">Retour au panier</LienRetour>

      <h1 className="commande-titre">
        Votre commande
      </h1>

      <div className="commande-grille">
      <div className="commande-recap">
      <Card>
        <p className="commande-recap-titre">
          {panier.restaurantNom} · {nombreArticlesPanier(panier)} article
          {nombreArticlesPanier(panier) > 1 ? "s" : ""}
        </p>
        {panier.lignes.map((ligne) => (
          <div key={ligne.cle} className="commande-recap-ligne">
            <span>
              {ligne.quantite} × {ligne.nom}
              {ligne.options.length > 0 ? (
                <span className="commande-recap-options">
                  {ligne.options.map((o) => o.nom).join(", ")}
                </span>
              ) : null}
            </span>
            <strong className="commande-recap-prix">
              {(prixLigne(ligne) * ligne.quantite).toLocaleString("fr-FR")} GNF
            </strong>
          </div>
        ))}
        <div className="commande-recap-total">
          <span>Sous-total indicatif</span>
          <span>{sousTotalPanier(panier).toLocaleString("fr-FR")} GNF</span>
        </div>
        <p className="commande-note">
          Montant indicatif : le serveur recalcule les prix et la disponibilité au moment de
          l&apos;envoi, et le restaurant confirme la commande.
        </p>
      </Card>
      </div>

      <div className="commande-formulaire">
      <h2 className="commande-formulaire-titre">
        {compte.connecte || invitePossible ? "Vos coordonnées" : "Connexion"}
      </h2>

      {compte.connecte || invitePossible ? (
        <FormulaireCommande panier={panier} cleSiteTurnstile={cleSiteTurnstile} compte={compte} quartiersLivraison={quartiersLivraison} invite={!compte.connecte} />
      ) : (
        <Card className="commande-connexion">
          {/* Depuis Commander, l'intention client est connue : la connexion client est ICI (29/11/2026), sans choix de rôle ; après connexion, retour à /commande
              (même panier, mêmes quantités). Une erreur de saisie garde la destination (le formulaire la renvoie). */}
          <p className="commande-connexion-titre">Connectez-vous pour envoyer votre commande</p>
          <p className="commande-connexion-texte">Votre panier est gardé pendant la connexion.</p>
          <ConnexionForm suite="/commande" role="client" />
          <div className="commande-connexion-actions">
            <Link href={avecSuite("/entrer", "/commande")} className="btn btn-secondary btn-block">
              Créer un compte
            </Link>
          </div>
        </Card>
      )}

      <Alert ton="info" className="commande-avis">
        Une fois envoyée, votre commande reste « en attente » jusqu&apos;à la réponse du restaurant.
        Vous recevrez un lien de suivi à conserver.
      </Alert>
      </div>
      </div>
    </main>
  );
}
