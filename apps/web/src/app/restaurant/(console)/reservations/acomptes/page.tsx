import type { Metadata } from "next";
import Link from "next/link";
import { EtatVide, PageHeader } from "@/components/admin/blocs";
import { Alert, Card } from "@/components/ui";
import { obtenirContexteRestaurant } from "@/lib/auth/contexte";
import { lireAcomptes } from "@/lib/reservation/api-serveur";
import { aTraiter, libelleEtatAcompte, ordreEtat } from "@/lib/reservation/acomptes";
import { formaterPrixGnf } from "@/lib/menu/ouverture";

export const metadata: Metadata = { title: "Acomptes" };
export const dynamic = "force-dynamic";

function heure(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")} ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

/**
 * Acomptes des réservations de CE restaurant : ce qui est attendu, payé, à rembourser ou conservé. Lecture seule : le versement d'un remboursement est fait à la main
 * par Speedfood, jamais depuis cette page. Aucune coordonnée de client : la référence suffit à retrouver la réservation dans le carnet.
 */
export default async function AcomptesPage() {
  await obtenirContexteRestaurant("/restaurant/reservations/acomptes");
  const r = await lireAcomptes();
  const liste = r.ok ? [...r.donnees.acomptes].sort((a, b) => ordreEtat(a.etat) - ordreEtat(b.etat) || Date.parse(b.creneau) - Date.parse(a.creneau)) : [];

  return (
    <div>
      <PageHeader titre="Acomptes" description="30 derniers jours et à venir" />
      <nav className="console-reservation-jours" aria-label="Navigation">
        <Link href="/restaurant/reservations" className="btn btn-secondary btn-compact">
          Réservations
        </Link>
      </nav>

      {!r.ok ? <Alert ton="info">{r.message}</Alert> : null}

      {r.ok && !r.donnees.actif ? <Alert ton="info">{"L'acompte n'est pas activé : aucun acompte n'est demandé aux clients pour le moment."}</Alert> : null}

      {r.ok && liste.length === 0 ? <EtatVide icone="carte" titre="Aucun acompte" texte="Aucune réservation de cette période n'a d'acompte." /> : null}

      {r.ok && liste.length > 0 ? (
        <>
          <p>{aTraiter(liste) > 0 ? `${aTraiter(liste)} à suivre (attendu ou à rembourser).` : "Rien à suivre pour le moment."}</p>
          <ul className="console-acompte-liste">
            {liste.map((a) => (
              <li key={a.reference}>
                <Card>
                  <div className="console-acompte-ligne">
                    <span>
                      {a.reference} · {heure(a.creneau)} · {a.nbPersonnes} pers.
                      <br />
                      {libelleEtatAcompte(a.etat)}
                      {a.etat === "attendu" && a.echeanceLe ? ` jusqu'au ${heure(a.echeanceLe)}` : ""}
                    </span>
                    <span className="console-acompte-montant">{formaterPrixGnf(a.montantGnf)}</span>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
