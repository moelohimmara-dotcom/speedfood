"use client";

import { useActionState } from "react";
import { Alert, Badge, Button, Card } from "@/components/ui";
import { affecterTablesAction, creerTableAction, modifierTableAction, type EtatReservation } from "@/lib/reservation/actions";
import { PLACES_TABLE_MAX, PLACES_TABLE_MIN, ZONE_PAR_DEFAUT, ZONE_TABLE_MAX, type TableSalle } from "@/lib/contracts/salle";

const etatInitial: EtatReservation = {};

function Retour({ etat }: { etat: EtatReservation }) {
  if (etat.erreur) return <Alert ton={etat.incertain ? "info" : "danger"}>{etat.erreur}</Alert>;
  if (etat.succes) return <Alert ton="succes">{etat.succes}</Alert>;
  return null;
}

/** Ajouter une table : numéro (le même que sur le QR), places, zone. */
export function AjouterTable() {
  const [etat, action, enCours] = useActionState(creerTableAction, etatInitial);
  return (
    <form action={action} className="console-salle-table">
      <div className="console-salle-ligne">
        <div className="field">
          <label htmlFor="console-salle-numero">Numéro</label>
          <input id="console-salle-numero" name="numero" maxLength={10} required autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="console-salle-places">Places</label>
          <input id="console-salle-places" name="places" type="number" inputMode="numeric" min={PLACES_TABLE_MIN} max={PLACES_TABLE_MAX} defaultValue={4} required />
        </div>
        <div className="field">
          <label htmlFor="console-salle-zone">Zone</label>
          <input id="console-salle-zone" name="zone" maxLength={ZONE_TABLE_MAX} placeholder={ZONE_PAR_DEFAUT} autoComplete="off" />
        </div>
        <Button type="submit" disabled={enCours}>
          {enCours ? "Ajout…" : "Ajouter la table"}
        </Button>
      </div>
      <Retour etat={etat} />
    </form>
  );
}

/** Une table : places et zone modifiables, activation. Une table ne se supprime pas. */
export function LigneTable({ table }: { table: TableSalle }) {
  const [etat, action, enCours] = useActionState(modifierTableAction, etatInitial);
  const [etatActivation, actionActivation, activationEnCours] = useActionState(modifierTableAction, etatInitial);
  return (
    <Card className="console-salle-table">
      <p>
        <strong>Table {table.numero}</strong> <Badge ton={table.active ? "succes" : "neutre"}>{table.active ? "Active" : "Désactivée"}</Badge>
      </p>
      <form action={action} className="console-salle-ligne">
        <input type="hidden" name="tableId" value={table.id} />
        <div className="field">
          <label htmlFor={`console-salle-places-${table.id}`}>Places</label>
          <input id={`console-salle-places-${table.id}`} name="places" type="number" inputMode="numeric" min={PLACES_TABLE_MIN} max={PLACES_TABLE_MAX} defaultValue={table.places} required />
        </div>
        <div className="field">
          <label htmlFor={`console-salle-zone-${table.id}`}>Zone</label>
          <input id={`console-salle-zone-${table.id}`} name="zone" maxLength={ZONE_TABLE_MAX} defaultValue={table.zone} required autoComplete="off" />
        </div>
        <Button type="submit" variante="secondary" disabled={enCours}>
          {enCours ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </form>
      <Retour etat={etat} />
      <form action={actionActivation}>
        <input type="hidden" name="tableId" value={table.id} />
        <input type="hidden" name="active" value={table.active ? "non" : "oui"} />
        <Button type="submit" variante="secondary" disabled={activationEnCours}>
          {table.active ? "Désactiver la table" : "Réactiver la table"}
        </Button>
      </form>
      <Retour etat={etatActivation} />
    </Card>
  );
}

/** Attribuer une ou plusieurs tables à une réservation (remplace les tables actuelles ; aucune case cochée = retirer la table). */
export function AttribuerTables({ reservationId, tables, choisies }: { reservationId: string; tables: TableSalle[]; choisies: string[] }) {
  const [etat, action, enCours] = useActionState(affecterTablesAction, etatInitial);
  if (tables.length === 0) return <p className="console-reservation-secondaire">Ajoutez d&apos;abord des tables pour pouvoir en attribuer.</p>;
  return (
    <form action={action} className="console-salle-table">
      <input type="hidden" name="reservationId" value={reservationId} />
      <fieldset className="console-salle-choix">
        <legend className="console-reservation-secondaire">Tables</legend>
        {tables.map((t) => (
          <label key={t.id}>
            <input type="checkbox" name="tableIds" value={t.id} defaultChecked={choisies.includes(t.id)} />
            Table {t.numero} ({t.places} pl.)
          </label>
        ))}
      </fieldset>
      <Retour etat={etat} />
      <div>
        <Button type="submit" variante="secondary" disabled={enCours}>
          {enCours ? "Enregistrement…" : "Valider les tables"}
        </Button>
      </div>
    </form>
  );
}
