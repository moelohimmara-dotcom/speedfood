import Search from "lucide-react/icons/search";
import ArrowRight from "lucide-react/icons/arrow-right";
import { RECHERCHE_LONGUEUR_MAX } from "@/lib/commande/regles-commande";

/**
 * Champ de recherche par article, PARTAGÉ entre l'accueil et la page de recherche (SF-02) :
 * même libellé, même borne de saisie, même bouton. `action` est l'adresse du formulaire parent
 * (les deux pages cherchent sur /recherche) ; le champ ne porte que la requête `q`.
 */
export function ChampRechercheArticle({ id, defaut = "" }: { id: string; defaut?: string }) {
  return (
    <div className="recherche-offres-ligne">
      <label htmlFor={id} className="sr-only">Qu&apos;est-ce que vous cherchez ?</label>
      <div className="recherche-offres-champ">
        <Search size={20} strokeWidth={2} aria-hidden="true" />
        <input id={id} name="q" type="search" maxLength={RECHERCHE_LONGUEUR_MAX} defaultValue={defaut} placeholder="Un plat, une boisson, un produit…" autoComplete="off" className="input" />
      </div>
      <button type="submit" className="btn btn-primary recherche-offres-bouton">
        <span className="recherche-offres-bouton-texte">Chercher</span>
        <ArrowRight size={22} strokeWidth={2.5} aria-hidden="true" />
      </button>
    </div>
  );
}
