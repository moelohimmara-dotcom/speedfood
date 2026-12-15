import type { Metadata } from "next";
import Link from "next/link";
import { EtatVide, PageHeader } from "@/components/admin/blocs";
import { Alert, Card } from "@/components/ui";
import { obtenirContexteRestaurant } from "@/lib/auth/contexte";
import { lirePeriodeStatistiques, PERIODES_STATISTIQUES } from "@/lib/contracts/statistiques";
import { lireStatistiques } from "@/lib/reservation/api-serveur";
import { jourCourt, libellePeriode, libelleTaux, maximumSerie, sansDonnees } from "@/lib/reservation/statistiques";

export const metadata: Metadata = { title: "Statistiques" };
export const dynamic = "force-dynamic";

/**
 * Statistiques des réservations de CE restaurant, sur 7, 30 ou 90 jours. Calculées par la base à partir des réservations réelles : les démonstrations
 * sont exclues, une période sans réservation le dit, un taux sans base de calcul affiche « pas assez de données ».
 */
export default async function StatistiquesPage({ searchParams }: { searchParams: Promise<{ jours?: string }> }) {
  await obtenirContexteRestaurant("/restaurant/reservations/statistiques");
  const jours = lirePeriodeStatistiques((await searchParams).jours) ?? 30;
  const r = await lireStatistiques(jours);

  return (
    <div>
      <PageHeader titre="Statistiques" description={libellePeriode(jours)} />
      <nav className="console-reservation-jours" aria-label="Choisir la période">
        <Link href="/restaurant/reservations" className="btn btn-secondary btn-compact">
          Réservations
        </Link>
        {PERIODES_STATISTIQUES.map((p) => (
          <Link key={p} href={`/restaurant/reservations/statistiques?jours=${p}`} className={`btn btn-compact ${p === jours ? "btn-primary" : "btn-secondary"}`} aria-current={p === jours ? "true" : undefined}>
            {p} jours
          </Link>
        ))}
      </nav>

      {!r.ok ? <Alert ton="info">{r.message}</Alert> : null}

      {r.ok && r.donnees.demonstration ? (
        <EtatVide icone="carte" titre="Restaurant de démonstration" texte="Les démonstrations sont exclues des statistiques : aucun chiffre n'est calculé." />
      ) : null}

      {r.ok && !r.donnees.demonstration && sansDonnees(r.donnees) ? (
        <EtatVide icone="carte" titre="Aucune réservation sur cette période" texte={`Aucune réservation entre le ${jourCourt(r.donnees.serie[0]?.jour ?? "0000-00-00")} et aujourd'hui. Essayez une période plus longue.`} />
      ) : null}

      {r.ok && !sansDonnees(r.donnees) ? (
        <>
          <ul className="console-stats-grille">
            <li>
              <Card>
                <span className="console-stats-valeur">{r.donnees.reservations.total}</span>
                Réservations
              </Card>
            </li>
            <li>
              <Card>
                <span className="console-stats-valeur">{r.donnees.couverts.honores}</span>
                Couverts honorés (sur {r.donnees.couverts.reserves} réservés)
              </Card>
            </li>
            <li>
              <Card>
                <span className="console-stats-valeur">{libelleTaux(r.donnees.tauxConfirmation)}</span>
                Demandes en ligne confirmées
              </Card>
            </li>
            <li>
              <Card>
                <span className="console-stats-valeur">{r.donnees.reservations.nonHonorees}</span>
                Absences · taux : {libelleTaux(r.donnees.tauxAbsence)}
              </Card>
            </li>
            <li>
              <Card>
                <span className="console-stats-valeur">{r.donnees.plats.portions}</span>
                Plats précommandés
              </Card>
            </li>
          </ul>

          <h2>Par état</h2>
          <p>
            {r.donnees.reservations.enAttente} en attente · {r.donnees.reservations.confirmees} confirmées · {r.donnees.reservations.honorees} honorées · {r.donnees.reservations.nonHonorees} non honorées ·{" "}
            {r.donnees.reservations.refusees} refusées · {r.donnees.reservations.annulees} annulées
          </p>
          <p className="console-reservation-secondaire">
            Origine : {r.donnees.origines.enLigne} en ligne · {r.donnees.origines.telephone} par téléphone · {r.donnees.origines.passage} de passage
          </p>

          {r.donnees.plats.top.length > 0 ? (
            <>
              <h2>Plats les plus précommandés</h2>
              <ol>
                {r.donnees.plats.top.map((p) => (
                  <li key={p.nom}>
                    {p.nom} ({p.quantite})
                  </li>
                ))}
              </ol>
            </>
          ) : null}

          <h2>Jour par jour</h2>
          <ul className="console-stats-serie">
            {r.donnees.serie.map((j) => (
              <li key={j.jour} className="console-stats-jour">
                <span>{jourCourt(j.jour)}</span>
                <meter min={0} max={maximumSerie(r.donnees.serie)} value={j.reservations} aria-label={`${j.reservations} réservations le ${jourCourt(j.jour)}`} />
                <span>
                  {j.reservations} rés. · {j.couverts} couv.
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
