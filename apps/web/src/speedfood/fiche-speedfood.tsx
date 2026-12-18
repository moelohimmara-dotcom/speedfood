import Link from "next/link";
import ArrowLeft from "lucide-react/icons/arrow-left";
import Clock from "lucide-react/icons/clock";
import MapPin from "lucide-react/icons/map-pin";
import Wallet from "lucide-react/icons/wallet";
import Truck from "lucide-react/icons/truck";
import Banknote from "lucide-react/icons/banknote";
import Navigation from "lucide-react/icons/navigation";
import type { ReactNode } from "react";
import CookingPot from "lucide-react/icons/cooking-pot";
import { Alerte } from "@/takeit/composants";
import { formaterPrixGnf } from "@/lib/menu/ouverture";
import type { OptionPanier } from "@/components/panier/panier";
import type { CleCategoriePlats } from "@/lib/site/categories-plats";
import { BarrePanierFiche } from "./ajout-plat";
import { ActionsFiche } from "./actions-fiche";
import { MenuFiche, type PlatFiche } from "./menu-fiche";
import { adresseVignette } from "@/lib/menu/vignette-photo";

export type { PlatFiche };

export interface FicheSpeedfoodProps {
  restaurant: { id: string; nom: string; photoUrl: string | null; logoUrl: string | null; categorie: string; lieu: string; horaires: string; consignes: string | null; minimumCommande: number };
  statut: { texte: string; ton: "succes" | "neutre" | "danger" };
  /** Message à afficher quand on ne peut pas commander (fermé, pause, référencé) ; `null` si commandable. */
  avertissement: string | null;
  commandable: boolean;
  /** Restaurant de démonstration : le dire sur la fiche, à la place de l'avertissement de commande. */
  demonstration?: boolean;
  /** Lu par la page (serveur) : ce composant est rendu côté serveur, aucun crochet du navigateur ici. */
  commandeOuverte: boolean;
  menuConfirme: string | null;
  groupes: { id: string; nom: string; plats: PlatFiche[] }[];
  options: Record<string, OptionPanier[]>;
  /** Fermé ou en pause : adresses ouvertes de la même catégorie de plats (trois au plus), ou `null`. */
  ouvertsAilleurs: { cle: CleCategoriePlats; liste: { id: string; nom: string; lieu: string; image: string | null }[] } | null;
  /** Texte WhatsApp et lien absolu à copier. */
  partage: { texte: string; url: string };
  /** Liens de carte, seulement si la position est affichable. */
  carte: { voir: string; itineraire: string } | null;
  /** `null` si la fonction « zones de livraison » est éteinte ; sinon les zones déclarées (peut être vide). */
  livraison: { libelle: string; detail: string }[] | null;
  paiement: string;
  /** Réservation de table ouverte : jour affiché et premiers créneaux avec places (vide si aucune capacité fixée ou plus de place). `null` : pas de réservation. */
  reservation?: { jour: string; creneaux: { heure: string; libelle: string | null }[]; offres?: string[] } | null;
  /** Plats précommandables, à proposer sur le menu quand la réservation est ouverte. */
  reservables?: string[];
  /** Section des avis (serveur), ou rien. */
  avis?: ReactNode;
}

/**
 * Fiche d'un établissement (lot L3, écran 7 de la maquette D). Même adresse que l'ancienne fiche (liens partagés et QR codes).
 * Viendront ensuite : favoris, partage, avis, réservation, livraison déclarée, itinéraire et les vues d'aperçu de l'équipe.
 */
