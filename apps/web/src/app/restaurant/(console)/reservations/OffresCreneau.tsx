"use client";

import { useActionState, useState } from "react";
import { Alert, Badge, Button, Card } from "@/components/ui";
import { arreterOffreAction, creerOffreAction, type EtatReservation } from "@/lib/reservation/actions";
import { ARTICLE_OFFERT_MAX, COUVERTS_OFFRE_MAX, PERSONNES_MIN_OFFRE_MAX, type OffreRestaurant } from "@/lib/contracts/offres-creneau";
import { NOMS_JOURS, etatOffre, heuresPossiblesOffre, libelleEtatOffre, remisesPossibles, resumeOffre } from "@/lib/reservation/offres-console";

const etatInitial: EtatReservation = {};

interface Props {
  offres: OffreRestaurant[];
  remiseMin: number;
  remiseMax: number;
  /** Jour du serveur (AAAA-MM-JJ, heure de Conakry) : jamais l'horloge du navigateur. */
  aujourdhui: string;
}

/**
 * Offres sur créneau du restaurateur (lot 1c The Fork) : créer une remise en % ou un article offert sur des heures creuses, et arrêter une offre. Une offre ne se modifie pas :
 * on l'arrête et on en crée une autre. Les règles (bornes de la remise, chevauchement) sont vérifiées par l'API ; ce composant n'en déduit aucune.
 */
