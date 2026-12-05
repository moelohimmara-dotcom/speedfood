import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { Metadata } from "next";
import { creerClientServeur } from "@/lib/db/server";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { ouvrirSuiviCommandeAction } from "@/lib/client/actions-espace";
import { lireMesNotifications, marquerNotificationsVues } from "@/lib/client/centre-notifications";
import { ligneCentre, momentNotification, rangerNotifications, type NotificationLue } from "@/lib/client/centre-notifications-regles";
import { EtatVide } from "@/takeit/composants";

export const metadata: Metadata = { title: { absolute: "Notifications · Speedfood" } };
export const dynamic = "force-dynamic";

/**
 * Centre de notifications (lot C5b, compléments client écran 7), au nouveau design seulement. Rangées par jour, les nouvelles en tête avec le mot
 * « Nouveau » ; chaque ligne mène à son écran (le suivi d'une commande s'ouvre par l'action serveur : jamais de lien secret dans la page).
 * Les lignes affichées sont marquées vues APRÈS l'envoi de la page.
 */
export default async function NotificationsPage() {
  if (!(await nouveauDesignActif())) redirect("/compte");
  const {
    data: { user },
  } = await (await creerClientServeur()).auth.getUser();
  if (!user) redirect("/entrer?suite=/compte/notifications");

  const { notifications } = await lireMesNotifications(user.id);
  const maintenant = new Date();
  const nouvelles = notifications.filter((n) => n.nouvelle).map((n) => n.id);
  // Au-delà des 50 affichées, les plus anciennes non vues le deviennent aussi : la pastille de Mon compte revient à zéro.
  const plusAncienne = notifications.length > 0 ? notifications[notifications.length - 1].creeLe : null;
  if (nouvelles.length > 0) after(() => marquerNotificationsVues(user.id, nouvelles, plusAncienne));
  const groupes = rangerNotifications(notifications, maintenant);

  return (
    <>
      <h1 className="ti-t1">Notifications</h1>
      {groupes.length === 0 ? (
        <EtatVide
          titre="Rien de nouveau"
          texte="Ici s'affichent l'avancée de vos commandes et les réponses des établissements à vos demandes de table."
          action={<Link href="/compte/commandes" className="ti-btn ti-btn--secondaire">Mes commandes</Link>}
        />
      ) : null}
      {groupes.map(({ groupe, lignes }, i) => (
        <section key={groupe} className="sf-section" aria-labelledby={`notif-groupe-${i}`}>
          <h2 id={`notif-groupe-${i}`} className="ti-t3">{groupe}</h2>
          <ul className="sf-liste sf-liste--notifications">
            {lignes.map((n) => <LigneNotification key={n.id} n={n} maintenant={maintenant} />)}
          </ul>
        </section>
      ))}
      <p className="ti-petit ti-doux">
        Les notifications de vos commandes restent toujours ici. Les alertes sur votre appareil se règlent dans <Link href="/compte/preferences" className="sf-lien-texte">Mes préférences</Link>.
      </p>
    </>
  );
}

function LigneNotification({ n, maintenant }: { n: NotificationLue; maintenant: Date }) {
  const { titre, texte } = ligneCentre(n);
  const contenu = (
    <>
      <span className="sf-notif__titre">{titre}</span>
      <span className="sf-notif__texte">{texte}</span>
      <span className="sf-notif__moment">
        {momentNotification(n.creeLe, maintenant)}
        {n.nouvelle ? <> · <b>Nouveau</b></> : null}
      </span>
    </>
  );
  if (n.commande) {
    return (
      <li>
        <form action={ouvrirSuiviCommandeAction.bind(null, n.commande.id, "suivi")}>
          <button type="submit" className="sf-notif" data-nouvelle={n.nouvelle || undefined}>{contenu}</button>
        </form>
      </li>
    );
  }
  if (n.reservation) {
    return (
      <li>
        <Link href={`/compte/reservations/${n.reservation.id}`} className="sf-notif" data-nouvelle={n.nouvelle || undefined}>{contenu}</Link>
      </li>
    );
  }
  return (
    <li>
      <div className="sf-notif" data-nouvelle={n.nouvelle || undefined}>{contenu}</div>
    </li>
  );
}
