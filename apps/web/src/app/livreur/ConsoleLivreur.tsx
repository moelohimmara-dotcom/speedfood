"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import {
  avancerMaCourseAction,
  basculerEnLigneAction,
  envoyerPositionAction,
  lireMonEtatAction,
  repondreOffreLivreurAction,
} from "@/lib/livraison/actions-livreur";
import type { EtatLivreur } from "@/lib/livraison/livreur";
import { liensCarte } from "@/lib/parametres/assistance-format";
import { Alert, Button, Card } from "@/components/ui";
import { NoterClient } from "@/components/notation/NoterClient";
import { noterClientParLivreurAction } from "@/lib/notation/actions-gestion";

const INTERVALLE_ETAT_MS = 4000;
const INTERVALLE_POSITION_MS = 8000;

function secondesRestantes(expireLe: string): number {
  return Math.max(0, Math.ceil((new Date(expireLe).getTime() - Date.now()) / 1000));
}

const MESSAGE_SANS_LOCALISATION = "Ce navigateur ne donne pas la position : utilisez un autre navigateur ou l'application pour recevoir des courses.";

/** Message selon la cause : refus de l'autorisation (1), signal introuvable (2) ou délai dépassé (3, la recherche continue). */
function messagePosition(code: number): string {
  if (code === 1) return "Localisation refusée : autorisez-la pour ce site dans les réglages du navigateur, sinon vous ne recevrez pas de courses.";
  return "Position introuvable pour le moment : vérifiez que le GPS est actif. La recherche continue, vous ne recevrez de courses qu'une fois la position trouvée.";
}

const sansAbonnement = () => () => {};

