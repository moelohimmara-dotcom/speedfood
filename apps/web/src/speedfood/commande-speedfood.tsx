"use client";
/**
 * Commande au nouveau design (lot C2, maquette D écran 9 « Panier et validation » et écran 30 « Dernière étape »).
 * Pièces d'affichage seulement : la logique (validation, envoi, idempotence, recalcul serveur) reste dans FormulaireCommande,
 * partagée avec l'ancien design. Le client paie APRÈS l'acceptation de l'établissement (décision du 05/12/2026).
 */
import Link from "next/link";
import Bike from "lucide-react/icons/bike";
import ShoppingBag from "lucide-react/icons/shopping-bag";
import Utensils from "lucide-react/icons/utensils";
import CookingPot from "lucide-react/icons/cooking-pot";
import type { ModeRetrait } from "@/lib/contracts/commande";
import { nombreArticlesPanier, prixLigne, sousTotalPanier, type Panier } from "@/components/panier/panier";
import { formaterPrixGnf } from "@/lib/menu/ouverture";
import { Alerte } from "@/takeit/composants";

/** Rappel du panier en tête de la commande : plats, quantités, prix, et un lien pour modifier. */
export function RecapCommandeSpeedfood({ panier }: { panier: Panier }) {
  const n = nombreArticlesPanier(panier);
  return (
    <section className="sf-section" aria-labelledby="sf-commande-recap">
      <div className="sf-commande-tete">
        <h2 id="sf-commande-recap" className="ti-t3">{panier.restaurantNom ?? "Votre établissement"}</h2>
        <Link href="/panier" className="sf-lien">Modifier</Link>
      </div>
      <ul className="sf-plats">
        {panier.lignes.map((l) => (
          <li key={l.cle} className="sf-plat">
            <span className="sf-plat__image">
              {/* eslint-disable-next-line @next/next/no-img-element -- miniature déjà affichée sur la fiche */}
              {l.photoUrl ? <img src={l.photoUrl} alt="" /> : <CookingPot size={22} aria-hidden="true" />}
            </span>
            <span className="sf-plat__info">
              <span className="sf-plat__nom">{l.nom}</span>
              {l.options.length > 0 && <span className="sf-plat__desc">{l.options.map((o) => o.nom).join(", ")}</span>}
              <span className="sf-plat__prix"><span className="ti-prix">{formaterPrixGnf(prixLigne(l) * l.quantite)}</span></span>
            </span>
            <span className="sf-commande-quantite"><span className="ti-masque">Quantité : </span>{l.quantite}</span>
          </li>
        ))}
      </ul>
      <p className="ti-petit ti-doux">{n} article{n > 1 ? "s" : ""}, {formaterPrixGnf(sousTotalPanier(panier))}. Les prix sont vérifiés à l&apos;envoi de la commande.</p>
    </section>
  );
}

/** Connexion demandée seulement au moment d'envoyer (écran 30) : le panier est gardé, on revient ici juste après. */
export function DerniereEtapeSpeedfood({ totalGnf, children }: { totalGnf: number; children: React.ReactNode }) {
  return (
    <section className="sf-section sf-derniere-etape" aria-labelledby="sf-derniere-etape">
      <h2 id="sf-derniere-etape" className="ti-t2">Dernière étape</h2>
      <p>Connectez-vous pour envoyer votre commande. Votre panier de <b className="ti-prix">{formaterPrixGnf(totalGnf)}</b> est gardé, vous y revenez juste après.</p>
      {children}
    </section>
  );
}

/** « Comment le recevoir ? » : grandes cases (livré, à emporter, sur place si une table a été scannée), en vrai groupe radio. */
export function ChoixModeSpeedfood({ mode, onChange, avecTable, livraisonTexte }: { mode: ModeRetrait; onChange: (m: ModeRetrait) => void; avecTable: boolean; livraisonTexte: string }) {
  const options: { valeur: ModeRetrait; libelle: string; texte: string; icone: React.ReactNode }[] = [
    { valeur: "livraison", libelle: "Livré", texte: livraisonTexte, icone: <Bike size={28} aria-hidden="true" /> },
    { valeur: "retrait", libelle: "À emporter", texte: "Vous passez le récupérer", icone: <ShoppingBag size={28} aria-hidden="true" /> },
  ];
  if (avecTable) options.unshift({ valeur: "sur_place", libelle: "Sur place", texte: "Servi à votre table", icone: <Utensils size={28} aria-hidden="true" /> });
  return (
    <fieldset className="sf-modes">
      <legend className="ti-t3">Comment le recevoir ?</legend>
      <div className="sf-modes__cases">
        {options.map((o) => (
          <label key={o.valeur} className="sf-mode">
            <input type="radio" name="sf-mode" value={o.valeur} checked={mode === o.valeur} onChange={() => onChange(o.valeur)} />
            <span className="sf-mode__icone">{o.icone}</span>
            <span className="sf-mode__libelle">{o.libelle}</span>
            <small>{o.texte}</small>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Paiement : rien n'est payé avant l'acceptation de l'établissement ; les moyens s'affichent ensuite sur le suivi. */
export function PaiementApresAcceptation() {
  return (
    <section className="sf-faits sf-commande-paiement" aria-labelledby="sf-commande-paiement">
      <div>
        <h2 id="sf-commande-paiement" className="ti-t3">Paiement</h2>
        <p className="ti-doux">Rien à payer maintenant. Dès que l&apos;établissement accepte votre commande, votre suivi propose de payer : Orange Money ou MTN MoMo, en ligne quand c&apos;est ouvert, ou directement à l&apos;établissement.</p>
      </div>
    </section>
  );
}

/** Total répété avant le bouton : plats, livraison (ou « à confirmer »), total. */
export function TotauxSpeedfood({ platsGnf, livraisonGnf, livraison }: { platsGnf: number; livraisonGnf: number | null; livraison: boolean }) {
  return (
    <section className="sf-faits sf-recap sf-commande-totaux" aria-label="Total">
      <div><span>Plats</span><span className="ti-prix">{formaterPrixGnf(platsGnf)}</span></div>
      {livraison && <div><span>Livraison</span><span className="ti-prix">{livraisonGnf === null ? "à confirmer" : `+ ${formaterPrixGnf(livraisonGnf)}`}</span></div>}
      <div><span>{livraison && livraisonGnf === null ? "Total hors livraison" : "Total"}</span><span className="ti-prix">{formaterPrixGnf(platsGnf + (livraisonGnf ?? 0))}</span></div>
    </section>
  );
}

/** Prix modifié depuis l'ajout au panier : l'ancien et le nouveau total, à valider de nouveau. */
export function PrixModifieSpeedfood({ ancienGnf, nouveauGnf }: { ancienGnf: number; nouveauGnf: number }) {
  return (
    <Alerte type="attention" titre="Le prix a changé">
      <p>L&apos;établissement a mis à jour ses prix : les plats passent de {formaterPrixGnf(ancienGnf)} à {formaterPrixGnf(nouveauGnf)}. Validez de nouveau pour commander à ce prix, ou modifiez votre panier.</p>
    </Alerte>
  );
}

/** Adresse hors de la zone ou trop loin : le message du serveur, et la sortie « À emporter ». */
export function HorsZoneSpeedfood({ message, onEmporter }: { message: string; onEmporter: () => void }) {
  return (
    <div className="sf-hors-zone">
      <Alerte type="attention" titre="Livraison impossible à cette adresse">
        <p>{message}</p>
      </Alerte>
      <button type="button" className="ti-btn ti-btn--secondaire" onClick={onEmporter}>Choisir À emporter</button>
    </div>
  );
}
