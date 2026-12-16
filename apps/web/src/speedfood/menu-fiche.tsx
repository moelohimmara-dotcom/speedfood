"use client";
import { useId, useRef, useState } from "react";
import Link from "next/link";
import Minus from "lucide-react/icons/minus";
import Plus from "lucide-react/icons/plus";
import CookingPot from "lucide-react/icons/cooking-pot";
import List from "lucide-react/icons/list";
import X from "lucide-react/icons/x";
import type { OptionPanier } from "@/components/panier/panier";
import { correspondRecherche, decisionMenu } from "@/lib/menu/affichage";
import { formaterPrixGnf } from "@/lib/menu/ouverture";
import { AjoutPlat } from "./ajout-plat";
import { adresseVignette } from "@/lib/menu/vignette-photo";
import { ajusterChoix, lienReserver, nombrePortions, CHOIX_MENU_LIGNES_MAX, CHOIX_MENU_QUANTITE_MAX, type ChoixMenu } from "@/lib/reservation/choix-menu";

export interface PlatFiche {
  id: string;
  nom: string;
  description: string | null;
  prix: number;
  prixPromo: number | null;
  photoUrl: string | null;
  epuise: boolean;
}

interface Props {
  restaurant: { id: string; nom: string };
  groupes: { id: string; nom: string; plats: PlatFiche[] }[];
  options: Record<string, OptionPanier[]>;
  commandable: boolean;
  /** Plats qu'on peut précommander avec une réservation ; vide : pas de réservation ou rien à proposer. */
  reservables: string[];
}

/**
 * Menu de la fiche : rubriques et recherche selon les seuils de `lib/menu/affichage.ts` (pastilles de rubriques dès 5 rubriques,
 * recherche dès 20 plats). Sans JavaScript, tout le menu reste affiché dans l'ordre de l'établissement.
 */
