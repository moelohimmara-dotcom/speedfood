import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/blocs";
import { ListePrecommande } from "@/components/reservation/ListePrecommande";
import { Alert, Badge, Card } from "@/components/ui";
import { obtenirContexteRestaurant } from "@/lib/auth/contexte";
import type { EntreeCarnet, OrigineReservation } from "@/lib/contracts/carnet";
import type { Precommande } from "@/lib/contracts/precommande";
import { lireJourReservation } from "@/lib/contracts/reservation";
import { lireCarnet } from "@/lib/reservation/api-serveur";
import { quartDHeure, resumerCarnet, type PlatAPreparer } from "@/lib/reservation/carnet";
import { jourPrecedent, jourSuivant, tonStatutReservation } from "@/lib/reservation/console";
import { TELEPHONE_EFFACE } from "@/lib/reservation/coordonnees";
import { formaterCreneau, formaterHeure, formaterJour } from "@/lib/reservation/creneaux";
import { precommandesDe } from "@/lib/reservation/precommande-site";
import { libelleStatutReservation } from "@/lib/reservation/statuts";
import { ActionsReservation } from "../ActionsReservation";
import { SaisieCarnet } from "./SaisieCarnet";

export const metadata: Metadata = { title: "Carnet du jour" };
export const dynamic = "force-dynamic";

const LIBELLES_ORIGINE: Record<OrigineReservation, string> = { en_ligne: "En ligne", telephone: "Appel", passage: "Sur place" };
const couverts = (n: number) => `${n} ${n === 1 ? "couvert" : "couverts"}`;

/** Le carnet d'UN jour : saisie, plats à préparer, puis les réservations heure par heure. */
export default async function CarnetPage({ searchParams }: { searchParams: Promise<{ jour?: string }> }) {
  await obtenirContexteRestaurant("/restaurant/reservations/carnet");
  const demande = lireJourReservation((await searchParams).jour);
  const carnet = await lireCarnet(demande);
  const maintenant = new Date();
  const aujourdhui = maintenant.toISOString().slice(0, 10);
  const jour = carnet.ok ? carnet.donnees.jour : (demande ?? aujourdhui);
  const entrees = carnet.ok ? carnet.donnees.entrees : [];
  const precommandes = await precommandesDe(entrees.map((e) => e.id), "restaurant");
  const resume = resumerCarnet(entrees, precommandes ?? new Map());
  const precedent = jourPrecedent(jour);
  const suivant = jourSuivant(jour);

  return (
    <div>
      <PageHeader titre="Carnet du jour" description={formaterJour(jour)} />
      <nav className="console-reservation-jours" aria-label="Choisir le jour">
        <Link href={`/restaurant/reservations?jour=${jour}`} className="btn btn-secondary btn-compact">
          Retour aux réservations
        </Link>
        <Link href={`/restaurant/reservations/plan?jour=${jour}`} className="btn btn-secondary btn-compact">
          Plan de salle
        </Link>
        {precedent ? (
          <Link href={`/restaurant/reservations/carnet?jour=${precedent}`} className="btn btn-secondary btn-compact">
            Jour précédent
          </Link>
        ) : null}
        <Link href="/restaurant/reservations/carnet" className="btn btn-secondary btn-compact">
          Aujourd&apos;hui
        </Link>
        {suivant ? (
          <Link href={`/restaurant/reservations/carnet?jour=${suivant}`} className="btn btn-secondary btn-compact">
            Jour suivant
          </Link>
        ) : null}
      </nav>

      {!carnet.ok ? <Alert ton="info">{carnet.message}</Alert> : null}

      <section aria-labelledby="console-carnet-titre-saisie">
        <h2 id="console-carnet-titre-saisie">Noter une réservation</h2>
        <SaisieCarnet key={jour} jour={jour} heure={jour === aujourdhui ? quartDHeure(maintenant) : "19:00"} />
      </section>

      {carnet.ok ? (
        <section aria-labelledby="console-carnet-titre-liste">
          <h2 id="console-carnet-titre-liste">{couverts(resume.couverts)} attendus</h2>
          {precommandes === null ? <Alert ton="info">Les plats précommandés ne peuvent pas être affichés pour le moment. Rechargez avant de lancer la cuisine.</Alert> : null}
          {resume.plats.length > 0 ? (
            <>
              <p className="console-reservation-secondaire">Plats à préparer sur la journée</p>
              <Plats plats={resume.plats} />
            </>
          ) : null}
          {resume.heures.length === 0 ? <p>Le carnet est vide ce jour-là.</p> : null}
          {resume.heures.map((h) => (
            <div key={h.heure}>
              <h3 className="console-carnet-heure">
                {h.heure} · {couverts(h.couverts)}
              </h3>
              {h.plats.length > 0 ? <Plats plats={h.plats} /> : null}
              <ul className="console-reservation-liste">
                {h.entrees.map((e) => (
                  <li key={e.id}>
                    <Carte entree={e} precommande={precommandes?.get(e.id) ?? null} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}

function Plats({ plats }: { plats: PlatAPreparer[] }) {
  return (
    <ul className="console-carnet-plats">
      {plats.map((p) => (
        <li key={p.libelle}>
          <strong>{p.quantite} ×</strong> {p.libelle}
        </li>
      ))}
    </ul>
  );
}

function Carte({ entree: e, precommande }: { entree: EntreeCarnet; precommande: Precommande | null }) {
  const personnes = `${e.nbPersonnes} ${e.nbPersonnes === 1 ? "personne" : "personnes"}`;
  return (
    <Card className="console-reservation-carte">
      <div className="console-reservation-tete">
        <p className="console-reservation-heure">
          {formaterHeure(e.creneau)} · {personnes}
        </p>
        <Badge ton={tonStatutReservation(e.statut)}>{libelleStatutReservation(e.statut)}</Badge>
      </div>
      <p>
        <strong>{e.nom}</strong> · {LIBELLES_ORIGINE[e.origine]}
        {e.telephone && e.telephone !== TELEPHONE_EFFACE ? (
          <>
            {" · "}
            <a href={`tel:${e.telephone}`} className="lien-texte">
              {e.telephone}
            </a>
          </>
        ) : null}
      </p>
      {e.note ? <p className="console-reservation-secondaire">Note : {e.note}</p> : null}
      {precommande ? <ListePrecommande precommande={precommande} /> : null}
      <ActionsReservation reservationId={e.id} actions={e.actionsPossibles} resume={`${e.nom}, ${formaterCreneau(e.creneau)}, ${personnes}.`} />
    </Card>
  );
}
