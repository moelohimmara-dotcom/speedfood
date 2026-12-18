import { TELEPHONE_EFFACE } from "@/lib/reservation/coordonnees";
import Link from "next/link";
import { Dessin } from "@/components/illustrations/Dessin";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { Alert, Badge, Card } from "@/components/ui";
import { creerClientServeur } from "@/lib/db/server";
import { lireMaReservation, lireMonAcompte } from "@/lib/reservation/api-serveur";
import { libelleEtatAcompteClient, peutPayerEnSimulation } from "@/lib/reservation/acomptes";
import { formaterPrixGnf } from "@/lib/menu/ouverture";
import { libellesOffres } from "@/lib/reservation/offres-site";
import { precommandesDe } from "@/lib/reservation/precommande-site";
import { ListePrecommande } from "@/components/reservation/ListePrecommande";
import { formaterCreneau } from "@/lib/reservation/creneaux";
import { tonStatutReservation } from "@/lib/reservation/console";
import { peutAnnulerReservation } from "@/lib/reservation/liste";
import { libelleStatutReservation } from "@/lib/reservation/statuts";
import { creerClientPublic } from "@/lib/db/public";
import { MENTION_RESERVATION_SIMULEE } from "@/lib/demonstration/affichage";
import { BoutonAnnulerReservation } from "../BoutonAnnulerReservation";
import { BoutonPayerAcompte } from "../BoutonPayerAcompte";

export const metadata: Metadata = { title: "Ma réservation" };
export const dynamic = "force-dynamic";

async function estDemonstration(restaurantId: string): Promise<boolean> {
  const { data } = await creerClientPublic().from("restaurants").select("donnees_demo").eq("id", restaurantId).maybeSingle();
  return data?.donnees_demo === true;
}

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
  const offre = r.ok ? ((await libellesOffres([r.donnees.id], "client")).get(r.donnees.id) ?? null) : null;

  const precommandes = r.ok ? await precommandesDe([r.donnees.id], "client") : null;
  const precommande = r.ok ? precommandes?.get(r.donnees.id) : undefined;

  const simulee = r.ok && (await estDemonstration(r.donnees.restaurantId));

  // Lot 7b : l'acompte, s'il y en a un. Une panne ici ne casse jamais la page (l'encadré n'apparaît simplement pas).
  const reponseAcompte = r.ok ? await lireMonAcompte(r.donnees.id) : null;
  const vueAcompte = reponseAcompte?.ok ? reponseAcompte.donnees : null;
  const acompte = vueAcompte?.acompte ?? null;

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
          {envoyee === "1" && r.donnees.statut === "demandee" ? <Alert ton="succes">{simulee ? "Votre demande est envoyée. La confirmation arrive dans quelques minutes : revenez sur cette page." : "Votre demande est envoyée. Le restaurant doit la confirmer. Aucun paiement."}</Alert> : null}
          {simulee ? <Alert ton="info">{MENTION_RESERVATION_SIMULEE}</Alert> : null}
          {r.donnees.statut === "confirmee" ? <Dessin nom="reservationConfirmee" taille="petite" /> : null}
          {r.donnees.statut.startsWith("annulee") ? <Dessin nom="reservationAnnulee" taille="petite" /> : null}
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
              {offre ? (
                <>
                  <dt>Offre</dt>
                  <dd>{offre} (appliquée sur place par le restaurant)</dd>
                </>
              ) : null}
              <dt>Nom</dt>
              <dd>{r.donnees.nom}</dd>
              <dt>Téléphone</dt>
              <dd>{r.donnees.telephone === TELEPHONE_EFFACE ? "Effacé" : r.donnees.telephone}</dd>
              {r.donnees.note ? (
                <>
                  <dt>Note</dt>
                  <dd>{r.donnees.note}</dd>
                </>
              ) : null}
              <dt>Référence</dt>
              <dd>{r.donnees.reference}</dd>
            </dl>
            {precommandes === null ? <p className="reservation-secondaire">Les plats précommandés ne peuvent pas être affichés pour le moment.</p> : null}
            {precommande ? <ListePrecommande precommande={precommande} /> : null}
          </Card>
          {vueAcompte && acompte ? (
            <Card className="reservation-carte">
              <div className="reservation-carte-tete">
                <strong>Acompte</strong>
                <Badge ton={acompte.etat === "paye" || acompte.etat === "rembourse" ? "succes" : "neutre"}>{libelleEtatAcompteClient(acompte.etat)}</Badge>
              </div>
              <dl className="reservation-detail">
                <dt>Montant</dt>
                <dd>{formaterPrixGnf(acompte.montantGnf)}</dd>
                {acompte.etat === "attendu" && acompte.echeanceLe ? (
                  <>
                    <dt>À payer avant le</dt>
                    <dd>{formaterCreneau(acompte.echeanceLe)} (heure de Conakry)</dd>
                  </>
                ) : null}
                {acompte.payeLe ? (
                  <>
                    <dt>Payé le</dt>
                    <dd>{formaterCreneau(acompte.payeLe)} (heure de Conakry)</dd>
                  </>
                ) : null}
                {acompte.rembourseLe ? (
                  <>
                    <dt>Remboursé le</dt>
                    <dd>{formaterCreneau(acompte.rembourseLe)} (heure de Conakry)</dd>
                  </>
                ) : null}
              </dl>
              {acompte.etat === "attendu" && !vueAcompte.simulation ? <p className="reservation-secondaire">{"Le paiement en ligne de l'acompte n'est pas encore ouvert."}</p> : null}
              {acompte.etat === "a_rembourser" ? <p className="reservation-secondaire">{"Votre acompte doit vous être rendu. Speedfood vous contactera pour le remboursement."}</p> : null}
              {peutPayerEnSimulation(vueAcompte) ? <BoutonPayerAcompte reservationId={r.donnees.id} montant={formaterPrixGnf(acompte.montantGnf)} /> : null}
            </Card>
          ) : null}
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
