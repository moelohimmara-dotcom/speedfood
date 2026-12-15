import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/blocs";
import { Alert, Badge, Card } from "@/components/ui";
import { obtenirContexteRestaurant } from "@/lib/auth/contexte";
import { lireJourReservation } from "@/lib/contracts/reservation";
import { lireCarnet, lirePlanSalle } from "@/lib/reservation/api-serveur";
import { jourPrecedent, jourSuivant, tonStatutReservation } from "@/lib/reservation/console";
import { formaterHeure, formaterJour } from "@/lib/reservation/creneaux";
import { aPlacer, grouperParZone, occupationParTable, placesManquantes } from "@/lib/reservation/salle";
import { libelleStatutReservation } from "@/lib/reservation/statuts";
import { AjouterTable, AttribuerTables, LigneTable } from "./FormulairesSalle";

export const metadata: Metadata = { title: "Plan de salle" };
export const dynamic = "force-dynamic";

/** Le plan de salle d'UN jour : les tables par zone, qui les occupe, et les réservations encore sans table. */
export default async function PlanSallePage({ searchParams }: { searchParams: Promise<{ jour?: string }> }) {
  await obtenirContexteRestaurant("/restaurant/reservations/plan");
  const demande = lireJourReservation((await searchParams).jour);
  const [plan, carnet] = await Promise.all([lirePlanSalle(demande), lireCarnet(demande)]);
  const jour = plan.ok ? plan.donnees.jour : (demande ?? new Date().toISOString().slice(0, 10));
  const precedent = jourPrecedent(jour);
  const suivant = jourSuivant(jour);
  const tables = plan.ok ? plan.donnees.tables : [];
  const affectations = plan.ok ? plan.donnees.affectations : [];
  const entrees = carnet.ok ? carnet.donnees.entrees : [];
  const occupation = occupationParTable(affectations, entrees);
  const zones = grouperParZone(tables);
  const actives = tables.filter((t) => t.active);
  const aAttribuer = aPlacer(entrees, affectations);

  return (
    <div>
      <PageHeader titre="Plan de salle" description={formaterJour(jour)} />
      <nav className="console-reservation-jours" aria-label="Choisir le jour">
        <Link href={`/restaurant/reservations/carnet?jour=${jour}`} className="btn btn-secondary btn-compact">
          Carnet du jour
        </Link>
        {precedent ? (
          <Link href={`/restaurant/reservations/plan?jour=${precedent}`} className="btn btn-secondary btn-compact">
            Jour précédent
          </Link>
        ) : null}
        <Link href="/restaurant/reservations/plan" className="btn btn-secondary btn-compact">
          Aujourd&apos;hui
        </Link>
        {suivant ? (
          <Link href={`/restaurant/reservations/plan?jour=${suivant}`} className="btn btn-secondary btn-compact">
            Jour suivant
          </Link>
        ) : null}
      </nav>

      {!plan.ok ? <Alert ton="info">{plan.message}</Alert> : null}
      {!carnet.ok ? <Alert ton="info">{carnet.message}</Alert> : null}

      {plan.ok ? (
        <>
          <section aria-labelledby="console-salle-titre-placer">
            <h2 id="console-salle-titre-placer">À placer ({aAttribuer.length})</h2>
            <p className="console-reservation-secondaire">Tant qu&apos;aucune table n&apos;est déclarée, la capacité en couverts reste la règle. Les tables servent à placer les clients ; une table prise ne peut pas être donnée deux fois au même moment.</p>
            {aAttribuer.length === 0 ? <p>Toutes les réservations du jour ont une table.</p> : null}
            <ul className="console-reservation-liste">
              {aAttribuer.map((e) => (
                <li key={e.id}>
                  <Card className="console-reservation-carte">
                    <div className="console-reservation-tete">
                      <p className="console-reservation-heure">
                        {formaterHeure(e.creneau)} · {e.nbPersonnes} {e.nbPersonnes === 1 ? "personne" : "personnes"}
                      </p>
                      <Badge ton={tonStatutReservation(e.statut)}>{libelleStatutReservation(e.statut)}</Badge>
                    </div>
                    <p>
                      <strong>{e.nom}</strong>
                    </p>
                    <AttribuerTables reservationId={e.id} tables={actives} choisies={[]} />
                  </Card>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="console-salle-titre-jour">
            <h2 id="console-salle-titre-jour">Occupation du jour</h2>
            {zones.length === 0 ? <p>Aucune table déclarée pour le moment.</p> : null}
            {zones.map((z) => (
              <div key={z.zone}>
                <h3 className="console-salle-zone">{z.zone}</h3>
                <ul className="console-reservation-liste">
                  {z.tables.map((t) => {
                    const reservees = occupation.get(t.id) ?? [];
                    return (
                      <li key={t.id}>
                        <Card className="console-reservation-carte">
                          <p>
                            <strong>Table {t.numero}</strong> · {t.places} places {t.active ? null : <Badge ton="neutre">Désactivée</Badge>}
                          </p>
                          {reservees.length === 0 ? (
                            <p className="console-reservation-secondaire">Libre toute la journée.</p>
                          ) : (
                            <ul className="console-salle-occupation">
                              {reservees.map((e) => {
                                const choisies = affectations.find((a) => a.reservationId === e.id)?.tableIds ?? [];
                                const manque = placesManquantes(tables, choisies, e.nbPersonnes);
                                return (
                                  <li key={e.id}>
                                    {formaterHeure(e.creneau)} · {e.nom} · {e.nbPersonnes} {e.nbPersonnes === 1 ? "personne" : "personnes"}
                                    {manque > 0 ? ` · il manque ${manque} ${manque === 1 ? "place" : "places"}` : ""}
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </Card>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </section>

          <section aria-labelledby="console-salle-titre-placees">
            <h2 id="console-salle-titre-placees">Changer ou retirer une table</h2>
            {affectations.length === 0 ? <p>Aucune réservation placée ce jour-là.</p> : null}
            <ul className="console-reservation-liste">
              {affectations.map((a) => {
                const e = entrees.find((x) => x.id === a.reservationId);
                return e ? (
                  <li key={a.reservationId}>
                    <Card className="console-reservation-carte">
                      <p>
                        {formaterHeure(e.creneau)} · <strong>{e.nom}</strong> · {e.nbPersonnes} {e.nbPersonnes === 1 ? "personne" : "personnes"}
                      </p>
                      <AttribuerTables reservationId={e.id} tables={actives} choisies={a.tableIds} />
                    </Card>
                  </li>
                ) : null;
              })}
            </ul>
          </section>

          <section aria-labelledby="console-salle-titre-tables">
            <h2 id="console-salle-titre-tables">Mes tables</h2>
            <AjouterTable />
            {zones.map((z) => (
              <div key={z.zone}>
                <h3 className="console-salle-zone">{z.zone}</h3>
                <ul className="console-reservation-liste">
                  {z.tables.map((t) => (
                    <li key={t.id}>
                      <LigneTable table={t} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        </>
      ) : null}
    </div>
  );
}
