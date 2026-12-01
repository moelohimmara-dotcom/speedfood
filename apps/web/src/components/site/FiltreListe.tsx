"use client";

import { useEffect, useId, useState } from "react";

function normaliser(texte: string): string {
  return texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

/**
 * SF-12 (registre du 30/11/2026) : champ de recherche qui filtre les éléments de liste (`li`) d'un conteneur, insensible aux accents.
 * Le contenu reste rendu par le serveur (lisible sans JavaScript) ; le filtre ne fait que masquer ce qui ne correspond pas.
 */
export function FiltreListe({ conteneurId, libelle, exemple }: { conteneurId: string; libelle: string; exemple: string }) {
  const [terme, setTerme] = useState("");
  const [trouves, setTrouves] = useState<number | null>(null);
  const id = useId();
  useEffect(() => {
    const conteneur = document.getElementById(conteneurId);
    if (!conteneur) return;
    const cherche = normaliser(terme);
    let n = 0;
    for (const li of conteneur.querySelectorAll("li")) {
      const visible = cherche === "" || normaliser(li.textContent ?? "").includes(cherche);
      li.hidden = !visible;
      if (visible) n++;
    }
    // Compte affiché après le filtrage du DOM, qui n'existe qu'une fois la page montée.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTrouves(cherche === "" ? null : n);
  }, [terme, conteneurId]);
  return (
    <div className="filtre-liste" role="search">
      <label htmlFor={id}>{libelle}</label>
      <input id={id} type="search" className="input" value={terme} onChange={(e) => setTerme(e.target.value)} placeholder={exemple} autoComplete="off" />
      <p className="filtre-liste-resultat" aria-live="polite">
        {trouves === null ? "" : trouves === 0 ? "Aucun crédit ne correspond." : `${trouves} crédit${trouves > 1 ? "s" : ""} trouvé${trouves > 1 ? "s" : ""}.`}
      </p>
    </div>
  );
}
