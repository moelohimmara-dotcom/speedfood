import type { Metadata } from "next";
import { exigerPermissionPage } from "@/lib/system-admin/contexte";
import { roleAPermission, sousSectionsAccessibles } from "@/lib/system-admin/permissions";
import { listerAcomptesARembourser } from "@/lib/system-admin/acomptes-a-rembourser";
import { formaterMontantGnf } from "@/lib/paiement/regles";
import { Alert } from "@/components/ui";
import { EtatVide, PageHeader, Pastille } from "@/components/admin/blocs";
import { LienRetour } from "@/components/LienRetour";
import { SousNav } from "../../SousNav";
import { formaterDateCourte } from "../../formatage";
import { RemboursementAcompte } from "./RemboursementAcompte";

export const metadata: Metadata = { title: "Acomptes de réservation à rembourser (administration)" };
export const dynamic = "force-dynamic";

/**
 * Acomptes de réservation à rembourser À LA MAIN (lot 7b), permission `commande.support`. Aucun argent ne bouge depuis cet écran : Speedfood rend l'argent par mobile money,
 * puis enregistre le transfert avec sa référence. Le contact du client n'est pas dans la liste : il s'affiche à la demande, par une action journalisée (`coordonees.voir`).
 */
export default async function AcomptesARembourserPage() {
  const contexte = await exigerPermissionPage("commande.support");
  const liste = await listerAcomptesARembourser();
  const peutVoirContact = roleAPermission(contexte.role, "coordonees.voir");

  return (
    <div>
      <LienRetour href="/system/paiements">Paiements en ligne</LienRetour>
      <PageHeader titre="Acomptes de réservation à rembourser" description="Acomptes payés par des clients dont la réservation a été annulée dans les délais. Le remboursement se fait à la main, par mobile money." />
      <SousNav entrees={sousSectionsAccessibles("Commandes", contexte.role)} />

      {liste === null ? <Alert ton="info">La liste n&apos;a pas pu être lue pour le moment. Réessayez dans un instant.</Alert> : null}

      {liste !== null && liste.length === 0 ? (
        <div className="ad-panneau">
          <EtatVide icone="commandes" titre="Aucun acompte à rembourser" texte="Un acompte apparaît ici quand une réservation payée est annulée par le restaurant ou par le client dans les délais." />
        </div>
      ) : null}

      {liste !== null && liste.length > 0 ? (
        <div className="ad-table-cadre">
          <table className="ad-table">
            <caption className="sr-only">Acomptes à rembourser</caption>
            <thead>
              <tr>
                <th scope="col">Réservation</th>
                <th scope="col">Montant</th>
                <th scope="col">Payé le</th>
                <th scope="col">Remboursement</th>
              </tr>
            </thead>
            <tbody>
              {liste.map((a) => (
                <tr key={a.reservationId}>
                  <td className="ad-cellule-principale" data-label="Réservation">
                    {a.reference}
                    <span className="ad-secondaire u-d-block-fs-0-8rem">{a.restaurantNom}</span>
                    {a.motif ? <span className="ad-secondaire u-d-block-fs-0-8rem">{a.motif}</span> : null}
                  </td>
                  <td className="u-ws-nowrap" data-label="Montant">
                    {formaterMontantGnf(a.montantGnf)}
                  </td>
                  <td className="ad-secondaire u-ws-nowrap" data-label="Payé le">
                    {a.payeLe ? formaterDateCourte(a.payeLe) : "—"}
                  </td>
                  <td data-label="Remboursement">
                    {a.simulation ? (
                      <Pastille ton="neutre">Démonstration : aucun argent réel à rendre</Pastille>
                    ) : null}
                    {a.coordonneesEffacees ? <span className="ad-secondaire u-d-block-fs-0-8rem">Coordonnées effacées : le client n&apos;est plus joignable.</span> : null}
                    <RemboursementAcompte reservationId={a.reservationId} montantLibelle={formaterMontantGnf(a.montantGnf)} peutVoirContact={peutVoirContact} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
