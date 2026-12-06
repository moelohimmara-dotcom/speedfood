"use client";
import { EtatVide } from "@/takeit/composants";
import { CadreSpeedfoodBase } from "@/speedfood/cadre-base";

/** Erreur inattendue de la liste d'une catégorie (lot L7) : pas de page blanche, un bouton pour réessayer. */
export default function ErreurCategorie({ reset }: { reset: () => void }) {
  return (
    <CadreSpeedfoodBase actif="accueil">
      <EtatVide icone="alerte" titre="Le service ne répond pas" texte="La page n'a pas pu s'afficher. Vérifiez votre connexion puis réessayez." action={<button type="button" className="ti-btn ti-btn--principal" onClick={reset}>Réessayer</button>} />
    </CadreSpeedfoodBase>
  );
}
