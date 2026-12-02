"use client";

import { useState } from "react";
import type { LigneCredit } from "@/lib/menu/credits-photos";

/**
 * Liste des crédits obligatoires avec recherche locale (SF-12) : par plat, auteur ou licence.
 * Toutes les lignes sont rendues par le serveur ; le filtre ne fait que masquer, jamais recharger.
 */
export function ListeCredits({ lignes }: { lignes: LigneCredit[] }) {
  const [requete, setRequete] = useState("");
  const q = requete.trim().toLowerCase();
  const visibles = q === "" ? lignes : lignes.filter((c) => `${c.plat} ${c.auteur} ${c.licence}`.toLowerCase().includes(q));
  return (
    <>
      <div className="recherche-offres-ligne">
        <label htmlFor="credits-q" className="sr-only">Rechercher un plat, un auteur ou une licence</label>
        <input id="credits-q" type="search" value={requete} onChange={(e) => setRequete(e.target.value)} placeholder="Un plat, un auteur, une licence…" autoComplete="off" className="input" />
      </div>
      <p role="status" className="recherche-offres-aide">{visibles.length} crédit{visibles.length > 1 ? "s" : ""}{q ? ` pour « ${requete.trim()} »` : ""}</p>
      <ul className="pub-liste-simple">
        {visibles.map((c) => (
          <li key={c.photoId}>
            <strong>{c.plat}</strong> : photo de {c.auteur},{" "}
            {c.urlLicence ? (
              <a href={c.urlLicence} className="lien-texte" rel="noopener noreferrer" target="_blank">
                {c.licence}
              </a>
            ) : (
              c.licence
            )}
            {c.page ? (
              <>
                {" "}
                (
                <a href={c.page} className="lien-texte" rel="noopener noreferrer" target="_blank">
                  page d&apos;origine
                </a>
                )
              </>
            ) : null}
          </li>
        ))}
      </ul>
      {visibles.length === 0 ? <p role="status">Aucun crédit ne correspond à « {requete.trim()} ».</p> : null}
    </>
  );
}
