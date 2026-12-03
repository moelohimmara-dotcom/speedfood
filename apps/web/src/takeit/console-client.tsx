"use client";
import type { ReactNode } from "react";
import { useEffect, useId, useRef, useState } from "react";
import { Bouton, Icone, Logo, type NomIcone } from "./composants";

export type LienConsole = { libelle: string; icone: NomIcone; href: string; actif?: boolean; compteur?: number };

/**
 * Cadre des consoles. Téléphone : barre de 56 px et menu repliable sous la barre.
 * Dès 900 px de large (requête de conteneur) : colonne de navigation de 256 px à gauche, toujours visible.
 */
export function CadreConsole({ espace, liens, children }: { espace: string; liens: LienConsole[]; children: ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  const id = useId();
  const bouton = useRef<HTMLButtonElement>(null);
  return (
    <div className="ti-console">
      <div className="ti-console__cadre">
        <div className="ti-console__barre">
          <Logo hauteur={24} />
          <span className="ti-console__espace">{espace}</span>
          <button ref={bouton} type="button" className="ti-console__menu" aria-expanded={ouvert} aria-controls={id} onClick={() => setOuvert(!ouvert)}>
            <Icone nom={ouvert ? "fermer" : "menu"} taille={24} /><span className="ti-masque">Menu</span>
          </button>
        </div>
        <nav id={id} className="ti-console__nav" data-ouvert={ouvert || undefined} aria-label={espace}
          onKeyDown={(e) => { if (e.key === "Escape" && ouvert) { setOuvert(false); bouton.current?.focus(); } }}>
          <ul>
            {liens.map((l) => (
              <li key={l.href}>
                <a href={l.href} aria-current={l.actif ? "page" : undefined} onClick={() => setOuvert(false)}>
                  <Icone nom={l.icone} />{l.libelle}
                  {!!l.compteur && <span className="ti-compteur">{l.compteur}<span className="ti-masque"> à traiter</span></span>}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ti-console__contenu">{children}</div>
      </div>
    </div>
  );
}

/**
 * Confirmation d'une action sensible : fenêtre modale native (piège du focus, touche Échap).
 * Un clic sur le voile ferme ; la marge intérieure est portée par un bloc interne pour ne pas confondre les deux.
 */
export function Dialogue({ ouvert, titre, children, confirmer, variante = "principal", onConfirmer, onFermer }:
  { ouvert: boolean; titre: string; children: ReactNode; confirmer: string; variante?: "principal" | "danger"; onConfirmer: () => void; onFermer: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (ouvert && d && !d.open) d.showModal();
    if (!ouvert && d?.open) d.close();
  }, [ouvert]);
  return (
    <dialog ref={ref} className="ti-dialogue" aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`} onClose={onFermer}
      onClick={(e) => e.target === ref.current && onFermer()}>
      <div className="ti-dialogue__corps">
        <h2 id={`${id}-t`} className="ti-t2">{titre}</h2>
        <div id={`${id}-d`} className="ti-corps">{children}</div>
        <div className="ti-dialogue__actions">
          <Bouton variante="contour" onClick={onFermer}>Annuler</Bouton>
          <Bouton variante={variante} onClick={onConfirmer}>{confirmer}</Bouton>
        </div>
      </div>
    </dialog>
  );
}
