"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { enregistrerRemboursementAcompteAction, revelerContactAcompteAction } from "@/lib/system-admin/acomptes-remboursements";
import { Button } from "@/components/ui";
import { useNotification } from "@/components/console/ConsoleProviders";

interface Props {
  reservationId: string;
  montantLibelle: string;
  peutVoirContact: boolean;
}

/**
 * Remboursement À LA MAIN d'un acompte : on affiche le contact du client (action journalisée), on rend l'argent par mobile money hors de l'application,
 * puis on enregistre le transfert avec sa référence. Le contact n'est gardé nulle part : il disparaît au rafraîchissement.
 */
export function RemboursementAcompte({ reservationId, montantLibelle, peutVoirContact }: Props) {
  const router = useRouter();
  const notifier = useNotification();
  const [contact, setContact] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [enCours, demarrer] = useTransition();

  function reveler() {
    demarrer(async () => {
      const r = await revelerContactAcompteAction(reservationId);
      if (r.erreur) notifier("erreur", r.erreur);
      else setContact(r.affichage ?? null);
    });
  }

  function enregistrer() {
    demarrer(async () => {
      const r = await enregistrerRemboursementAcompteAction(reservationId, reference);
      if (r.erreur) notifier("erreur", r.erreur);
      else {
        notifier("succes", r.succes ?? "Remboursement enregistré.");
        setContact(null);
        setReference("");
      }
      router.refresh();
    });
  }

  return (
    <div className="paiement-admin-actions">
      <p className="ad-secondaire u-d-block-fs-0-8rem">À rendre au client : {montantLibelle}</p>
      {contact ? <p className="paiement-numero">{contact}</p> : null}
      {peutVoirContact ? (
        <Button type="button" variante="secondary" disabled={enCours} onClick={reveler}>
          Afficher le contact
        </Button>
      ) : (
        <p className="ad-secondaire u-d-block-fs-0-8rem">Le contact du client n&apos;est pas visible avec votre rôle.</p>
      )}
      <label className="sr-only" htmlFor={`ref-acompte-${reservationId}`}>
        Référence du transfert
      </label>
      <input id={`ref-acompte-${reservationId}`} type="text" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Référence du transfert (mobile money)" maxLength={80} autoComplete="off" />
      <Button type="button" disabled={enCours || reference.trim().length < 3} onClick={enregistrer}>
        Marquer remboursé
      </Button>
    </div>
  );
}