export function OffresCreneau({ offres, remiseMin, remiseMax, aujourdhui }: Props) {
  return (
    <div className="console-offre">
      <FormulaireOffre remiseMin={remiseMin} remiseMax={remiseMax} aujourdhui={aujourdhui} />
      {offres.length === 0 ? (
        <p className="console-reservation-secondaire">Aucune offre pour le moment.</p>
      ) : (
        <ul className="console-reservation-liste">
          {offres.map((o) => (
            <li key={o.id}>
              <CarteOffre offre={o} aujourdhui={aujourdhui} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CarteOffre({ offre: o, aujourdhui }: { offre: OffreRestaurant; aujourdhui: string }) {
  const [etat, action, enCours] = useActionState(arreterOffreAction, etatInitial);
  const e = etatOffre(o, aujourdhui);
  return (
    <Card className="console-reservation-carte">
      <div className="console-reservation-tete">
        <p className="console-reservation-heure">{o.libelle}</p>
        <Badge ton={e === "active" ? "succes" : e === "a_venir" ? "neutre" : "danger"}>{libelleEtatOffre(e)}</Badge>
      </div>
      <p className="console-reservation-secondaire">{resumeOffre(o)}</p>
      {e === "active" || e === "a_venir" ? (
        <form
          action={action}
          onSubmit={(ev) => {
            if (!window.confirm("Arrêter cette offre ? Les clients ne pourront plus la choisir. Les réservations déjà faites avec elle restent valables.")) ev.preventDefault();
          }}
        >
          <input type="hidden" name="offreId" value={o.id} />
          <Button type="submit" variante="secondary" disabled={enCours}>
            {enCours ? "Arrêt…" : "Arrêter l'offre"}
          </Button>
        </form>
      ) : null}
      {etat.erreur ? <Alert ton={etat.incertain ? "info" : "danger"}>{etat.erreur}</Alert> : null}
    </Card>
  );
}

function FormulaireOffre({ remiseMin, remiseMax, aujourdhui }: Omit<Props, "offres">) {
  const [etat, action, enCours] = useActionState(creerOffreAction, etatInitial);
  const [type, setType] = useState<"remise_pourcentage" | "article_offert">("remise_pourcentage");
  const heures = heuresPossiblesOffre();
  const remises = remisesPossibles(remiseMin, remiseMax);
  return (
    <details className="console-offre-creation">
      <summary>Créer une offre</summary>
      <form action={action} className="console-reservation-reglage">
        <fieldset className="field">
          <legend>Type d&apos;offre</legend>
          <label className="console-reservation-reglage-ligne">
            <input type="radio" name="type" value="remise_pourcentage" checked={type === "remise_pourcentage"} onChange={() => setType("remise_pourcentage")} />
            Une remise en pourcentage
          </label>
          <label className="console-reservation-reglage-ligne">
            <input type="radio" name="type" value="article_offert" checked={type === "article_offert"} onChange={() => setType("article_offert")} />
            Un article offert
          </label>
        </fieldset>

        {type === "remise_pourcentage" ? (
          <>
            <div className="field">
              <label htmlFor="console-offre-pourcentage">Remise</label>
              <select id="console-offre-pourcentage" name="pourcentage" defaultValue={String(remises.includes(20) ? 20 : remises[0])}>
                {remises.map((p) => (
                  <option key={p} value={p}>
                    -{p} %
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="console-offre-portee">Sur</label>
              <select id="console-offre-portee" name="portee" defaultValue="toute_carte">
                <option value="toute_carte">Toute la carte</option>
                <option value="hors_boissons">La carte, hors boissons</option>
              </select>
            </div>
          </>
        ) : (
          <div className="field">
            <label htmlFor="console-offre-article">Article offert</label>
            <input id="console-offre-article" name="articleOffert" maxLength={ARTICLE_OFFERT_MAX} placeholder="Par exemple : une boisson, un dessert" required />
          </div>
        )}

        <fieldset className="field">
          <legend>Jours</legend>
          <div className="console-offre-jours">
            {NOMS_JOURS.map((nom, i) => (
              <label key={nom} className="console-offre-jour">
                <input type="checkbox" name="jours" value={i + 1} defaultChecked />
                {nom}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="console-offre-ligne">
          <div className="field">
            <label htmlFor="console-offre-debut">De</label>
            <select id="console-offre-debut" name="heureDebutMin" defaultValue="900">
              {heures.slice(0, -1).map((h) => (
                <option key={h.minutes} value={h.minutes}>
                  {h.libelle}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="console-offre-fin">À</label>
            <select id="console-offre-fin" name="heureFinMin" defaultValue="1020">
              {heures.slice(1).map((h) => (
                <option key={h.minutes} value={h.minutes}>
                  {h.libelle}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="console-reservation-secondaire">Heure de Conakry. Choisissez vos heures creuses : l&apos;offre vaut pour les tables réservées dans cette plage.</p>

        <div className="console-offre-ligne">
          <div className="field">
            <label htmlFor="console-offre-du">Du</label>
            <input id="console-offre-du" type="date" name="debutLe" defaultValue={aujourdhui} min={aujourdhui} required />
          </div>
          <div className="field">
            <label htmlFor="console-offre-au">Au</label>
            <input id="console-offre-au" type="date" name="finLe" required />
          </div>
        </div>
        <p className="console-reservation-secondaire">90 jours au plus.</p>

        <div className="console-offre-ligne">
          <div className="field">
            <label htmlFor="console-offre-places">Places par jour</label>
            <input id="console-offre-places" name="couvertsParJour" inputMode="numeric" defaultValue="10" required />
            <span className="console-reservation-secondaire">Nombre de personnes, de 1 à {COUVERTS_OFFRE_MAX}.</span>
          </div>
          <div className="field">
            <label htmlFor="console-offre-minimum">À partir de (personnes)</label>
            <input id="console-offre-minimum" name="personnesMin" inputMode="numeric" defaultValue="1" />
            <span className="console-reservation-secondaire">De 1 à {PERSONNES_MIN_OFFRE_MAX}.</span>
          </div>
        </div>

        {etat.erreur ? <Alert ton={etat.incertain ? "info" : "danger"}>{etat.erreur}</Alert> : null}
        {etat.succes ? <Alert ton="succes">{etat.succes}</Alert> : null}
        <div>
          <Button type="submit" disabled={enCours}>
            {enCours ? "Création…" : "Créer l'offre"}
          </Button>
        </div>
      </form>
    </details>
  );
}
