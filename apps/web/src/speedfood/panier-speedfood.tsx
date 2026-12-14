"use client";
import { useCommandeOuverte } from "@/components/commande/ouverture";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import Minus from "lucide-react/icons/minus";
import Plus from "lucide-react/icons/plus";
import Trash2 from "lucide-react/icons/trash-2";
import ShoppingBag from "lucide-react/icons/shopping-bag";
import CookingPot from "lucide-react/icons/cooking-pot";
import { changerQuantite, nombreArticlesPanier, prixLigne, sousTotalPanier, supprimerArticle, usePanier, usePanierPret, QUANTITE_MAX_LIGNE } from "@/components/panier/panier";
import { ComplementsPanier } from "@/components/panier/ComplementsPanier";
import { Alerte, CarteChargement, EtatVide } from "@/takeit/composants";
import { formaterPrixGnf } from "@/lib/menu/ouverture";
import { adresseVignette } from "@/lib/menu/vignette-photo";
import { BudgetPanier } from "./budget-panier";

/** Icône du panier de l'en-tête, avec le nombre d'articles (rien tant que le panier est vide). */
export function LienPanier() {
  const panier = usePanier();
  const n = nombreArticlesPanier(panier);
  if (!useCommandeOuverte()) return null;
  return (
    <Link href="/panier" prefetch={false} className="sf-icone-lien sf-lien-panier" aria-label={n > 0 ? `Panier, ${n} article${n > 1 ? "s" : ""}` : "Panier"}>
      <ShoppingBag size={24} strokeWidth={2} aria-hidden="true" />
      {n > 0 && <span className="sf-pastille" aria-hidden="true">{n > 99 ? "99+" : n}</span>}
    </Link>
  );
}

/** Panier du nouveau design (lot L4) : mêmes règles que l'ancien (local à l'appareil, un seul établissement, tout recalculé à la commande). */
export function PanierSpeedfood() {
  const panier = usePanier();
  const pret = usePanierPret();
  const n = nombreArticlesPanier(panier);
  // Message de « Commander à nouveau » (plats retirés, etc.), affiché comme texte.
  const info = useSyncExternalStore(() => () => {}, () => (new URLSearchParams(window.location.search).get("info") ?? "").slice(0, 300) || null, () => null);

  return (
    <>
      <h1 className="ti-t1">Votre panier</h1>
      {info && <Alerte type="info" titre={info} />}
      {!pret ? (
        <CarteChargement />
      ) : panier.lignes.length === 0 ? (
        <EtatVide titre="Votre panier est vide" texte="Choisissez un établissement et ajoutez ses plats." action={<Link href="/" className="ti-btn ti-btn--principal">Trouver un plat</Link>} />
      ) : (
        <div className="sf-panier">
          <section className="sf-section" aria-label={`Plats de ${panier.restaurantNom ?? "l'établissement"}`}>
            <p className="sf-fiche-sous">Chez <b>{panier.restaurantNom ?? "l'établissement"}</b> · un panier, un seul établissement</p>
            <ul className="sf-plats">
              {panier.lignes.map((l) => (
                <li key={l.cle} className="sf-plat">
                  <span className="sf-plat__image">
                    {/* eslint-disable-next-line @next/next/no-img-element -- miniature déjà affichée sur la fiche */}
                    {l.photoUrl ? <img src={adresseVignette(l.photoUrl)} alt="" decoding="async" /> : <CookingPot size={22} aria-hidden="true" />}
                  </span>
                  <span className="sf-plat__info">
                    <span className="sf-plat__nom">{l.nom}</span>
                    {l.options.length > 0 && <span className="sf-plat__desc">{l.options.map((o) => `${o.nom} (+${formaterPrixGnf(o.prix)})`).join(", ")}</span>}
                    <span className="sf-plat__prix"><span className="ti-prix">{formaterPrixGnf(prixLigne(l) * l.quantite)}</span>{l.quantite > 1 && <span className="ti-petit ti-doux">{formaterPrixGnf(prixLigne(l))} l&apos;unité</span>}</span>
                  </span>
                  <span className="sf-quantite" role="group" aria-label={`Quantité de ${l.nom}`}>
                    {l.quantite > 1 ? (
                      <button type="button" onClick={() => changerQuantite(l.cle, l.quantite - 1)} aria-label={`Retirer un ${l.nom}`}><Minus size={18} aria-hidden="true" /></button>
                    ) : (
                      <button type="button" onClick={() => supprimerArticle(l.cle)} aria-label={`Supprimer ${l.nom} du panier`}><Trash2 size={18} aria-hidden="true" /></button>
                    )}
                    <output aria-live="polite">{l.quantite}</output>
                    <button type="button" onClick={() => changerQuantite(l.cle, l.quantite + 1)} disabled={l.quantite >= QUANTITE_MAX_LIGNE} aria-label={`Ajouter un ${l.nom}`}><Plus size={18} aria-hidden="true" /></button>
                  </span>
                </li>
              ))}
            </ul>
            {panier.restaurantId && <Link href={`/restaurants/${panier.restaurantId}`} className="sf-lien">Ajouter un autre plat</Link>}
          </section>

          <aside className="sf-panier__cote">
          <BudgetPanier />
          <section className="sf-faits sf-recap" aria-label="Récapitulatif">
            <div><span>Sous-total, {n} article{n > 1 ? "s" : ""}</span><span className="ti-prix">{formaterPrixGnf(sousTotalPanier(panier))}</span></div>
            <p className="ti-petit ti-doux">L&apos;établissement confirme le prix et la disponibilité à réception. Frais de livraison calculés à l&apos;étape suivante.</p>
          </section>
          <Link href="/commande" className="ti-btn ti-btn--principal ti-btn--large">Passer la commande</Link>
          </aside>

          {panier.restaurantId && <ComplementsPanier restaurantId={panier.restaurantId} restaurantNom={panier.restaurantNom} lignes={panier.lignes} />}
          <p className="ti-petit ti-doux">Votre panier est conservé sur cet appareil seulement.</p>
        </div>
      )}
    </>
  );
}
