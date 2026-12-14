import { totalPrecommande, type Precommande } from "@/lib/contracts/precommande";
import { formaterPrixGnf } from "@/lib/menu/ouverture";

/** Plats précommandés d'une réservation, aux prix figés à la demande. Aucun paiement en ligne : le total se règle sur place. */
export function ListePrecommande({ precommande }: { precommande: Precommande }) {
  const { total, remise, aPayer } = totalPrecommande(precommande);
  return (
    <div className="reservation-precommande">
      <p className="reservation-precommande-titre">Plats précommandés</p>
      <ul>
        {precommande.plats.map((p, i) => (
          <li key={i}>
            <span>
              {p.quantite} × {p.nom}
              {p.options.length > 0 ? ` (${p.options.join(", ")})` : ""}
            </span>
            <span>{formaterPrixGnf(p.prixUnitaireGnf * p.quantite)}</span>
          </li>
        ))}
      </ul>
      {remise > 0 ? (
        <p className="reservation-precommande-remise">
          Offre −{precommande.remisePct} % sur {formaterPrixGnf(total)} : −{formaterPrixGnf(remise)}
        </p>
      ) : null}
      <p className="reservation-precommande-total">À régler sur place : {formaterPrixGnf(aPayer)}</p>
    </div>
  );
}
