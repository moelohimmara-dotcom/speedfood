"use client";

import { useId, useRef, useState } from "react";
import { ListeChoix, type OptionChoix } from "@/components/ui/ListeChoix";

/**
 * SF-06 (registre du 30/11/2026) : le quartier de livraison se choisissait dans une liste déroulante native d'environ 150 noms.
 * Il passe par la liste à saisie du design système (recherche insensible aux accents au-delà de douze options). Le choix relance
 * la recherche aussitôt : le quartier n'est qu'un repère, il ne masque aucune offre.
 */
export function ChoixQuartierRecherche({ options, initial }: { options: OptionChoix[]; initial: string }) {
  const [valeur, setValeur] = useState(initial);
  const ancre = useRef<HTMLSpanElement>(null);
  const idEtiquette = useId();
  return (
    <span ref={ancre} className="recherche-offres-repere">
      <span id={idEtiquette}>Livrer à</span>
      <ListeChoix
        nom="quartier"
        options={[{ valeur: "", libelle: "Aucun quartier" }, ...options]}
        valeur={valeur}
        onChange={(v) => {
          setValeur(v);
          // Le champ caché est mis à jour au rendu suivant : on envoie le formulaire juste après.
          requestAnimationFrame(() => ancre.current?.closest("form")?.requestSubmit());
        }}
        placeholder="Aucun quartier"
        libelleAccessible="Quartier de livraison (repère, ne masque aucune offre)"
        idEtiquette={idEtiquette}
      />
    </span>
  );
}