export function FicheSpeedfood({ restaurant, statut, avertissement, demonstration, commandable, commandeOuverte, menuConfirme, groupes, options, ouvertsAilleurs, partage, carte, livraison, paiement, reservation, reservables = [], avis }: FicheSpeedfoodProps) {
  const image = restaurant.photoUrl ?? restaurant.logoUrl;
  return (
    <div className="sf-fiche">
      {/* Sans photo, le bandeau ne garde que la hauteur de ses boutons : le menu remonte. */}
      <div className="sf-fiche-haut" data-vide={image ? undefined : ""}>
        {/* eslint-disable-next-line @next/next/no-img-element -- photo de couverture fournie par l'établissement */}
        {image ? <img src={adresseVignette(image)} alt="" className="sf-fiche-haut__image" /> : <CookingPot size={40} aria-hidden="true" />}
        <Link href="/" className="sf-icone-lien sf-fiche-haut__retour" aria-label="Retour à l'accueil"><ArrowLeft size={24} aria-hidden="true" /></Link>
        <ActionsFiche restaurantId={restaurant.id} texte={partage.texte} url={partage.url} />
      </div>

      <section className="sf-section sf-fiche__id">
        <p><span className="sf-etiquette" data-ton={statut.ton}><Clock size={14} aria-hidden="true" />{statut.texte}</span></p>
        <h1 className="ti-t1">{restaurant.nom}</h1>
        <p className="sf-fiche-sous">{[restaurant.categorie, restaurant.lieu].filter(Boolean).join(" · ")}</p>
        {/* Téléphone : l'essentiel ici, le reste des informations pratiques après le menu. */}
        {(restaurant.horaires || restaurant.minimumCommande > 0) && (
          <p className="sf-fiche__bref">
            {restaurant.horaires && <span><span className="ti-masque">Horaires : </span>{restaurant.horaires}</span>}
            {commandeOuverte && restaurant.minimumCommande > 0 && <span>Minimum {formaterPrixGnf(restaurant.minimumCommande)} (plats)</span>}
          </p>
        )}
        {demonstration && <Alerte type="info" titre="Démonstration">Ce restaurant est fictif : il sert à montrer l’application. {commandeOuverte ? "Aucune commande n’est possible." : "La réservation y est simulée : elle se confirme toute seule, mais aucune table n’est réellement réservée."}</Alerte>}
        {!demonstration && avertissement && <Alerte type="info" titre={avertissement}>Vous pouvez consulter le menu{ouvertsAilleurs ? " ou choisir une adresse ouverte" : ""}.</Alerte>}
      </section>

      <aside className="sf-fiche__cote" aria-label="Informations pratiques">
        <dl className="sf-faits">
          {restaurant.consignes && <div><dt><MapPin size={18} aria-hidden="true" />À savoir</dt><dd>{restaurant.consignes}</dd></div>}
          {restaurant.horaires && <div className="sf-faits__haut"><dt><Clock size={18} aria-hidden="true" />Horaires</dt><dd>{restaurant.horaires}</dd></div>}
          {restaurant.minimumCommande > 0 && <div className="sf-faits__haut"><dt><Wallet size={18} aria-hidden="true" />Minimum de commande</dt><dd>{formaterPrixGnf(restaurant.minimumCommande)} (plats, hors livraison)</dd></div>}
          {livraison && <div><dt><Truck size={18} aria-hidden="true" />Livraison et à emporter</dt><dd>{livraison.length > 0 ? (<><span>Zones déclarées par l&apos;établissement. L&apos;option à emporter et les conditions se confirment avec lui.</span><ul className="sf-faits__liste">{livraison.map((l) => <li key={l.libelle}><b>{l.libelle}</b>{l.detail && <> · {l.detail}</>}</li>)}</ul></>) : "Aucune zone de livraison déclarée. À emporter ou livraison : à confirmer avec l'établissement."}</dd></div>}
          <div><dt><Banknote size={18} aria-hidden="true" />Paiement</dt><dd>{paiement}</dd></div>
          {carte && <div><dt><Navigation size={18} aria-hidden="true" />Position</dt><dd className="sf-faits__liens"><a href={carte.voir} target="_blank" rel="noopener noreferrer" className="sf-lien">Voir sur la carte<span className="sr-only"> (nouvel onglet)</span></a><a href={carte.itineraire} target="_blank" rel="noopener noreferrer" className="sf-lien">Itinéraire<span className="sr-only"> (nouvel onglet)</span></a></dd></div>}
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
                    {r.image ? <img src={adresseVignette(r.image)} alt="" loading="lazy" decoding="async" /> : <CookingPot size={28} aria-hidden="true" />}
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

      {reservation && (
        <section className="sf-section" aria-labelledby="sf-resa">
          <div className="sf-section__titre">
            <h2 id="sf-resa" className="ti-t2">Réserver une table</h2>
            <Link href={`/restaurants/${restaurant.id}/reserver`} className="sf-lien">Tous les créneaux</Link>
          </div>
          {reservation.offres?.map((o) => (
            <p key={o} className="reservation-offre-mention">Offre aujourd&apos;hui : {o}</p>
          ))}
          {reservation.creneaux.length > 0 ? (
            <>
              <p className="ti-petit ti-doux">{reservation.jour}. Le restaurant confirme votre demande, aucun paiement.</p>
              <ul className="sf-creneaux">
                {reservation.creneaux.map((c) => (
                  <li key={c.heure}><Link href={`/restaurants/${restaurant.id}/reserver`} className="sf-puce">{c.heure}{c.libelle && <span className="sf-puce__n">{c.libelle}</span>}</Link></li>
                ))}
              </ul>
            </>
          ) : (
            <p className="ti-petit ti-doux">Choisissez un jour et une heure : le restaurant confirme votre demande, aucun paiement.</p>
          )}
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
          <MenuFiche restaurant={{ id: restaurant.id, nom: restaurant.nom }} groupes={groupes} options={options} commandable={commandable} reservables={reservables} />
        )}
      </section>
      {avis}
    </div>
  );
}
