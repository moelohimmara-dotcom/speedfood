"use client";

import { useActionState } from "react";
import { Alert, Button } from "@/components/ui";
import { payerAcompteSimulationAction, type EtatReservation } from "@/lib/reservation/actions";

const etatInitial: EtatReservation = {};

/** Paiement de DÉMONSTRATION de l'acompte : n'apparaît que pour un restaurant de démonstration. Aucun argent réel ; un seul envoi à la fois. */
export function BoutonPayerAcompte({ reservationId, montant }: { reservationId: string; montant: string }) {
  const [etat, action, enCours] = useActionState(payerAcompteSimulationAction, etatInitial);

  if (etat.succes) return <Alert ton="succes">{etat.succes}</Alert>;

  return (
    <form action={action} className="reservation-confirmation">
      <input type="hidden" name="reservationId" value={reservationId} />
      <p>
        <strong>Paiement de démonstration</strong>
      </p>
      <p>{`Ceci est une simulation : aucun argent réel n'est prélevé. Elle marque l'acompte de ${montant} comme payé.`}</p>
      {etat.erreur ? <Alert ton={etat.incertain ? "info" : "danger"}>{etat.erreur}</Alert> : null}
      <div className="reservation-actions">
        <Button type="submit" disabled={enCours}>
          {enCours ? "Paiement…" : `Payer ${montant} (simulation)`}
        </Button>
      </div>
    </form>
  );
}
