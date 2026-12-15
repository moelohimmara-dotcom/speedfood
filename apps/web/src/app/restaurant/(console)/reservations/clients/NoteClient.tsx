"use client";

import { useActionState } from "react";
import { Alert, Button } from "@/components/ui";
import { noterClientAction, type EtatReservation } from "@/lib/reservation/actions";
import { NOTE_CLIENT_MAX } from "@/lib/contracts/fichier-clients";

const etatInitial: EtatReservation = {};

/** Note du restaurateur sur un client (visible de ce restaurant seulement). Texte vide = supprimer la note. */
export function NoteClient({ telephone, note }: { telephone: string; note: string | null }) {
  const [etat, action, enCours] = useActionState(noterClientAction, etatInitial);
  const identifiant = `console-clients-note-${telephone.replace(/\D/g, "")}`;
  return (
    <form action={action} className="console-clients-note">
      <input type="hidden" name="telephone" value={telephone} />
      <div className="field">
        <label htmlFor={identifiant}>Note (visible de votre restaurant seulement)</label>
        <textarea id={identifiant} name="note" maxLength={NOTE_CLIENT_MAX} defaultValue={note ?? ""} />
      </div>
      {etat.erreur ? <Alert ton={etat.incertain ? "info" : "danger"}>{etat.erreur}</Alert> : null}
      {etat.succes ? <Alert ton="succes">{etat.succes}</Alert> : null}
      <Button type="submit" variante="secondary" disabled={enCours}>
        {enCours ? "Enregistrement…" : "Enregistrer la note"}
      </Button>
    </form>
  );
}
