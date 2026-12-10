"use client";

import { useActionState, useRef } from "react";
import { modifierReglagesReservationOffresAction, type EtatActionReservationOffres, type ReglagesReservationOffres } from "@/lib/system-admin/reservation-offres";
import { Panneau } from "@/components/admin/blocs";
import { BarreEnregistrement, useSuiviModifications } from "@/components/admin/BarreEnregistrement";

const etatInitial: EtatActionReservationOffres = {};
const PALIERS = Array.from({ length: 18 }, (_, i) => (i + 1) * 5);

function Aide({ children }: { children: React.ReactNode }) {
  return <p className="ad-aide-champ">{children}</p>;
}

/** Bornes de la remise des offres sur créneau et commission par couvert. La validation fait foi côté serveur (et la base revérifie). */
export function FormulaireReservationOffres({ valeurs }: { valeurs: ReglagesReservationOffres }) {
  const [etat, action, enCours] = useActionState(modifierReglagesReservationOffresAction, etatInitial);
  const formulaire = useRef<HTMLFormElement>(null);
  const { modifie, mesurer, annuler } = useSuiviModifications(formulaire, Boolean(etat.succes));

  return (
    <form ref={formulaire} action={action} className="ad-formulaire" onInput={mesurer} onChange={mesurer}>
      <Panneau titre="Remise des offres sur créneau">
        <div className="field">
          <label htmlFor="resa-remise-min">Remise la plus petite</label>
          <select id="resa-remise-min" name="remise_min" defaultValue={valeurs.remiseMin}>
            {PALIERS.map((p) => (
              <option key={p} value={p}>
                {p} %
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="resa-remise-max">Remise la plus grande</label>
          <select id="resa-remise-max" name="remise_max" defaultValue={valeurs.remiseMax}>
            {PALIERS.map((p) => (
              <option key={p} value={p}>
                {p} %
              </option>
            ))}
          </select>
          <Aide>Les restaurateurs choisissent leur remise dans cette fourchette, par paliers de 5 %. Les offres déjà créées ne changent pas.</Aide>
        </div>
      </Panneau>

      <Panneau titre="Commission sur les réservations">
        <div className="field">
          <label htmlFor="resa-commission">Commission par couvert (GNF)</label>
          <input id="resa-commission" name="commission_par_couvert" inputMode="numeric" defaultValue={valeurs.commissionParCouvertGnf} required />
          <Aide>
            Due pour chaque personne d&apos;une réservation marquée « honorée » par le restaurant, avec ou sans offre. Le montant est figé au moment où la réservation est
            honorée : le changer ici ne touche pas les réservations déjà honorées. 0 = aucune commission. Elle est seulement enregistrée : la facturation viendra dans un lot
            à part.
          </Aide>
        </div>
      </Panneau>

      <BarreEnregistrement modifie={modifie} enCours={enCours} etat={etat} onAnnuler={annuler} messageSucces="Réglages des réservations enregistrés" />
    </form>
  );
}
