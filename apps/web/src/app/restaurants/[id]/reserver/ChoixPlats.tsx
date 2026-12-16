"use client";

import { LIGNES_PRECOMMANDE_MAX, type PlatDemande } from "@/lib/contracts/precommande";
import { formaterPrixGnf } from "@/lib/menu/ouverture";
import type { PlatCarte } from "@/lib/reservation/precommande-carte";

const QUANTITES = Array.from({ length: 11 }, (_, i) => i);

/** Choix facultatif des plats : une ligne par plat, quantité puis suppléments. */
export function ChoixPlats({ carte, selection, onChange, ouvertAuDepart = false }: { carte: PlatCarte[]; selection: PlatDemande[]; onChange: (s: PlatDemande[]) => void; ouvertAuDepart?: boolean }) {
  function regler(plat: PlatCarte, quantite: number, optionIds: string[]) {
    const autres = selection.filter((l) => l.menuItemId !== plat.id);
    if (quantite === 0) return onChange(autres);
    const ligne = { menuItemId: plat.id, quantite, optionIds };
    onChange(selection.some((l) => l.menuItemId === plat.id) ? selection.map((l) => (l.menuItemId === plat.id ? ligne : l)) : [...autres, ligne]);
  }
  const complet = selection.length >= LIGNES_PRECOMMANDE_MAX;

  return (
    <details className="reservation-plats" open={ouvertAuDepart || undefined}>
      <summary>
        Choisir vos plats à l&apos;avance (facultatif)
        {selection.length > 0 ? ` · ${selection.length} ${selection.length === 1 ? "plat choisi" : "plats choisis"}` : ""}
      </summary>
      <p className="reservation-aide">Le restaurant confirme ensemble la table et les plats. Vous payez sur place, rien en ligne.</p>
      <ul>
        {carte.map((plat) => {
          const ligne = selection.find((l) => l.menuItemId === plat.id);
          const id = `reservation-plat-${plat.id}`;
          return (
            <li key={plat.id} className="reservation-plat">
              <label htmlFor={id}>
                <strong>{plat.nom}</strong>
                <span>{formaterPrixGnf(plat.prix)}</span>
              </label>
              <select id={id} value={ligne?.quantite ?? 0} disabled={!ligne && complet} onChange={(e) => regler(plat, Number(e.target.value), ligne?.optionIds ?? [])}>
                {QUANTITES.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              {ligne && plat.options.length > 0 ? (
                <div className="reservation-plat-options">
                  {plat.options.map((o) => (
                    <label key={o.id}>
                      <input
                        type="checkbox"
                        checked={ligne.optionIds.includes(o.id)}
                        onChange={(e) => regler(plat, ligne.quantite, e.target.checked ? [...ligne.optionIds, o.id] : ligne.optionIds.filter((x) => x !== o.id))}
                      />
                      <span>
                        {o.nom}
                        {o.prix > 0 ? ` (+ ${formaterPrixGnf(o.prix)})` : ""}
                      </span>
                    </label>
                  ))}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
