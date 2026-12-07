"use client";
import { useId, useState } from "react";
import CookingPot from "lucide-react/icons/cooking-pot";
import type { OptionPanier } from "@/components/panier/panier";
import { correspondRecherche, decisionMenu } from "@/lib/menu/affichage";
import { formaterPrixGnf } from "@/lib/menu/ouverture";
import { AjoutPlat } from "./ajout-plat";
import { adresseVignette } from "@/lib/menu/vignette-photo";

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
}

/**
 * Menu de la fiche : rubriques et recherche selon les seuils de `lib/menu/affichage.ts` (pastilles de rubriques dès 5 rubriques,
 * recherche dès 20 plats). Sans JavaScript, tout le menu reste affiché dans l'ordre de l'établissement.
 */
export function MenuFiche({ restaurant, groupes, options, commandable }: Props) {
  const [actif, setActif] = useState("tout");
  const [recherche, setRecherche] = useState("");
  const idRecherche = useId();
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
    <div className="sf-menu" data-rubriques={decision.barreRubriques || undefined}>
      {decision.recherche && (
        <div className="ti-champ">
          <label htmlFor={idRecherche} className="ti-masque">Chercher un plat dans le menu</label>
          <input id={idRecherche} type="search" className="ti-saisie" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher un plat" autoComplete="off" />
        </div>
      )}
      {decision.barreRubriques && (
        <div className="sf-menu-barre">
          <div className="sf-rangee" role="group" aria-label="Rubriques du menu">
            <button type="button" className="sf-puce" data-actif={actif === "tout" || undefined} aria-pressed={actif === "tout"} onClick={() => setActif("tout")}>
              Tout le menu <span className="sf-puce__n">{decision.nombrePlats}</span>
            </button>
            {decision.rubriques.map((r) => (
              <button key={r.id} type="button" className="sf-puce" data-actif={actif === r.id || undefined} aria-pressed={actif === r.id} onClick={() => setActif(r.id)}>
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
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
