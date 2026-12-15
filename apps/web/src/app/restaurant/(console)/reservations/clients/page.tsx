import type { Metadata } from "next";
import Link from "next/link";
import { EtatVide, PageHeader } from "@/components/admin/blocs";
import { Alert, Card } from "@/components/ui";
import { obtenirContexteRestaurant } from "@/lib/auth/contexte";
import { lireFichierClients } from "@/lib/reservation/api-serveur";
import { formaterJour } from "@/lib/reservation/creneaux";
import { filtrerClients, libelleCompte, ouvrirTelephone } from "@/lib/reservation/fichier-clients";
import { NoteClient } from "./NoteClient";

export const metadata: Metadata = { title: "Fichier clients" };
export const dynamic = "force-dynamic";

/**
 * Fichier clients : calculé à partir des réservations de CE restaurant (rapprochement par numéro). Aucun client d'un autre restaurant n'y figure.
 * Les noms, numéros et notes sont effacés avec les coordonnées des réservations (durée de conservation de la page Confidentialité).
 */
export default async function FichierClientsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await obtenirContexteRestaurant("/restaurant/reservations/clients");
  const recherche = ((await searchParams).q ?? "").slice(0, 60);
  const fichier = await lireFichierClients();
  const clients = fichier.ok ? filtrerClients(fichier.donnees.clients, recherche) : [];

  return (
    <div>
      <PageHeader titre="Fichier clients" description="Vos clients, d'après vos propres réservations." />
      <nav className="console-reservation-jours" aria-label="Navigation">
        <Link href="/restaurant/reservations" className="btn btn-secondary btn-compact">
          Réservations
        </Link>
        <Link href="/restaurant/reservations/carnet" className="btn btn-secondary btn-compact">
          Carnet du jour
        </Link>
      </nav>

      {!fichier.ok ? <Alert ton="info">{fichier.message}</Alert> : null}

      {fichier.ok ? (
        <>
          <form method="get" className="console-clients-recherche" role="search">
            <div className="field">
              <label htmlFor="console-clients-q">Rechercher un nom ou un numéro</label>
              <input id="console-clients-q" name="q" type="search" defaultValue={recherche} maxLength={60} autoComplete="off" />
            </div>
            <button type="submit" className="btn btn-secondary">
              Rechercher
            </button>
          </form>

          {fichier.donnees.clients.length === 0 ? (
            <EtatVide icone="carte" titre="Aucun client pour le moment" texte="Le fichier se remplit avec vos réservations honorées, non honorées, confirmées ou en attente." />
          ) : clients.length === 0 ? (
            <p>Aucun client ne correspond à cette recherche.</p>
          ) : (
            <ul className="console-reservation-liste">
              {clients.map((c) => {
                const appel = ouvrirTelephone(c.telephone);
                return (
                  <li key={c.telephone}>
                    <Card className="console-reservation-carte">
                      <p>
                        <strong>{c.nom}</strong> ·{" "}
                        {appel ? (
                          <a href={appel} className="lien-texte">
                            {c.telephone}
                          </a>
                        ) : (
                          c.telephone
                        )}
                      </p>
                      <ul className="console-clients-stats">
                        <li>{libelleCompte(c.visites, "visite")}</li>
                        <li>{libelleCompte(c.absences, "absence")}</li>
                        {c.aVenir > 0 ? <li>{c.aVenir} à venir</li> : null}
                        <li>{c.derniereVenue ? `Dernière venue : ${formaterJour(c.derniereVenue.slice(0, 10))}` : "Pas encore venu"}</li>
                      </ul>
                      {c.plats.length > 0 ? <p className="console-reservation-secondaire">Plats habituels : {c.plats.map((p) => `${p.nom} (${p.quantite})`).join(", ")}</p> : null}
                      <NoteClient telephone={c.telephone} note={c.note} />
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : null}
    </div>
  );
}
