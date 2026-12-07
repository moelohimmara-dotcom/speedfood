"use client";

import { useActionState } from "react";
import { Alert, Button } from "@/components/ui";
import { ecrireDureeReservationAction, ecrireReglageReservationAction, type EtatReservation } from "@/lib/reservation/actions";
import { CAPACITE_COUVERTS_MAX, CAPACITE_COUVERTS_MIN, DUREE_REPAS_MAX, DUREE_REPAS_MIN } from "@/lib/contracts/reservation";
import { libelleDuree } from "@/lib/reservation/console";

const etatInitial: EtatReservation = {};

/** Réglages des réservations : accepter ou non, et le nombre de couverts (personnes) acceptés par créneau. Champ vide = sans plafond. */
export function ReglageReservation({ accepte, capacite }: { accepte: boolean; capacite: number | null }) {
  const [etat, action, enCours] = useActionState(ecrireReglageReservationAction, etatInitial);
  return (
    <form action={action} className="console-reservation-reglage">
      <div className="console-reservation-reglage-ligne">
        <input id="console-reservation-accepte" type="checkbox" name="accepte" value="oui" defaultChecked={accepte} />
        <label htmlFor="console-reservation-accepte">Accepter les réservations</label>
      </div>
      <div className="field">
        <label htmlFor="console-reservation-capacite">Capacité par créneau (nombre de personnes)</label>
        <input id="console-reservation-capacite" name="capacite" inputMode="numeric" defaultValue={capacite === null ? "" : String(capacite)} placeholder="Sans plafond" />
        <span className="console-reservation-secondaire">
          Laissez vide pour ne pas limiter. Sinon, de {CAPACITE_COUVERTS_MIN} à {CAPACITE_COUVERTS_MAX}.
        </span>
      </div>
      {etat.erreur ? <Alert ton={etat.incertain ? "info" : "danger"}>{etat.erreur}</Alert> : null}
      {etat.succes ? <Alert ton="succes">{etat.succes}</Alert> : null}
      <div>
        <Button type="submit" disabled={enCours}>
          {enCours ? "Enregistrement…" : "Enregistrer les réglages"}
        </Button>
      </div>
    </form>
  );
}

/** Durée du repas : le temps pendant lequel une table réservée reste occupée. Elle sert au calcul des places libres. */
export function ReglageDuree({ minutes }: { minutes: number }) {
  const [etat, action, enCours] = useActionState(ecrireDureeReservationAction, etatInitial);
  const choix: number[] = [];
  for (let m = DUREE_REPAS_MIN; m <= DUREE_REPAS_MAX; m += 15) choix.push(m);
  if (!choix.includes(minutes)) choix.push(minutes);
  choix.sort((a, b) => a - b);
  return (
    <form action={action} className="console-reservation-reglage">
      <div className="field">
        <label htmlFor="console-reservation-duree">Durée d&apos;un repas</label>
        <select id="console-reservation-duree" name="duree" defaultValue={String(minutes)}>
          {choix.map((m) => (
            <option key={m} value={m}>
              {libelleDuree(m)}
            </option>
          ))}
        </select>
        <span className="console-reservation-secondaire">Une table réservée reste occupée pendant ce temps : les places libres affichées aux clients en tiennent compte.</span>
      </div>
      {etat.erreur ? <Alert ton={etat.incertain ? "info" : "danger"}>{etat.erreur}</Alert> : null}
      {etat.succes ? <Alert ton="succes">{etat.succes}</Alert> : null}
      <div>
        <Button type="submit" disabled={enCours}>
          {enCours ? "Enregistrement…" : "Enregistrer la durée"}
        </Button>
      </div>
    </form>
  );
}
