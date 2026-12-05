import Link from "next/link";
import CookingPot from "lucide-react/icons/cooking-pot";
import Flame from "lucide-react/icons/flame";
import Sandwich from "lucide-react/icons/sandwich";
import Coffee from "lucide-react/icons/coffee";
import Soup from "lucide-react/icons/soup";
import Globe from "lucide-react/icons/globe";
import CakeSlice from "lucide-react/icons/cake-slice";
import CupSoda from "lucide-react/icons/cup-soda";
import ChefHat from "lucide-react/icons/chef-hat";
import { Alerte, Bouton, Recherche } from "@/takeit/composants";
import { categoriesNonVides, type CleCategoriePlats } from "@/lib/site/categories-plats";
import type { DonneesAccueil } from "@/lib/site/accueil";
import { CadreSpeedfood } from "./cadre-speedfood";

const ICONES: Record<CleCategoriePlats, typeof Flame> = {
  "cuisine-guineenne": CookingPot, grillades: Flame, "fast-food": Sandwich, "petit-dejeuner": Coffee, "cuisines-afrique": Soup,
  "cuisines-monde": Globe, patisseries: CakeSlice, boissons: CupSoda, traiteur: ChefHat,
};

/**
 * Accueil du nouveau design (lot L1). La carte « Combien ça coûte ? » mène à la recherche, qui met déjà le plat demandé côte à côte
 * partout : la réglette de prix de la maquette viendra avec le modèle de données (familles et formats de plats).
 */
export function AccueilSpeedfood({ donnees }: { donnees: DonneesAccueil }) {
  const plats = [...new Set(donnees.suggestions.map((s) => s.platNom))].slice(0, 4);
  const ouverts = donnees.ouverts.slice(0, 10);
  const categories = categoriesNonVides(donnees.restaurants);

  return (
    <CadreSpeedfood actif="accueil">
      <section className="sf-carte-q" aria-labelledby="sf-q-titre">
        <h1 id="sf-q-titre" className="ti-t1">Combien ça <em>coûte</em>&nbsp;?</h1>
        <form action="/recherche" method="get">
          <Recherche name="q" required libelle="Rechercher un plat" indication="Poulet braisé, riz sauce…" />
          <Bouton type="submit">Comparer les prix</Bouton>
        </form>
        {plats.length > 0 && (
          <nav className="sf-rangee" aria-label="Plats souvent cherchés">
            {plats.map((p) => <Link key={p} href={`/recherche?q=${encodeURIComponent(p)}`} className="sf-puce">{p}</Link>)}
          </nav>
        )}
      </section>

      {donnees.erreur ? (
        <Alerte type="danger" titre="Les établissements n'ont pas pu être chargés">Vérifiez votre connexion puis rechargez la page.</Alerte>
      ) : (
        <>
          <section className="sf-section" aria-labelledby="sf-ouverts">
            <div className="sf-section__titre">
              <h2 id="sf-ouverts" className="ti-t2">Ouvert maintenant</h2>
              <Link href="/restaurants" className="sf-lien">Tout voir</Link>
            </div>
            {ouverts.length > 0 ? (
              <div className="sf-rangee">
                {ouverts.map((r) => {
                  const image = r.photoUrl ?? r.logoUrl;
                  return (
                    <Link key={r.id} href={`/restaurants/${r.id}`} className="sf-proche">
                      <span className="sf-proche__image">
                        {/* eslint-disable-next-line @next/next/no-img-element -- vignette de 48 px, chargée à la demande */}
                        {image ? <img src={image} alt="" loading="lazy" /> : <CookingPot size={24} aria-hidden="true" />}
                      </span>
                      <div>
                        <div className="sf-proche__nom">{r.nom}</div>
                        <div className="sf-proche__info"><span className="sf-ouvert">Ouvert</span> · {r.lieu}</div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <p className="ti-petit ti-doux">Aucun établissement n&apos;est ouvert en ce moment.</p>
            )}
          </section>

          {categories.length > 0 && (
            <section className="sf-section" aria-labelledby="sf-categories">
              <h2 id="sf-categories" className="ti-t2">Catégories</h2>
              <nav className="sf-categories" aria-labelledby="sf-categories">
                {categories.map((c) => {
                  const Icone = ICONES[c.cle];
                  return (
                    <Link key={c.cle} href={`/restaurants?groupe=${c.cle}`} className="sf-categorie" aria-label={`${c.libelle}, ${c.nombre} établissement${c.nombre > 1 ? "s" : ""}`}>
                      <span><Icone size={24} strokeWidth={2} aria-hidden="true" /></span>
                      {c.court}
                    </Link>
                  );
                })}
              </nav>
            </section>
          )}
        </>
      )}
    </CadreSpeedfood>
  );
}
