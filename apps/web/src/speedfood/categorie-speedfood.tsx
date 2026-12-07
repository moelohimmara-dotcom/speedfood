import Link from "next/link";
import ArrowLeft from "lucide-react/icons/arrow-left";
import Check from "lucide-react/icons/check";
import CookingPot from "lucide-react/icons/cooking-pot";
import { Alerte, EtatVide } from "@/takeit/composants";
import { CATEGORIES_PLATS, listeDeCategorie, type CleCategoriePlats } from "@/lib/site/categories-plats";
import { formaterPrixGnf } from "@/lib/menu/ouverture";
import type { DonneesAccueil } from "@/lib/site/accueil";
import { CadreSpeedfood } from "./cadre-speedfood";
import { adresseVignette } from "@/lib/menu/vignette-photo";

/**
 * Liste d'une catégorie de plats (lot L2, écran 3 de la maquette D). Sans familles de plats ni prix suivis dans le temps, la carte
 * montre le prix le plus bas du menu ; les signaux de prix, la distance et les sous-familles viendront avec le modèle de données.
 */
export function CategorieSpeedfood({ donnees, cle, seulementOuverts }: { donnees: DonneesAccueil; cle: CleCategoriePlats; seulementOuverts: boolean }) {
  const categorie = CATEGORIES_PLATS.find((c) => c.cle === cle)!;
  const { liste, ouverts, total } = listeDeCategorie(donnees.restaurants, cle, seulementOuverts);
  const base = `/categorie/${cle}`;

  return (
    <CadreSpeedfood actif="accueil">
      <div className="sf-titre-page">
        <Link href="/" className="sf-icone-lien" aria-label="Retour à l'accueil"><ArrowLeft size={24} aria-hidden="true" /></Link>
        <h1 className="ti-t1">{categorie.libelle}</h1>
      </div>

      {donnees.erreur ? (
        <Alerte type="danger" titre="Les établissements n'ont pas pu être chargés">Vérifiez votre connexion puis rechargez la page.</Alerte>
      ) : (
        <section className="sf-section" aria-labelledby="sf-compte">
          <nav className="sf-rangee" aria-label="Filtres">
            <Link href={seulementOuverts ? base : `${base}?ouvert=1`} className="sf-puce" data-actif={seulementOuverts || undefined}>
              {seulementOuverts && <Check size={16} aria-hidden="true" />}Ouvert maintenant{seulementOuverts && <span className="ti-masque"> (filtre actif)</span>}
            </Link>
          </nav>
          <p id="sf-compte" className="sf-compte" aria-live="polite"><b>{ouverts} ouvert{ouverts > 1 ? "s" : ""}</b> sur {total} adresse{total > 1 ? "s" : ""}</p>

          {liste.length === 0 ? (
            <EtatVide titre={seulementOuverts ? "Rien d'ouvert pour l'instant" : "Aucun établissement ici"} texte={seulementOuverts ? "Retirez le filtre pour voir toutes les adresses." : "Revenez bientôt, de nouvelles adresses arrivent."} />
          ) : (
            <ul className="sf-liste">
              {liste.map((r) => {
                const ouvert = r.ouvert && r.accepteCommandes;
                const image = r.photoUrl ?? r.logoUrl;
                const prix = (donnees.platsParRestaurant.get(r.id) ?? []).filter((p) => p.disponible).map((p) => p.prixPromo ?? p.prix);
                return (
                  <li key={r.id}>
                    <Link href={`/restaurants/${r.id}`} className="sf-etab" data-ferme={!ouvert || undefined}>
                      <span className="sf-etab__image">
                        {/* eslint-disable-next-line @next/next/no-img-element -- vignette de 64 px, chargée à la demande */}
                        {image ? <img src={adresseVignette(image)} alt="" loading="lazy" decoding="async" /> : <CookingPot size={28} aria-hidden="true" />}
                      </span>
                      <span className="sf-etab__info">
                        <span className="sf-etab__nom">{r.nom}</span>
                        <span className="sf-etab__meta">{ouvert ? <span className="sf-ouvert">Ouvert</span> : <span>Fermé</span>}{r.lieu && <> · {r.lieu}</>}</span>
                        {prix.length > 0 && <span className="sf-etab__prix"><span>À partir de</span><span className="ti-prix">{formaterPrixGnf(Math.min(...prix))}</span></span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </CadreSpeedfood>
  );
}
