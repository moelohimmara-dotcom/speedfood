"use client";

import Link from "next/link";
import { useActionState, useCallback, useState } from "react";
import { Alert, Button } from "@/components/ui";
import { annulerReservationAction, type EtatReservation } from "@/lib/reservation/actions";
import { Alerte } from "@/takeit/composants";

const etatInitial: EtatReservation = {};

/** Annulation d'une réservation par le client, avec confirmation explicite avant tout envoi. Un seul envoi à la fois ; un résultat incertain renvoie vers la liste, sans rejeu. */
export function BoutonAnnulerReservation({ reservationId, resume, nouveauDesign = false }: { reservationId: string; resume: string; nouveauDesign?: boolean }) {
  const [confirmation, setConfirmation] = useState(false);
  const [etat, action, enCours] = useActionState(annulerReservationAction, etatInitial);
  // Focus sur la question à son apparition seulement (fonction stable : React ne la rappelle pas à chaque rendu).
  const focaliser = useCallback((el: HTMLElement | null) => el?.focus(), []);

  // Nouveau design (lot C5c) : mêmes étapes, mêmes textes, composants Speedfood ; l'ancien affichage ne change pas.
  if (nouveauDesign) {
    if (etat.succes) return <Alerte type="succes" titre="Demande annulée">{etat.succes}</Alerte>;
    if (!confirmation) {
      return <button type="button" className="ti-btn ti-btn--secondaire ti-btn--large" onClick={() => setConfirmation(true)}>Annuler la demande</button>;
    }
    return (
      <form action={action} className="sf-section" aria-labelledby="annuler-titre">
        <input type="hidden" name="reservationId" value={reservationId} />
        <p id="annuler-titre" className="ti-t3" tabIndex={-1} ref={focaliser}>Annuler cette réservation ?</p>
        <p>{resume}</p>
        <p className="ti-petit ti-doux">L&apos;établissement sera informé. Cette action est définitive.</p>
        {etat.erreur ? <Alerte type={etat.incertain ? "info" : "danger"} titre={etat.incertain ? "Annulation incertaine" : "Annulation impossible"}>{etat.erreur}</Alerte> : null}
        {etat.incertain ? (
          <Link href="/compte/reservations" className="ti-btn ti-btn--principal ti-btn--large">Voir mes réservations</Link>
        ) : (
          <div className="sf-commande__actions">
            <button type="submit" className="ti-btn ti-btn--danger" disabled={enCours}>{enCours ? "Annulation…" : "Oui, annuler la réservation"}</button>
            <button type="button" className="ti-btn ti-btn--secondaire" disabled={enCours} onClick={() => setConfirmation(false)}>Non, la garder</button>
          </div>
        )}
      </form>
    );
  }

  if (etat.succes) return <Alert ton="succes">{etat.succes}</Alert>;

  if (!confirmation) {
    return (
      <Button type="button" variante="secondary" onClick={() => setConfirmation(true)}>
        Annuler cette réservation
      </Button>
    );
  }

  return (
    <form action={action} className="reservation-confirmation">
      <input type="hidden" name="reservationId" value={reservationId} />
      <p>
        <strong>Annuler cette réservation ?</strong>
      </p>
      <p>{resume}</p>
      <p>Le restaurant sera informé. Cette action est définitive.</p>
      {etat.erreur ? <Alert ton={etat.incertain ? "info" : "danger"}>{etat.erreur}</Alert> : null}
      <div className="reservation-actions">
        {etat.incertain ? (
          <Link href="/compte/reservations" className="btn btn-primary">
            Voir mes réservations
          </Link>
        ) : (
          <>
            <Button type="submit" variante="danger" disabled={enCours}>
              {enCours ? "Annulation…" : "Oui, annuler la réservation"}
            </Button>
            <Button type="button" variante="secondary" disabled={enCours} onClick={() => setConfirmation(false)}>
              Non, la garder
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
