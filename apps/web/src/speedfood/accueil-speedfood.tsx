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
import { photoDePlat, photosDeCategories, vraiePhoto } from "@/lib/site/photos-accueil";
import { adresseVignette } from "@/lib/menu/vignette-photo";
import { CadreSpeedfood } from "./cadre-speedfood";
import { LigneZone, RangeeOuverts, type OuvertAccueil } from "./zone-accueil";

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
  // La rangée se range dans le navigateur selon la zone choisie (zone-accueil.tsx) et en montre 10, comme avant. Les 10 premiers
  // APRÈS ce rangement ne sont pas connus ici : on en envoie 30, pour que ceux de la zone aient leur place.
  const ouverts: OuvertAccueil[] = donnees.ouverts.slice(0, 30).map((r) => ({
    id: r.id, nom: r.nom, lieu: r.lieu, image: vraiePhoto(r.photoUrl) ?? photoDePlat(donnees.platsParRestaurant.get(r.id) ?? []) ?? r.logoUrl ?? null,
    quartierId: r.quartierId, communeId: r.communeId, prefectureId: r.prefectureId, regionId: r.regionId,
  }));
  const categories = categoriesNonVides(donnees.restaurants);
  const photos = photosDeCategories(categories.map((c) => c.cle), donnees.restaurants, donnees.platsParRestaurant);

  return (
    <CadreSpeedfood actif="accueil">
      <section className="sf-carte-q" aria-labelledby="sf-q-titre">
        <h1 id="sf-q-titre" className="ti-t1">Combien ça <em>coûte</em>&nbsp;?</h1>
        <p className="ti-doux">Comparez le prix d&apos;un plat dans les restaurants près de chez vous.</p>
        <form action="/recherche" method="get">
          <Recherche name="q" required libelle="Rechercher un plat" indication="Poulet braisé, riz sauce…" />
          <Bouton type="submit">Comparer les prix</Bouton>
        </form>
        <LigneZone />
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
              <Link href="/restaurants?ouvert=1&commandes=1" className="sf-lien">Tout voir</Link>
            </div>
            <RangeeOuverts ouverts={ouverts} />
          </section>

          {categories.length > 0 && (
            <section className="sf-section" aria-labelledby="sf-categories">
              <h2 id="sf-categories" className="ti-t2">Catégories</h2>
              <nav className="sf-categories" aria-labelledby="sf-categories">
                {categories.map((c) => {
                  const Icone = ICONES[c.cle];
                  const photo = photos.get(c.cle);
                  return (
                    <Link key={c.cle} href={`/categorie/${c.cle}`} className="sf-categorie" aria-label={`${c.libelle}, ${c.nombre} établissement${c.nombre > 1 ? "s" : ""}`}>
                      <span className="sf-categorie__image">
                        <Icone size={24} strokeWidth={2} aria-hidden="true" />
                        {/* eslint-disable-next-line @next/next/no-img-element -- vignette chargée à la demande */}
                        {photo ? <img src={adresseVignette(photo)} alt="" loading="lazy" decoding="async" /> : null}
                      </span>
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
