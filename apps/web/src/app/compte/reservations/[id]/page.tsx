import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { Alert, Badge, Card } from "@/components/ui";
import { creerClientServeur } from "@/lib/db/server";
import { lireMaReservation } from "@/lib/reservation/api-serveur";
import { formaterCreneau } from "@/lib/reservation/creneaux";
import { tonStatutReservation } from "@/lib/reservation/console";
import { peutAnnulerReservation } from "@/lib/reservation/liste";
import { libelleStatutReservation } from "@/lib/reservation/statuts";
import { BoutonAnnulerReservation } from "../BoutonAnnulerReservation";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { heureEnMots, jourEnMots } from "@/lib/client/espace";
import { Alerte } from "@/takeit/composants";
import ArrowLeft from "lucide-react/icons/arrow-left";

export const metadata: Metadata = { title: "Ma réservation" };
export const dynamic = "force-dynamic";

/** Détail d'une réservation du compte, avec l'annulation (confirmation explicite) tant qu'elle est demandée ou confirmée et à venir. L'API ne rend que les réservations du compte. */
export default async function MaReservationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ envoyee?: string }> }) {
  const { id } = await params;
  const { envoyee } = await searchParams;
  const chemin = `/compte/reservations/${encodeURIComponent(id)}`;
  const {
    data: { user },
  } = await (await creerClientServeur()).auth.getUser();
  if (!user) redirect(`/entrer?suite=${encodeURIComponent(chemin)}`);

  const r = await lireMaReservation(id);
  if (!r.ok && r.genre === "connexion") redirect(`/entrer?suite=${encodeURIComponent(chemin)}`);
  if (!r.ok && r.code === "INTROUVABLE") notFound();

  if (await nouveauDesignActif()) {
    const x = r.ok ? r.donnees : null;
    const envoyeeEnAttente = envoyee === "1" && x?.statut === "demandee";
    const etatEnMots = x ? (x.statut === "demandee" ? "En attente de l'établissement" : libelleStatutReservation(x.statut)) : "";
    return (
      <div className="sf-section">
        <div className="sf-titre-page">
          <Link href="/compte/reservations" className="sf-icone-lien" aria-label="Retour à mes réservations"><ArrowLeft size={24} aria-hidden="true" /></Link>
          <h1 className="ti-t1">{envoyeeEnAttente ? "Demande envoyée" : "Ma réservation"}</h1>
        </div>
        {!x ? (
          <Alerte type="info" titre="Réservation indisponible">{!r.ok ? r.message : ""}</Alerte>
        ) : (
          <>
            <p>{envoyeeEnAttente ? <>{x.restaurantNom} vous répond dans vos notifications. </> : null}<Link href={`/restaurants/${x.restaurantId}`} className="sf-lien">Voir {envoyeeEnAttente ? "la fiche" : x.restaurantNom}</Link></p>
            <dl className="sf-faits sf-faits--reservation">
              <div><dt>État</dt><dd data-ton={tonStatutReservation(x.statut)}>{etatEnMots}</dd></div>
              {x.motif ? <div><dt>Message de l&apos;établissement</dt><dd>{x.motif}</dd></div> : null}
              <div><dt>Jour</dt><dd>{jourEnMots(x.creneau)}</dd></div>
              <div><dt>Heure</dt><dd>{heureEnMots(x.creneau)}, heure de Conakry</dd></div>
              <div><dt>Personnes</dt><dd>{x.nbPersonnes}</dd></div>
              <div><dt>Au nom de</dt><dd>{x.nom}, {x.telephone}</dd></div>
              {x.note ? <div><dt>Votre mot</dt><dd>{x.note}</dd></div> : null}
              <div><dt>Référence</dt><dd>{x.reference}</dd></div>
            </dl>
            <p className="ti-petit ti-doux">
              {peutAnnulerReservation(x, new Date()) ? "Vous pouvez annuler jusqu'à l'heure réservée. " : ""}Aucun paiement n&apos;est demandé.
            </p>
            {peutAnnulerReservation(x, new Date()) ? (
              <BoutonAnnulerReservation
                nouveauDesign
                reservationId={x.id}
                resume={`${x.restaurantNom}, ${formaterCreneau(x.creneau)}, ${x.nbPersonnes} ${x.nbPersonnes === 1 ? "personne" : "personnes"}.`}
              />
            ) : null}
          </>
        )}
      </div>
    );
  }

  return (
    <main className="page-texte">
      <p>
        <Link href="/compte/reservations">← Mes réservations</Link>
      </p>
      <h1>Ma réservation</h1>
      {!r.ok ? (
        <Alert ton="info">{r.message}</Alert>
      ) : (
        <>
          {envoyee === "1" && r.donnees.statut === "demandee" ? <Alert ton="succes">Votre demande est envoyée. Le restaurant doit la confirmer. Aucun paiement.</Alert> : null}
          <Card className="reservation-carte">
            <div className="reservation-carte-tete">
              <strong>
                <Link href={`/restaurants/${r.donnees.restaurantId}`}>{r.donnees.restaurantNom}</Link>
              </strong>
              <Badge ton={tonStatutReservation(r.donnees.statut)}>{libelleStatutReservation(r.donnees.statut)}</Badge>
            </div>
            {r.donnees.motif ? <p className="reservation-motif">Message du restaurant : {r.donnees.motif}</p> : null}
            <dl className="reservation-detail">
              <dt>Jour et heure</dt>
              <dd>{formaterCreneau(r.donnees.creneau)} (heure de Conakry)</dd>
              <dt>Personnes</dt>
              <dd>{r.donnees.nbPersonnes}</dd>
              <dt>Nom</dt>
              <dd>{r.donnees.nom}</dd>
              <dt>Téléphone</dt>
              <dd>{r.donnees.telephone}</dd>
              {r.donnees.note ? (
                <>
                  <dt>Note</dt>
                  <dd>{r.donnees.note}</dd>
                </>
              ) : null}
              <dt>Référence</dt>
              <dd>{r.donnees.reference}</dd>
            </dl>
          </Card>
          {peutAnnulerReservation(r.donnees, new Date()) ? (
            <BoutonAnnulerReservation
              reservationId={r.donnees.id}
              resume={`${r.donnees.restaurantNom}, ${formaterCreneau(r.donnees.creneau)}, ${r.donnees.nbPersonnes} ${r.donnees.nbPersonnes === 1 ? "personne" : "personnes"}.`}
            />
          ) : null}
        </>
      )}
    </main>
  );
}
