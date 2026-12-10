import { exigerPermissionPage } from "@/lib/system-admin/contexte";
import { sousSectionsAccessibles } from "@/lib/system-admin/permissions";
import { lireReglagesReservationOffres } from "@/lib/system-admin/reservation-offres";
import { PageHeader } from "@/components/admin/blocs";
import { LienRetour } from "@/components/LienRetour";
import { SousNav } from "../../SousNav";
import { FormulaireReservationOffres } from "./FormulaireReservationOffres";

export const metadata = { title: "Réservations et offres (administration)" };

/** Offres sur créneau et commission par couvert (lot 1c The Fork), réservés à `super_admin` (permission `parametres.editer`). L'interrupteur des offres est dans « Mises à jour ». */
export default async function ReglagesReservationOffresPage() {
  const contexte = await exigerPermissionPage("parametres.editer");
  const valeurs = await lireReglagesReservationOffres();

  return (
    <div>
      <LienRetour href="/system/parametres">Paramètres</LienRetour>
      <PageHeader
        titre="Réservations et offres"
        description="Fourchette des remises que les restaurateurs peuvent proposer, et commission par couvert sur les réservations honorées. Les offres s'allument avec l'interrupteur « Offres sur créneau » (Mises à jour)."
      />
      <SousNav entrees={sousSectionsAccessibles("Paramètres", contexte.role)} />
      <FormulaireReservationOffres valeurs={valeurs} />
    </div>
  );
}
