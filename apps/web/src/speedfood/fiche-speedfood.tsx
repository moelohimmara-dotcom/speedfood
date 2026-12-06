import Link from "next/link";
import ArrowLeft from "lucide-react/icons/arrow-left";
import Clock from "lucide-react/icons/clock";
import MapPin from "lucide-react/icons/map-pin";
import Wallet from "lucide-react/icons/wallet";
import CookingPot from "lucide-react/icons/cooking-pot";
import { Alerte } from "@/takeit/composants";
import { formaterPrixGnf } from "@/lib/menu/ouverture";
import type { OptionPanier } from "@/components/panier/panier";
import type { CleCategoriePlats } from "@/lib/site/categories-plats";
import { BarrePanierFiche } from "./ajout-plat";
import { MenuFiche, type PlatFiche } from "./menu-fiche";

export type { PlatFiche };

export interface FicheSpeedfoodProps {
  restaurant: { id: string; nom: string; photoUrl: string | null; logoUrl: string | null; categorie: string; lieu: string; horaires: string; consignes: string | null; minimumCommande: number };
  statut: { texte: string; ton: "succes" | "neutre" | "danger" };
  /** Message à afficher quand on ne peut pas commander (fermé, pause, référencé) ; `null` si commandable. */
  avertissement: string | null;
  commandable: boolean;
  menuConfirme: string | null;
  groupes: { id: string; nom: string; plats: PlatFiche[] }[];
  options: Record<string, OptionPanier[]>;
  /** Fermé ou en pause : adresses ouvertes de la même catégorie de plats (trois au plus), ou `null`. */
  ouvertsAilleurs: { cle: CleCategoriePlats; liste: { id: string; nom: string; lieu: string; image: string | null }[] } | null;
}

/**
 * Fiche d'un établissement (lot L3, écran 7 de la maquette D). Même adresse que l'ancienne fiche (liens partagés et QR codes).
 * Viendront ensuite : favoris, partage, avis, réservation, livraison déclarée, itinéraire et les vues d'aperçu de l'équipe.
 */
export function FicheSpeedfood({ restaurant, statut, avertissement, commandable, menuConfirme, groupes, options, ouvertsAilleurs }: FicheSpeedfoodProps) {
  const image = restaurant.photoUrl ?? restaurant.logoUrl;
  return (
    <div className="sf-fiche">
      <div className="sf-fiche-haut">
        {/* eslint-disable-next-line @next/next/no-img-element -- photo de couverture fournie par l'établissement */}
        {image ? <img src={image} alt="" className="sf-fiche-haut__image" /> : <CookingPot size={56} aria-hidden="true" />}
        <Link href="/" className="sf-icone-lien sf-fiche-haut__retour" aria-label="Retour à l'accueil"><ArrowLeft size={24} aria-hidden="true" /></Link>
      </div>

      <section className="sf-section sf-fiche__id">
        <p><span className="sf-etiquette" data-ton={statut.ton}><Clock size={14} aria-hidden="true" />{statut.texte}</span></p>
        <h1 className="ti-t1">{restaurant.nom}</h1>
        <p className="sf-fiche-sous">{[restaurant.categorie, restaurant.lieu].filter(Boolean).join(" · ")}</p>
        {avertissement && <Alerte type="info" titre={avertissement}>Vous pouvez consulter le menu{ouvertsAilleurs ? " ou choisir une adresse ouverte" : ""}.</Alerte>}
      </section>

      <aside className="sf-fiche__cote" aria-label="Informations pratiques">
        <dl className="sf-faits">
          {restaurant.consignes && <div><dt><MapPin size={18} aria-hidden="true" />À savoir</dt><dd>{restaurant.consignes}</dd></div>}
          {restaurant.horaires && <div><dt><Clock size={18} aria-hidden="true" />Horaires</dt><dd>{restaurant.horaires}</dd></div>}
          {restaurant.minimumCommande > 0 && <div><dt><Wallet size={18} aria-hidden="true" />Minimum de commande</dt><dd>{formaterPrixGnf(restaurant.minimumCommande)} (plats, hors livraison)</dd></div>}
        </dl>
        <BarrePanierFiche restaurantId={restaurant.id} />
      </aside>

      {ouvertsAilleurs && (
        <section className="sf-section" aria-labelledby="sf-ailleurs">
          <div className="sf-section__titre">
            <h2 id="sf-ailleurs" className="ti-t2">Ouvert maintenant</h2>
            <Link href={`/categorie/${ouvertsAilleurs.cle}?ouvert=1`} className="sf-lien">Tout voir</Link>
          </div>
          <ul className="sf-liste">
            {ouvertsAilleurs.liste.map((r) => (
              <li key={r.id}>
                <Link href={`/restaurants/${r.id}`} className="sf-etab">
                  <span className="sf-etab__image">
                    {/* eslint-disable-next-line @next/next/no-img-element -- vignette de 64 px, chargée à la demande */}
                    {r.image ? <img src={r.image} alt="" loading="lazy" /> : <CookingPot size={28} aria-hidden="true" />}
                  </span>
                  <span className="sf-etab__info">
                    <span className="sf-etab__nom">{r.nom}</span>
                    <span className="sf-etab__meta"><span className="sf-ouvert">Ouvert</span>{r.lieu && <> · {r.lieu}</>}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="sf-section" aria-labelledby="sf-menu">
        <div className="sf-section__titre">
          <h2 id="sf-menu" className="ti-t2">Menu</h2>
          {menuConfirme && <span className="ti-petit ti-doux">{menuConfirme}</span>}
        </div>
        {groupes.every((g) => g.plats.length === 0) ? (
          <p className="ti-petit ti-doux">Cet établissement n&apos;a pas encore publié son menu.</p>
        ) : (
          <MenuFiche restaurant={{ id: restaurant.id, nom: restaurant.nom }} groupes={groupes} options={options} commandable={commandable} />
        )}
      </section>
    </div>
  );
}
