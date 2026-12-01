"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Chevron } from "../Chevron";
import { CLE_RETOUR_RESULTATS, retourDisponible } from "./retour-resultats";

/**
 * Sur la fiche d'un restaurant : « Retour aux résultats » quand on vient d'une offre de la recherche (SF-04). Le retour en arrière du navigateur
 * restitue la requête, le tri, les filtres et le défilement. Sinon (lien direct, autre parcours), le lien habituel passé en `children` s'affiche.
 */
export function RetourResultats({ restaurantId, children }: { restaurantId: string; children: ReactNode }) {
  const [depuisRecherche, setDepuisRecherche] = useState(false);
  useEffect(() => {
    let disponible = false;
    try {
      disponible = retourDisponible(sessionStorage.getItem(CLE_RETOUR_RESULTATS), restaurantId, Date.now()) && window.history.length > 1;
    } catch {
      disponible = false;
    }
    // Lecture du stockage du navigateur, impossible au rendu serveur : l'état suit le premier rendu.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDepuisRecherche(disponible);
  }, [restaurantId]);
  if (!depuisRecherche) return <>{children}</>;
  return (
    <button type="button" className="lien-retour lien-retour-bouton" onClick={() => window.history.back()}>
      <Chevron sens="gauche" />
      Retour aux résultats
    </button>
  );
}
