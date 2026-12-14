"use client";
import { useCommandeOuverte } from "@/components/commande/ouverture";
import { useRef, useState } from "react";
import Link from "next/link";
import Plus from "lucide-react/icons/plus";
import Minus from "lucide-react/icons/minus";
import X from "lucide-react/icons/x";
import ShoppingBag from "lucide-react/icons/shopping-bag";
import { ajouterArticle, lirePanier, restaurerPanier, usePanier, sousTotalPanier, nombreArticlesPanier, QUANTITE_MAX_LIGNE, type OptionPanier, type RestaurantPanier } from "@/components/panier/panier";
import { annoncer } from "./message-court";
import { useConfirmation } from "@/components/console/ConsoleProviders";
import { formaterPrixGnf } from "@/lib/menu/ouverture";
import { envoyerActivite } from "@/lib/suivi/envoyer";

interface PlatAjout { id: string; nom: string; prix: number; description: string | null; photoUrl: string | null }

/**
 * Bouton « + » d'un plat et fenêtre d'ajout (maquette D, écran 21) : suppléments avec leur prix, quantité, montant dans le bouton.
 * Mêmes règles que l'ancienne fiche : panier d'un seul établissement (confirmation avant de le vider), plafonds de `gestion.ts`.
 */
export function AjoutPlat({ restaurant, plat, options }: { restaurant: RestaurantPanier; plat: PlatAjout; options: OptionPanier[] }) {
  const fenetre = useRef<HTMLDialogElement>(null);
  const confirmer = useConfirmation();
  const [choisies, setChoisies] = useState<Set<string>>(new Set());
  const [quantite, setQuantite] = useState(1);
  const optionsChoisies = options.filter((o) => choisies.has(o.id));
  const total = (plat.prix + optionsChoisies.reduce((s, o) => s + o.prix, 0)) * quantite;
  const titre = `sf-ajout-${plat.id}`;

  function ouvrir() {
    setChoisies(new Set());
    setQuantite(1);
    fenetre.current?.showModal();
    envoyerActivite({ type: "plat_vu", restaurantId: restaurant.id, articleId: plat.id });
  }

  async function ajouter() {
    const article = { id: plat.id, nom: plat.nom, prix: plat.prix, photoUrl: plat.photoUrl, options: optionsChoisies };
    const avant = lirePanier();
    let remplacer = false;
    if (ajouterArticle(restaurant, article) === "conflit") {
      fenetre.current?.close();
      const choix = await confirmer({
        titre: "Changer d'établissement ?",
        message: <p>Votre panier contient des plats d&apos;un autre établissement. Un panier ne peut en contenir qu&apos;un : le vider et ajouter « {plat.nom} » ?</p>,
        libelleAction: "Vider et ajouter",
        danger: true,
      });
      if (!choix.confirme) return;
      ajouterArticle(restaurant, article, { remplacerSiConflit: true });
      remplacer = true;
    }
    // Le premier ajout est fait ; les suivants s'empilent sur la même ligne (plafond de quantité appliqué par le panier).
    for (let i = 1; i < quantite; i++) ajouterArticle(restaurant, article);
    if (!remplacer) fenetre.current?.close();
    if (lirePanier() !== avant) envoyerActivite({ type: "panier", restaurantId: restaurant.id, articleId: plat.id });
    if (lirePanier() !== avant) annoncer({ texte: `${plat.nom} ajouté au panier.`, action: { libelle: "Annuler", etiquette: `Annuler l'ajout de ${plat.nom}`, faire: () => restaurerPanier(avant) } });
  }

  return (
    <>
      <button type="button" className="sf-ajout" onClick={ouvrir} aria-label={`Ajouter ${plat.nom} au panier`}><Plus size={20} aria-hidden="true" /></button>
      <dialog ref={fenetre} className="sf-fenetre" aria-labelledby={titre}>
        <div className="sf-fenetre__tete">
          <h2 id={titre} className="ti-t3">{plat.nom}</h2>
          <button type="button" className="sf-icone-lien" onClick={() => fenetre.current?.close()} aria-label="Fermer"><X size={22} aria-hidden="true" /></button>
        </div>
        <p className="sf-fenetre__desc">{restaurant.nom}{plat.description ? ` · ${plat.description}` : ""} · <span className="ti-prix">{formaterPrixGnf(plat.prix)}</span></p>
        {options.length > 0 && (
          <fieldset className="sf-options">
            <legend>Suppléments</legend>
            {options.map((o) => (
              <label key={o.id} className="sf-option">
                <input type="checkbox" checked={choisies.has(o.id)} onChange={() => setChoisies((p) => { const s = new Set(p); if (s.has(o.id)) s.delete(o.id); else s.add(o.id); return s; })} />
                <span>{o.nom}</span>
                <span className="ti-prix">{o.prix > 0 ? `+${formaterPrixGnf(o.prix)}` : "gratuit"}</span>
              </label>
            ))}
          </fieldset>
        )}
        <div className="sf-fenetre__action">
          <div className="sf-quantite" role="group" aria-label="Quantité">
            <button type="button" onClick={() => setQuantite((q) => q - 1)} disabled={quantite <= 1} aria-label="Retirer un"><Minus size={18} aria-hidden="true" /></button>
            <output aria-live="polite">{quantite}</output>
            <button type="button" onClick={() => setQuantite((q) => q + 1)} disabled={quantite >= QUANTITE_MAX_LIGNE} aria-label="Ajouter un"><Plus size={18} aria-hidden="true" /></button>
          </div>
          <button type="button" className="ti-btn ti-btn--principal sf-fenetre__ajouter" onClick={ajouter}>Ajouter, {formaterPrixGnf(total)}</button>
        </div>
      </dialog>
    </>
  );
}

/** Barre du bas de la fiche : apparaît dès que le panier contient des plats de cet établissement. */
export function BarrePanierFiche({ restaurantId }: { restaurantId: string }) {
  const panier = usePanier();
  const ouverte = useCommandeOuverte();
  if (!ouverte || panier.restaurantId !== restaurantId || panier.lignes.length === 0) return null;
  const n = nombreArticlesPanier(panier);
  return (
    <div className="sf-barre-panier">
      <Link href="/panier" className="ti-btn ti-btn--principal">
        <ShoppingBag size={20} aria-hidden="true" />Voir le panier, {n} article{n > 1 ? "s" : ""}<span className="ti-prix">{formaterPrixGnf(sousTotalPanier(panier))}</span>
      </Link>
    </div>
  );
}
