import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { Badge, Card } from "@/components/ui";
import { creerClientServeur } from "@/lib/db/server";
import { ouvrirSuiviCommandeAction } from "@/lib/client/actions-espace";
import { COMMANDES_MAX_AFFICHEES, listerMesCommandes } from "@/lib/client/mes-commandes";
import { etatEnCoursEnMots, formaterDateCommande, formaterMontantClient, identifiantCommande, jourEnMots, libellePaiementClient, libelleStatutCommandeClient, numeroAffiche } from "@/lib/client/espace";
import { libelleModeClient } from "@/lib/commande/mode";
import { BoutonRecommander } from "@/components/BoutonRecommander";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { lireDetailsMesCommandes, type DetailsCommande } from "@/lib/client/details-commandes";
import { listerMesReservations } from "@/lib/reservation/api-serveur";
import { classerMesReservations } from "@/lib/reservation/liste";
import { EtatVide } from "@/takeit/composants";
import { OngletsEspace } from "../OngletsEspace";

export const metadata: Metadata = { title: { absolute: "Mes commandes · Speedfood" } };
export const dynamic = "force-dynamic";

/**
 * Mes commandes : les commandes rattachées au compte, les plus récentes d'abord. Le suivi et le reçu s'ouvrent par une action serveur qui pose le
 * cookie de suivi : le lien secret d'une commande n'apparaît jamais dans la page.
 */
export default async function MesCommandesPage() {
  const {
    data: { user },
  } = await (await creerClientServeur()).auth.getUser();
  if (!user) redirect("/entrer?suite=/compte/commandes");

  const commandes = await listerMesCommandes(user.id);
  const enCours = commandes.filter((c) => libelleStatutCommandeClient(c.statut, c.mode).enCours);
  const passees = commandes.filter((c) => !libelleStatutCommandeClient(c.statut, c.mode).enCours);

  if (await nouveauDesignActif()) {
    const [details, reservations] = await Promise.all([lireDetailsMesCommandes(commandes), listerMesReservations().catch(() => null)]);
    const nbReservations = reservations && reservations.ok ? classerMesReservations(reservations.donnees, new Date()).aVenir.length : 0;
    return (
      <>
        <h1 className="ti-t1">Mes commandes</h1>
        <OngletsEspace actif="commandes" nbReservations={nbReservations} />
        {commandes.length === 0 ? (
          <EtatVide
            titre="Pas encore de commande"
            texte="Les commandes passées en étant connecté apparaissent ici. Une commande passée à table sans compte se rattache au vôtre depuis sa page de suivi."
            action={<Link href="/" className="ti-btn ti-btn--principal">Trouver un plat</Link>}
          />
        ) : null}
        {enCours.length > 0 ? (
          <section className="sf-section" aria-labelledby="cmd-en-cours">
            <h2 id="cmd-en-cours" className="ti-t3">En cours</h2>
            <ul className="sf-liste sf-liste--commandes">{enCours.map((c) => <LigneCommande key={c.id} commande={c} details={details.get(c.id)} />)}</ul>
          </section>
        ) : null}
        {passees.length > 0 ? (
          <section className="sf-section" aria-labelledby="cmd-passees">
            <h2 id="cmd-passees" className="ti-t3">Passées</h2>
            <ul className="sf-liste sf-liste--commandes">{passees.map((c) => <LigneCommande key={c.id} commande={c} details={details.get(c.id)} />)}</ul>
          </section>
        ) : null}
        {commandes.length >= COMMANDES_MAX_AFFICHEES ? <p className="ti-petit ti-doux">Vos {COMMANDES_MAX_AFFICHEES} commandes les plus récentes sont affichées.</p> : null}
      </>
    );
  }

  return (
    <main className="page-texte">
      <p>
        <Link href="/compte">← Mon compte</Link>
      </p>
      <h1>Mes commandes</h1>

      {commandes.length === 0 ? (
        <Card>
          <p>Vous n&apos;avez pas encore de commande liée à ce compte.</p>
          <p className="aide-champ">
            Les commandes passées en étant connecté apparaissent ici. Une commande passée à table sans compte peut être rattachée au vôtre depuis sa page de suivi.
          </p>
          <Link href="/restaurants" className="btn btn-primary">
            Voir les restaurants
          </Link>
        </Card>
      ) : null}

      {enCours.length > 0 ? <h2>En cours</h2> : null}
      {enCours.map((c) => (
        <CarteCommande key={c.id} commande={c} />
      ))}

      {passees.length > 0 ? <h2>Passées</h2> : null}
      {passees.map((c) => (
        <CarteCommande key={c.id} commande={c} />
      ))}

      {commandes.length >= COMMANDES_MAX_AFFICHEES ? <p className="aide-champ">Vos {COMMANDES_MAX_AFFICHEES} commandes les plus récentes sont affichées.</p> : null}
    </main>
  );
}

