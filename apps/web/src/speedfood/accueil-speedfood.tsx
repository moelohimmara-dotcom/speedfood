import Link from "next/link";
import CookingPot from "lucide-react/icons/cooking-pot";
import Flame from "lucide-react/icons/flame";
import Sandwich from "lucide-react/icons/sandwich";
import Coffee from "lucide-react/icons/coffee";
import Soup from "lucide-react/icons/soup";
import Search from "lucide-react/icons/search";
import ShoppingBag from "lucide-react/icons/shopping-bag";
import Globe from "lucide-react/icons/globe";
import CakeSlice from "lucide-react/icons/cake-slice";
import CupSoda from "lucide-react/icons/cup-soda";
import ChefHat from "lucide-react/icons/chef-hat";
import { Alerte } from "@/takeit/composants";
import { categoriesNonVides, type CleCategoriePlats } from "@/lib/site/categories-plats";
import type { DonneesAccueil } from "@/lib/site/accueil";
import { photoDePlat, photosDeCategories, vraiePhoto } from "@/lib/site/photos-accueil";
import { adresseVignette } from "@/lib/menu/vignette-photo";
import { CadreSpeedfood } from "./cadre-speedfood";
import { LigneZone, ListeBientot, ApercuPrix, RangeeOuverts, type OuvertAccueil } from "./zone-accueil";
import { ouvrentBientot, prixDeLAccueil } from "@/lib/site/prix-accueil";
import { momentConakry } from "@/lib/horaires/horaires";
import { commandeEnLigneOuverte } from "@/lib/commande/ouverture-serveur";

const ICONES: Record<CleCategoriePlats, typeof Flame> = {
  "cuisine-guineenne": CookingPot, grillades: Flame, "fast-food": Sandwich, "petit-dejeuner": Coffee, "cuisines-afrique": Soup,
  "cuisines-monde": Globe, patisseries: CakeSlice, boissons: CupSoda, traiteur: ChefHat,
};

/**
 * Accueil du nouveau design (SF-UX-001) : découvrir et agir. La comparaison elle-même vit sur /recherche ; ici, la promesse, les
 * deux entrées (comparer, commander), ce qui est ouvert, les catégories et un court aperçu des prix.
 * Pas d'entrée « Réserver » : elle viendra quand des restaurants accepteront les réservations.
 */
export async function AccueilSpeedfood({ donnees }: { donnees: DonneesAccueil }) {
  const commandeOuverte = await commandeEnLigneOuverte();

  // La rangée se range dans le navigateur selon la zone choisie (zone-accueil.tsx) et en montre 10, comme avant. Les 10 premiers
  // APRÈS ce rangement ne sont pas connus ici : on en envoie 30, pour que ceux de la zone aient leur place.
  const carte = (r: (typeof donnees.restaurants)[number]): OuvertAccueil => ({
    id: r.id, nom: r.nom, lieu: r.lieu, image: vraiePhoto(r.photoUrl) ?? photoDePlat(donnees.platsParRestaurant.get(r.id) ?? []) ?? r.logoUrl ?? null,
    quartierId: r.quartierId, communeId: r.communeId, prefectureId: r.prefectureId, regionId: r.regionId,
  });
  const ouverts = donnees.ouverts.slice(0, 30).map(carte);
  // Moins de trois adresses ouvertes (la nuit surtout) : on montre aussi celles qui ouvrent ensuite.
  const bientot = donnees.ouverts.length < 3
    ? ouvrentBientot(donnees.restaurants, donnees.maintenant).slice(0, 30).map((b) => ({ ...carte(b.restaurant), quand: b.libelle }))
    : [];
  const prix = prixDeLAccueil(donnees.restaurants, donnees.platsParRestaurant, donnees.maintenant, donnees.prixFraicheurJours);
  const toutFerme = donnees.ouverts.length === 0 && bientot.length > 0;
  const heure = Math.floor(momentConakry(donnees.maintenant).minute / 60);
  const categories = categoriesNonVides(donnees.restaurants);
  const photos = photosDeCategories(categories.map((c) => c.cle), donnees.restaurants, donnees.platsParRestaurant);

  return (
    <CadreSpeedfood actif="accueil">
      <section className="sf-carte-q" aria-labelledby="sf-q-titre">
        <h1 id="sf-q-titre" className="ti-t1">Combien ça <em>coûte</em>&nbsp;?</h1>
        <p className="ti-doux">{toutFerme ? `Il est ${heure} h à Conakry. Comparez les prix maintenant, les cuisines ouvrent bientôt.` : commandeOuverte ? "Les restaurants de Guinée au même endroit : comparez les prix et commandez." : "Les restaurants de Guinée au même endroit : comparez les prix et réservez votre table."}</p>
        <nav className="sf-usages" aria-label="Que voulez-vous faire ?">
          <Link href="/recherche" className="sf-usage" data-principal>
            <Search size={24} aria-hidden="true" />
            <span><b>Comparer les prix</b><small>Le même plat, d&apos;une adresse à l&apos;autre</small></span>
          </Link>
          {commandeOuverte ? (
            <Link href="/restaurants?ouvert=1&commandes=1" className="sf-usage">
              <ShoppingBag size={24} aria-hidden="true" />
              <span><b>Commander</b><small>Livraison ou à emporter</small></span>
            </Link>
          ) : (
            <Link href="/restaurants" className="sf-usage">
              <ChefHat size={24} aria-hidden="true" />
              <span><b>Choisir un restaurant</b><small>Menus et réservation de table</small></span>
            </Link>
          )}
        </nav>
        <LigneZone />
      </section>

      {donnees.erreur ? (
        <Alerte type="danger" titre="Les établissements n'ont pas pu être chargés">Vérifiez votre connexion puis rechargez la page.</Alerte>
      ) : (
        <>

          {!toutFerme && (
            <section className="sf-section" aria-labelledby="sf-ouverts">
              <div className="sf-section__titre">
                <h2 id="sf-ouverts" className="ti-t2">Ouvert maintenant</h2>
                <Link href={commandeOuverte ? "/restaurants?ouvert=1&commandes=1" : "/restaurants?ouvert=1"} className="sf-lien">Tout voir</Link>
              </div>
              <RangeeOuverts ouverts={ouverts} />
            </section>
          )}

          {bientot.length > 0 && (
            <section className="sf-section" aria-labelledby="sf-bientot">
              <div className="sf-section__titre">
                <h2 id="sf-bientot" className="ti-t2">Ouvrent bientôt</h2>
                <Link href="/restaurants" className="sf-lien">Tout voir</Link>
              </div>
              <ListeBientot adresses={bientot} />
            </section>
          )}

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

          <ApercuPrix prix={prix} />
        </>
      )}
    </CadreSpeedfood>
  );
}