export function MenuFiche({ restaurant, groupes, options, commandable, reservables }: Props) {
  const [choix, setChoix] = useState<ChoixMenu>({});
  const portions = nombrePortions(choix);
  const complet = Object.keys(choix).length >= CHOIX_MENU_LIGNES_MAX;
  const regler = (id: string, ecart: number) => setChoix((c) => ajusterChoix(c, id, ecart));
  const [actif, setActif] = useState("tout");
  const [recherche, setRecherche] = useState("");
  const idRecherche = useId();
  // Téléphone : la rangée de rubriques peut s'ouvrir en liste complète ; un choix la referme et ramène au début du menu.
  const [toutes, setToutes] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const choisir = (id: string) => {
    setActif(id);
    if (!toutes) return;
    setToutes(false);
    requestAnimationFrame(() => menuRef.current?.scrollIntoView({ block: "start" }));
  };
  const decision = decisionMenu(groupes.map((g) => ({ id: g.id, nom: g.nom, plats: g.plats.length })));
  const avecTitres = groupes.length > 1;
  const enCours = recherche.trim().length > 0;
  const filtre = (actif !== "tout" && decision.barreRubriques) || enCours;
  const visibles = groupes
    .filter((g) => actif === "tout" || !decision.barreRubriques || g.id === actif)
    .map((g) => ({ ...g, plats: g.plats.filter((p) => correspondRecherche(p.nom, recherche)) }))
    .filter((g) => g.plats.length > 0);
  const total = visibles.reduce((n, g) => n + g.plats.length, 0);

  return (
    <div ref={menuRef} className="sf-menu" data-rubriques={decision.barreRubriques || undefined}>
      {decision.recherche && (
        <div className="ti-champ">
          <label htmlFor={idRecherche} className="ti-masque">Chercher un plat dans le menu</label>
          <input id={idRecherche} type="search" className="ti-saisie" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher un plat" autoComplete="off" />
        </div>
      )}
      {decision.barreRubriques && (
        <div className="sf-menu-barre" data-ouvert={toutes || undefined} onKeyDown={(e) => { if (e.key === "Escape") setToutes(false); }}>
          <div className="sf-rangee" role="group" aria-label="Rubriques du menu">
            <button type="button" className="sf-puce sf-puce-toutes" aria-expanded={toutes} onClick={(e) => {
              const rangee = e.currentTarget.parentElement;
              setToutes(!toutes);
              if (!toutes) requestAnimationFrame(() => rangee?.scrollIntoView({ block: "start" }));
            }}>
              {toutes ? <X size={16} aria-hidden="true" /> : <List size={16} aria-hidden="true" />}
              {toutes ? "Fermer la liste" : "Toutes les rubriques"}
            </button>
            <button type="button" className="sf-puce" data-actif={actif === "tout" || undefined} aria-pressed={actif === "tout"} onClick={() => choisir("tout")}>
              Tout le menu <span className="sf-puce__n">{decision.nombrePlats}</span>
            </button>
            {decision.rubriques.map((r) => (
              <button key={r.id} type="button" className="sf-puce" data-actif={actif === r.id || undefined} aria-pressed={actif === r.id} onClick={() => choisir(r.id)}>
                {r.nom} <span className="sf-puce__n">{r.plats}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <p role="status" className="ti-petit ti-doux">
        {filtre ? (total === 0 ? (enCours ? `Aucun plat ne correspond à « ${recherche.trim()} ».` : "Aucun plat dans cette rubrique.") : `${total} plat${total > 1 ? "s" : ""}`) : ""}
      </p>
      {visibles.map((g) => (
        <div key={g.id} className="sf-rubrique">
          {avecTitres && g.nom && <h3 className="ti-t3">{g.nom}</h3>}
          <ul className="sf-plats">
            {g.plats.map((p) => (
              <li key={p.id} id={`plat-${p.id}`} className="sf-plat" data-epuise={p.epuise || undefined}>
                <span className="sf-plat__image">
                  {/* eslint-disable-next-line @next/next/no-img-element -- vignette de 56 px, chargée à la demande */}
                  {p.photoUrl ? <img src={adresseVignette(p.photoUrl)} alt="" loading="lazy" decoding="async" /> : <CookingPot size={22} aria-hidden="true" />}
                </span>
                <span className="sf-plat__info">
                  <span className="sf-plat__nom">{p.nom}</span>
                  {p.description && <span className="sf-plat__desc">{p.description}</span>}
                  <span className="sf-plat__prix">
                    <span className="ti-prix">{formaterPrixGnf(p.prixPromo ?? p.prix)}</span>
                    {p.prixPromo !== null && <s className="ti-doux"><span className="ti-masque">au lieu de </span>{formaterPrixGnf(p.prix)}</s>}
                    {p.epuise && <span className="sf-plat__epuise">Épuisé</span>}
                  </span>
                </span>
                {commandable && !p.epuise && (
                  <AjoutPlat
                    restaurant={{ id: restaurant.id, nom: restaurant.nom }}
                    plat={{ id: p.id, nom: p.nom, prix: p.prixPromo ?? p.prix, description: p.description, photoUrl: p.photoUrl }}
                    options={options[p.id] ?? []}
                  />
                )}
                {!commandable && !p.epuise && reservables.includes(p.id) && (
                  choix[p.id] ? (
                    <div className="sf-quantite sf-resa-plat__quantite" role="group" aria-label={`Quantité de ${p.nom} dans ma réservation`}>
                      <button type="button" onClick={() => regler(p.id, -1)} aria-label={`Retirer un ${p.nom}`}><Minus size={18} aria-hidden="true" /></button>
                      <output aria-live="polite">{choix[p.id]}</output>
                      <button type="button" onClick={() => regler(p.id, 1)} disabled={choix[p.id] >= CHOIX_MENU_QUANTITE_MAX} aria-label={`Ajouter un ${p.nom}`}><Plus size={18} aria-hidden="true" /></button>
                    </div>
                  ) : (
                    <button type="button" className="ti-btn ti-btn--secondaire ti-btn--compact sf-resa-plat__ajout" onClick={() => regler(p.id, 1)} disabled={complet} aria-label={`Ajouter ${p.nom} à ma réservation`}>
                      Ajouter à ma réservation
                    </button>
                  )
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {portions > 0 && (
        <div className="sf-resa-plat__barre">
          <Link href={lienReserver(restaurant.id, choix)} className="ti-btn ti-btn--principal ti-btn--large">
            <span aria-live="polite">{portions} plat{portions > 1 ? "s" : ""} · Réserver</span>
          </Link>
        </div>
      )}
    </div>
  );
}