function CarteCommande({ commande: c }: { commande: Awaited<ReturnType<typeof listerMesCommandes>>[number] }) {
  const statut = libelleStatutCommandeClient(c.statut, c.mode);
  const paiement = libellePaiementClient(c.paiementStatut, c.paiementMode);
  return (
    <Card className="espace-commande">
      <div className="espace-commande-tete">
        <strong>
          <Link href={`/restaurants/${c.restaurantId}`}>{c.restaurantNom}</Link>
        </strong>
        <span>
          {c.estTest ? <Badge ton="neutre">Test</Badge> : null} <Badge ton={statut.ton === "attention" ? "neutre" : statut.ton}>{statut.libelle}</Badge>
        </span>
      </div>
      <p className="espace-secondaire">
        Commande {c.reference} · {formaterDateCommande(c.creeLe)} · {libelleModeClient(c.mode)}
      </p>
      <p>
        <strong>{formaterMontantClient(c.totalGnf)}</strong>
        {paiement ? <span className="espace-secondaire"> · {paiement}</span> : null}
      </p>
      <div className="espace-commande-actions">
        <form action={ouvrirSuiviCommandeAction.bind(null, c.id, "suivi")}>
          <button type="submit" className={statut.enCours ? "btn btn-primary btn-compact" : "btn btn-secondary btn-compact"}>
            {statut.enCours ? "Suivre ma commande" : "Voir le détail"}
          </button>
        </form>
        {c.paiementStatut === "recu" ? (
          <form action={ouvrirSuiviCommandeAction.bind(null, c.id, "recu")}>
            <button type="submit" className="btn btn-secondary btn-compact">
              Mon reçu
            </button>
          </form>
        ) : null}
        <BoutonRecommander orderId={c.id} />
      </div>
    </Card>
  );
}

type Commande = Awaited<ReturnType<typeof listerMesCommandes>>[number];

/** Une commande au nouveau design (compléments, écran 6) : numéro et établissement, plats et total, état en mots, puis les actions. */
function LigneCommande({ commande: c, details: d }: { commande: Commande; details: DetailsCommande | undefined }) {
  const statut = libelleStatutCommandeClient(c.statut, c.mode);
  const paiement = libellePaiementClient(c.paiementStatut, c.paiementMode);
  const id = `la commande ${identifiantCommande(d?.numeroCourt, c.reference)}, ${c.restaurantNom}`;
  // Ligne passée : « Jeudi 3 décembre · Poulet braisé, à emporter · 40 000 GNF » (maquette) ; en cours : plats et total.
  const plats = [d?.articles, statut.enCours ? null : libelleModeClient(c.mode).toLocaleLowerCase("fr")].filter(Boolean).join(", ");
  const contenu = [statut.enCours ? null : jourEnMots(c.creeLe), plats, formaterMontantClient(c.totalGnf)].filter(Boolean).join(" · ");
  return (
    <li className="sf-commande" data-en-cours={statut.enCours || undefined}>
      <p className="sf-commande__tete">
        <span className="sf-numero">{numeroAffiche(d?.numeroCourt, c.reference)}</span>, {c.restaurantNom}
        {c.estTest ? <span className="sf-etiquette">Test</span> : null}
      </p>
      <p className="sf-commande__meta">{contenu}</p>
      <p className="sf-commande__etat" data-ton={statut.ton}>
        {statut.enCours ? etatEnCoursEnMots(c.statut, c.mode, d?.pretEstimeeLe) : statut.libelle}
        {paiement ? <span className="sf-commande__paiement"> · {paiement}</span> : null}
      </p>
      <div className="sf-commande__actions">
        <form action={ouvrirSuiviCommandeAction.bind(null, c.id, "suivi")}>
          <button type="submit" className={statut.enCours ? "ti-btn ti-btn--principal ti-btn--compact" : "ti-btn ti-btn--secondaire ti-btn--compact"}>
            {statut.enCours ? <>Suivre<span className="ti-masque"> {id}</span></> : <>Détail<span className="ti-masque"> de {id}</span></>}
          </button>
        </form>
        {c.paiementStatut === "recu" ? (
          <form action={ouvrirSuiviCommandeAction.bind(null, c.id, "recu")}>
            <button type="submit" className="ti-btn ti-btn--secondaire ti-btn--compact">Reçu<span className="ti-masque"> de {id}</span></button>
          </form>
        ) : null}
        {statut.enCours ? null : <BoutonRecommander orderId={c.id} nouveauDesign libelleMasque={id} />}
        {c.statut === "terminee" ? (
          d?.note ? (
            <span className="sf-commande__note">Notée {d.note} sur 5</span>
          ) : (
            <form action={ouvrirSuiviCommandeAction.bind(null, c.id, "suivi")}>
              <button type="submit" className="ti-btn ti-btn--secondaire ti-btn--compact">Noter<span className="ti-masque"> {id}</span></button>
            </form>
          )
        ) : null}
      </div>
    </li>
  );
}
