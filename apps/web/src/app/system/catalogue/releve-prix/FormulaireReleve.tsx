"use client";

import { useActionState } from "react";
import { enregistrerRelevePrixAction, type EtatReleve } from "@/lib/system-admin/releve-prix-actions";
import { Alert, Button } from "@/components/ui";
import type { PlatReleve } from "@/lib/system-admin/releve-prix-service";

const ETAT_INITIAL: EtatReleve = {};
const gnf = (n: number) => `${n.toLocaleString("fr-FR")} GNF`;

export function FormulaireReleve({ restaurantId, plats }: { restaurantId: string; plats: PlatReleve[] }) {
  const [etat, action, enCours] = useActionState(enregistrerRelevePrixAction, ETAT_INITIAL);
  return (
    <form action={action}>
      <input type="hidden" name="restaurant_id" value={restaurantId} />
      {etat.succes ? <Alert ton="succes">{etat.succes}</Alert> : null}
      {etat.erreur ? <Alert ton="danger">{etat.erreur}</Alert> : null}
      <div className="ad-table-cadre">
        <table className="ad-table">
          <caption className="sr-only">Prix actuel et prix relevé de chaque plat</caption>
          <thead>
            <tr>
              <th scope="col">Plat</th>
              <th scope="col">Prix actuel</th>
              <th scope="col">Dernière confirmation</th>
              <th scope="col">Prix relevé (GNF)</th>
            </tr>
          </thead>
          <tbody>
            {plats.map((p) => (
              <tr key={p.id}>
                <td className="ad-cellule-principale" data-label="Plat">{p.nom}{p.prixPromo !== null ? <span className="ad-liste-meta">Promo en cours : {gnf(p.prixPromo)}</span> : null}</td>
                <td className="ad-secondaire" data-label="Prix actuel">{gnf(p.prix)}</td>
                <td className="ad-secondaire" data-label="Dernière confirmation">
                  {p.confirmeLe ? new Date(p.confirmeLe).toLocaleDateString("fr-FR", { timeZone: "Africa/Conakry" }) : "jamais"}{p.aConfirmer ? " · à confirmer" : ""}
                </td>
                <td data-label="Prix relevé">
                  <input className="ad-releve-prix" type="text" inputMode="numeric" autoComplete="off" name={`prix_${p.id}`} aria-label={`Prix relevé pour ${p.nom}`} placeholder="inchangé" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p><Button type="submit" disabled={enCours}>{enCours ? "Enregistrement…" : "Enregistrer les prix relevés"}</Button></p>
    </form>
  );
}
