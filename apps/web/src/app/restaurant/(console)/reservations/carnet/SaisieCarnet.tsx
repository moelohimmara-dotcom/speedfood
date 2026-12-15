"use client";

import { useActionState, useState } from "react";
import { Alert, Button } from "@/components/ui";
import { saisirCarnetAction, type EtatReservation } from "@/lib/reservation/actions";
import { NB_PERSONNES_MAX, NOM_RESERVATION_MAX, NOTE_RESERVATION_MAX, heuresDeLaPlage } from "@/lib/contracts/reservation";

const etatInitial: EtatReservation = {};

/** Noter un appel ou un client qui arrive : confirmé d'office, compté dans la capacité. */
export function SaisieCarnet({ jour, heure }: { jour: string; heure: string }) {
  const [etat, action, enCours] = useActionState(saisirCarnetAction, etatInitial);
  const [origine, setOrigine] = useState("telephone");
  const heures = heuresDeLaPlage();
  if (!heures.includes(heure)) heures.push(heure);
  heures.sort();
  return (
    <form action={action} className="console-carnet-saisie">
      <input type="hidden" name="jour" value={jour} />
      <div className="field">
        <label htmlFor="console-carnet-origine">Comment est arrivée la demande</label>
        <select id="console-carnet-origine" name="origine" value={origine} onChange={(e) => setOrigine(e.target.value)}>
          <option value="telephone">Appel téléphonique</option>
          <option value="passage">Client sur place</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="console-carnet-nom">Nom{origine === "passage" ? " (facultatif)" : ""}</label>
        <input id="console-carnet-nom" name="nom" maxLength={NOM_RESERVATION_MAX} required={origine === "telephone"} autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor="console-carnet-telephone">Téléphone{origine === "passage" ? " (facultatif)" : ""}</label>
        <input id="console-carnet-telephone" name="telephone" inputMode="tel" required={origine === "telephone"} autoComplete="off" placeholder="620 00 00 00" />
      </div>
      <div className="field">
        <label htmlFor="console-carnet-personnes">Personnes</label>
        <select id="console-carnet-personnes" name="nbPersonnes" defaultValue="2">
          {Array.from({ length: NB_PERSONNES_MAX }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="console-carnet-heure">Heure</label>
        <select id="console-carnet-heure" name="heure" defaultValue={heure}>
          {heures.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="console-carnet-note">Note (facultatif)</label>
        <input id="console-carnet-note" name="note" maxLength={NOTE_RESERVATION_MAX} autoComplete="off" />
      </div>
      <div className="console-carnet-pied">
        {etat.erreur ? <Alert ton={etat.incertain ? "info" : "danger"}>{etat.erreur}</Alert> : null}
        {etat.succes ? <Alert ton="succes">{etat.succes}</Alert> : null}
        <Button type="submit" disabled={enCours}>
          {enCours ? "Enregistrement…" : "Noter dans le carnet"}
        </Button>
      </div>
    </form>
  );
}