/** Console du livreur : rafraîchie toutes les 4 secondes ; la position est envoyée toutes les 8 secondes tant que le livreur est en ligne ou en course. */
export function ConsoleLivreur({ etatInitial }: { etatInitial: EtatLivreur }) {
  const [etat, setEtat] = useState<EtatLivreur>(etatInitial);
  const [message, setMessage] = useState<string | null>(null);
  const [erreurPosition, setErreurPosition] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [reste, setReste] = useState<number>(etatInitial.offre ? secondesRestantes(etatInitial.offre.expireLe) : 0);
  const [enCours, demarrer] = useTransition();
  const derniereEnvoi = useRef(0);
  // Capacité du navigateur, lue après l'hydratation : le serveur a aussi un objet `navigator`, sans position, et annonçait à tort son absence.
  const positionIndisponible = useSyncExternalStore(sansAbonnement, () => !("geolocation" in navigator), () => false);

  const rafraichir = useCallback(async () => {
    const e = await lireMonEtatAction().catch(() => null);
    if (e) setEtat(e);
  }, []);

  // Rafraîchissement régulier (aussi au retour sur l'onglet).
  useEffect(() => {
    const minuteur = setInterval(() => {
      if (!document.hidden) void rafraichir();
    }, INTERVALLE_ETAT_MS);
    const visible = () => {
      if (!document.hidden) void rafraichir();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(minuteur);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [rafraichir]);

  // Compte à rebours de l'offre.
  useEffect(() => {
    const t = setInterval(() => setReste(etat.offre ? secondesRestantes(etat.offre.expireLe) : 0), 500);
    return () => clearInterval(t);
  }, [etat.offre]);

  // Position : tant que le livreur est en ligne ou en course, la page doit rester ouverte.
  const actif = etat.livreur.statut !== "hors_ligne";
  // Hors ligne, plus aucun message de position (02/12/2026 : l'erreur d'une mise en ligne restait affichée après la mise hors ligne).
  const sansLocalisation = actif && positionIndisponible;
  const messageErreurPosition = actif ? (erreurPosition ?? (sansLocalisation ? MESSAGE_SANS_LOCALISATION : null)) : null;
  useEffect(() => {
    if (!actif || !("geolocation" in navigator)) return;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setErreurPosition(null);
        const maintenant = Date.now();
        if (maintenant - derniereEnvoi.current < INTERVALLE_POSITION_MS) return;
        derniereEnvoi.current = maintenant;
        void envoyerPositionAction(p.coords.latitude, p.coords.longitude);
      },
      (erreur) => setErreurPosition(messagePosition(erreur.code)),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [actif]);

  function lancer(travail: () => Promise<{ ok: boolean; message?: string }>) {
    setMessage(null);
    demarrer(async () => {
      const r = await travail();
      if (!r.ok && r.message) setMessage(r.message);
      await rafraichir();
    });
  }

  const { livreur, offre, course, aNoter } = etat;

  return (
    <div className="livreur-contenu">
      <Card>
        <p className="livreur-ligne">
          <strong>{livreur.nom}</strong> · {livreur.statut === "disponible" ? "En ligne" : livreur.statut === "en_course" ? "En course" : "Hors ligne"}
        </p>
        {livreur.statut !== "en_course" ? (
          <Button type="button" variante={livreur.statut === "disponible" ? "secondary" : "primary"} disabled={enCours} onClick={() => lancer(() => basculerEnLigneAction(livreur.statut !== "disponible"))}>
            {livreur.statut === "disponible" ? "Me mettre hors ligne" : "Me mettre en ligne"}
          </Button>
        ) : null}
        {actif ? <p className="aide-champ">Gardez cette page ouverte et l&apos;écran allumé : sinon la position n&apos;est plus envoyée et vous ne recevez plus de courses.</p> : null}
        {actif && !etat.positionConnue && !messageErreurPosition ? <p className="aide-champ">En attente de votre position…</p> : null}
        {messageErreurPosition ? <Alert ton="danger">{messageErreurPosition}</Alert> : null}
      </Card>

      {offre && reste > 0 ? (
        <Card>
          <h2 className="livreur-titre">Nouvelle course</h2>
          <p className="livreur-ligne">
            <strong>{offre.restaurantNom}</strong>
            {offre.distanceRestaurantKm !== null ? ` · à ${offre.distanceRestaurantKm.toLocaleString("fr-FR")} km de vous` : ""}
          </p>
          <p className="livreur-ligne">
            {offre.distanceCourseKm !== null ? `Course de ${offre.distanceCourseKm.toLocaleString("fr-FR")} km` : "Course"}
            {offre.fraisGnf > 0 ? ` · frais de livraison ${offre.fraisGnf.toLocaleString("fr-FR")} GNF` : ""}
          </p>
          <p className="livreur-compte-a-rebours" role="timer" aria-live="off">
            {reste} s pour répondre
          </p>
          <div className="livreur-actions">
            <Button type="button" disabled={enCours} onClick={() => lancer(() => repondreOffreLivreurAction(offre.offreId, "acceptee"))}>
              Accepter
            </Button>
            <Button type="button" variante="secondary" disabled={enCours} onClick={() => lancer(() => repondreOffreLivreurAction(offre.offreId, "refusee"))}>
              Refuser
            </Button>
          </div>
        </Card>
      ) : null}

      {course ? (
        <Card>
          <h2 className="livreur-titre">Course en cours</h2>
          <p className="livreur-ligne">
            <strong>{course.restaurantNom}</strong> · commande {course.commandeReference}
          </p>
          <p className="livreur-ligne">{course.libelle}</p>
          {course.statut === "vers_restaurant" && course.commandeStatut !== "prete" ? (
            <p className="aide-champ">La commande n&apos;est pas encore prête : le restaurant la prépare.</p>
          ) : null}

          {course.restaurantPoint && (course.statut === "assignee" || course.statut === "vers_restaurant") ? (
            <p>
              <a className="btn btn-secondary" href={liensCarte(course.restaurantPoint.latitude, course.restaurantPoint.longitude).itineraire} target="_blank" rel="noopener noreferrer">
                Itinéraire vers le restaurant
              </a>
            </p>
          ) : null}
          {course.arriveePoint && (course.statut === "recuperee" || course.statut === "vers_client") ? (
            <p>
              <a className="btn btn-secondary" href={liensCarte(course.arriveePoint.latitude, course.arriveePoint.longitude).itineraire} target="_blank" rel="noopener noreferrer">
                Itinéraire vers le client
              </a>
            </p>
          ) : null}

          {course.client ? (
            <div className="livreur-client">
              <p className="livreur-ligne">
                <strong>{course.client.nom}</strong>
              </p>
              <p className="livreur-ligne">{course.client.adresse ?? "Adresse non précisée"}</p>
              <p className="livreur-ligne">
                <a href={`tel:${course.client.telephone}`}>{course.client.telephone}</a>
              </p>
            </div>
          ) : null}

          <div className="livreur-actions">
            {course.statut === "assignee" && course.mode === "propre" ? (
              <>
                <Button type="button" disabled={enCours || course.commandeStatut !== "prete"} onClick={() => lancer(() => avancerMaCourseAction("vers_client"))}>
                  Je pars livrer
                </Button>
                {course.commandeStatut !== "prete" ? <p className="aide-champ">La commande n&apos;est pas encore prête : le restaurant la prépare.</p> : null}
              </>
            ) : null}
            {course.statut === "assignee" && course.mode !== "propre" ? (
              <Button type="button" disabled={enCours} onClick={() => lancer(() => avancerMaCourseAction("vers_restaurant"))}>
                Je pars au restaurant
              </Button>
            ) : null}
            {course.statut === "vers_restaurant" ? (
              <Button type="button" disabled={enCours || course.commandeStatut !== "prete"} onClick={() => lancer(() => avancerMaCourseAction("recuperee"))}>
                J&apos;ai récupéré la commande
              </Button>
            ) : null}
            {course.statut === "recuperee" ? (
              <Button type="button" disabled={enCours} onClick={() => lancer(() => avancerMaCourseAction("vers_client"))}>
                Je pars chez le client
              </Button>
            ) : null}
            {course.statut === "vers_client" ? (
              <>
                <label className="commande-livraison-code">
                  Code du client (4 chiffres)
                  <input inputMode="numeric" maxLength={4} autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
                </label>
                <Button
                  type="button"
                  disabled={enCours || code.length !== 4}
                  onClick={() =>
                    lancer(async () => {
                      const r = await avancerMaCourseAction("livree", code);
                      if (r.ok) setCode("");
                      return r;
                    })
                  }
                >
                  Livrée
                </Button>
                <Button type="button" variante="secondary" disabled={enCours} onClick={() => lancer(() => avancerMaCourseAction("echec", undefined, "Client injoignable ou absent"))}>
                  Client injoignable
                </Button>
              </>
            ) : null}
          </div>
        </Card>
      ) : null}

      {aNoter ? (
        <Card>
          <p className="livreur-ligne">
            Dernière livraison : <strong>{aNoter.restaurantNom}</strong> · commande {aNoter.commandeReference}
          </p>
          <NoterClient key={aNoter.orderId} initial={aNoter.note} enregistrer={(note, etiquettes) => noterClientParLivreurAction(aNoter.orderId, note, etiquettes)} />
        </Card>
      ) : null}

      {!offre && !course && livreur.statut === "disponible" ? <p className="aide-champ">Aucune course pour le moment. Vous serez prévenu ici dès qu&apos;une offre arrive.</p> : null}
      {message ? <Alert ton="danger">{message}</Alert> : null}
    </div>
  );
}
