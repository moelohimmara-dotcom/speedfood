"use client";

import { useActionState } from "react";
import { useCommandeOuverte } from "@/components/commande/ouverture";
import { enregistrerPreferencesAction, type EtatEspaceClient } from "@/lib/client/actions-espace";
import { LIBELLES_MODE_PREFERE, MODES_PREFERES, type ModePrefere } from "@/lib/client/espace";
import { Alert, Button } from "@/components/ui";

const etatInitial: EtatEspaceClient = {};

export function FormulairePreferences({ modePrefere, notifications, suggestions }: { modePrefere: ModePrefere | null; notifications: boolean; suggestions: boolean }) {
  const [etat, action, enCours] = useActionState(enregistrerPreferencesAction, etatInitial);
  const commandeOuverte = useCommandeOuverte();
  return (
    <form action={action} className="espace-formulaire">
      {/* Commande coupée : les choix enregistrés sont renvoyés tels quels, jamais effacés. */}
      {!commandeOuverte ? <input type="hidden" name="mode_prefere" value={modePrefere ?? ""} /> : null}
      {!commandeOuverte && notifications ? <input type="hidden" name="notifications" value="on" /> : null}
      {commandeOuverte ? <>
      <fieldset className="choix-groupe">
        <legend>Comment commandez-vous le plus souvent ?</legend>
        <label className="compte-choix">
          <input type="radio" name="mode_prefere" value="" defaultChecked={modePrefere === null} /> Pas de préférence
        </label>
        {MODES_PREFERES.map((m) => (
          <label key={m} className="compte-choix">
            <input type="radio" name="mode_prefere" value={m} defaultChecked={modePrefere === m} /> {LIBELLES_MODE_PREFERE[m]}
          </label>
        ))}
        <p className="aide-champ">Ce mode est proposé en premier quand vous commandez. Vous pouvez toujours en changer sur la page de commande.</p>
      </fieldset>

      <div className="field">
        <label className="compte-choix">
          <input type="checkbox" name="notifications" defaultChecked={notifications} /> Me prévenir quand ma commande avance
        </label>
        <p className="aide-champ">Acceptée, prête, livrée… sur cet appareil, une fois que vous l&apos;avez autorisé depuis le suivi de commande.</p>
      </div>
      </> : null}

      <div className="field">
        <label className="compte-choix">
          <input type="checkbox" name="suggestions" defaultChecked={suggestions} /> {commandeOuverte ? "Propositions selon mes commandes" : "Propositions personnalisées"}
        </label>
        <p className="aide-champ">« Pour vous » à l&apos;accueil et l&apos;ordre des résultats de recherche tiennent compte de {commandeOuverte ? "vos commandes passées" : "vos goûts"}. Décochez pour des suggestions identiques pour tous.</p>
      </div>

      {etat.erreur ? <Alert ton="danger">{etat.erreur}</Alert> : null}
      {etat.succes ? <Alert ton="succes">{etat.succes}</Alert> : null}
      <Button type="submit" disabled={enCours}>
        {enCours ? "Enregistrement…" : "Enregistrer"}
      </Button>
    </form>
  );
}
