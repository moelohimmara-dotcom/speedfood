"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useState } from "react";
import { Alert, Button } from "@/components/ui";
import { creerReservationAction, offresDuJourAction, placesDuJourAction, type EtatReservation } from "@/lib/reservation/actions";
import { heuresDansOffre, resumeOffreDuJour } from "@/lib/reservation/offres-console";
import type { OffreDuJour } from "@/lib/contracts/offres-creneau";
import type { PlatDemande } from "@/lib/contracts/precommande";
import { formaterPrixGnf } from "@/lib/menu/ouverture";
import { totalSelection, type PlatCarte } from "@/lib/reservation/precommande-carte";
import { ChoixPlats } from "./ChoixPlats";
import { creneauxDuJour, joursReservables } from "@/lib/reservation/creneaux";
import { libellePlaces, placesSuffisantes } from "@/lib/reservation/places-libelle";
import { nombrePersonnesMaximum, recapitulatifReservation, validerFormulaireReservation, type ChampReservation } from "@/lib/reservation/formulaire";

const etatInitial: EtatReservation = {};

interface Props {
  restaurantId: string;
  restaurantNom: string;
  /** Plus grand groupe annoncé par l'API. */
  nbPersonnesMax: number;
  /** Instant de référence donné par le SERVEUR (jamais l'horloge du navigateur) : les jours et créneaux se calculent à partir de lui, en UTC. */
  maintenantIso: string;
  nomInitial: string;
  telephoneInitial: string;
  /** Horaires du restaurant (texte libre) : les heures où il est fermé ne sont pas proposées. */
  horaires: string | null;
  /** Plats qu'on peut précommander ; vide : réservation de table seule. */
  carte: PlatCarte[];
  /** Plats déjà choisis sur le menu de la fiche. */
  platsInitiaux?: PlatDemande[];
}

/**
 * Formulaire « Réserver une table » en deux temps : on remplit, on relit le récapitulatif, puis un seul envoi. Les jours et les heures sont ceux de Conakry (= UTC) ;
 * le serveur revérifie tout avant d'appeler l'API. Un résultat incertain ne propose jamais de renvoyer : on renvoie vers « Mes réservations ».
 */
export function FormulaireReservation({ restaurantId, restaurantNom, nbPersonnesMax, maintenantIso, nomInitial, telephoneInitial, horaires, carte, platsInitiaux = [] }: Props) {
  const maintenant = useMemo(() => new Date(maintenantIso), [maintenantIso]);
  const jours = useMemo(() => joursReservables(maintenant, horaires), [maintenant, horaires]);
  const max = nombrePersonnesMaximum(nbPersonnesMax);

  const [jour, setJour] = useState(jours[0]?.valeur ?? "");
  const [heure, setHeure] = useState("");
  const [nbPersonnes, setNbPersonnes] = useState("2");
  const [nom, setNom] = useState(nomInitial);
  const [telephone, setTelephone] = useState(telephoneInitial);
  const [note, setNote] = useState("");
  const [plats, setPlats] = useState<PlatDemande[]>(platsInitiaux);
  const [platsDepuisMenu] = useState(platsInitiaux.length > 0);
  const [etape, setEtape] = useState<"saisie" | "recapitulatif">("saisie");
  const [erreurs, setErreurs] = useState<Partial<Record<ChampReservation, string>>>({});
  const [etat, action, enCours] = useActionState(creerReservationAction, etatInitial);

  const heures = useMemo(() => creneauxDuJour(jour, maintenant, horaires), [jour, maintenant, horaires]);
  // Couverts libres par créneau du jour choisi ; vide tant que la lecture n'est pas revenue ou si le restaurant n'a pas fixé de capacité.
  const [places, setPlaces] = useState<{ jour: string; libres: Record<string, number> }>({ jour: "", libres: {} });
  useEffect(() => {
    let actif = true;
    placesDuJourAction(restaurantId, jour).then((libres) => actif && setPlaces({ jour, libres })).catch(() => {});
    return () => { actif = false; };
  }, [restaurantId, jour]);
  const libresDuJour = places.jour === jour ? places.libres : {};
  // Lot 1c The Fork : offres du jour choisi (liste vide si l'équipe ne les a pas ouvertes). Une offre choisie limite les heures à sa plage.
  const [offres, setOffres] = useState<{ jour: string; liste: OffreDuJour[] }>({ jour: "", liste: [] });
  const [offreId, setOffreId] = useState("");
  useEffect(() => {
    let actif = true;
    offresDuJourAction(restaurantId, jour).then((liste) => actif && setOffres({ jour, liste })).catch(() => {});
    return () => { actif = false; };
  }, [restaurantId, jour]);
  const offresDuJour = offres.jour === jour ? offres.liste : [];
  const offreUtilisable = (o: OffreDuJour) => o.placesRestantes >= Number(nbPersonnes) && Number(nbPersonnes) >= o.personnesMin && heuresDansOffre(heures, o).length > 0;
  // Une offre devenue inutilisable (groupe changé, plus de place) est retirée d'elle-même : on ne l'envoie jamais.
  const choisie = offresDuJour.find((o) => o.id === offreId);
  const offre = choisie && offreUtilisable(choisie) ? choisie : null;
  const heuresProposees = offre ? heuresDansOffre(heures, offre) : heures;
  const verdict = validerFormulaireReservation({ restaurantId, jour, heure, nbPersonnes, nom, telephone, note }, maintenant, max);

  function continuer() {
    if (!verdict.ok) {
      setErreurs(verdict.erreurs);
      return;
    }
    setErreurs({});
    setEtape("recapitulatif");
  }

  if (jours.length === 0) {
    return <Alert ton="info">Aucun créneau n&apos;est disponible pour le moment. Réessayez un peu plus tard.</Alert>;
  }

  if (etape === "recapitulatif" && verdict.ok) {
    const recap = recapitulatifReservation(verdict.demande, restaurantNom);
    return (
      <form action={action} className="reservation-formulaire">
        <input type="hidden" name="restaurantId" value={restaurantId} />
        <input type="hidden" name="jour" value={jour} />
        <input type="hidden" name="heure" value={heure} />
        <input type="hidden" name="nbPersonnes" value={nbPersonnes} />
        <input type="hidden" name="nom" value={nom} />
        <input type="hidden" name="telephone" value={telephone} />
        <input type="hidden" name="note" value={note} />
        {offre ? <input type="hidden" name="offreId" value={offre.id} /> : null}
        {plats.length > 0 ? <input type="hidden" name="plats" value={JSON.stringify(plats)} /> : null}
        <div className="reservation-recap">
          <p className="reservation-recap-demande">{recap.demande}</p>
          {offre ? <p className="reservation-recap-demande">Offre : {offre.libelle}</p> : null}
          {plats.length > 0 ? (
            <div className="reservation-precommande">
              <p className="reservation-precommande-titre">Vos plats</p>
              <ul>
                {plats.map((l) => {
                  const plat = carte.find((p) => p.id === l.menuItemId);
                  const options = plat?.options.filter((o) => l.optionIds.includes(o.id)).map((o) => o.nom) ?? [];
                  return (
                    <li key={l.menuItemId}>
                      <span>
                        {l.quantite} × {plat?.nom}
                        {options.length > 0 ? ` (${options.join(", ")})` : ""}
                      </span>
                      <span>{formaterPrixGnf(totalSelection(carte, [l]))}</span>
                    </li>
                  );
                })}
              </ul>
              <p className="reservation-precommande-total">
                Total{offre ? " avant offre" : ""} : {formaterPrixGnf(totalSelection(carte, plats))}, à régler sur place
              </p>
            </div>
          ) : null}
          <p className="reservation-recap-suite">{recap.suite}</p>
          <p className="reservation-recap-note">
            Téléphone : {verdict.demande.telephone}
            {verdict.demande.note ? ` · Note : ${verdict.demande.note}` : ""}
          </p>
        </div>
        {etat.erreur ? <Alert ton={etat.incertain ? "info" : "danger"}>{etat.erreur}</Alert> : null}
        <div className="reservation-actions">
          {etat.incertain ? (
            <Link href="/compte/reservations" className="btn btn-primary">
              Voir mes réservations
            </Link>
          ) : (
            <>
              <Button type="submit" disabled={enCours}>
                {enCours ? "Envoi en cours…" : "Envoyer la demande"}
              </Button>
              <Button type="button" variante="secondary" disabled={enCours} onClick={() => setEtape("saisie")}>
                Modifier
              </Button>
            </>
          )}
        </div>
      </form>
    );
  }

  return (
    <div className="reservation-formulaire" role="group" aria-label="Demande de réservation">
      <div className="reservation-grille">
        <div className={`field${erreurs.jour ? " has-error" : ""}`}>
          <label htmlFor="reservation-jour">Jour</label>
          <select
            id="reservation-jour"
            value={jour}
            onChange={(e) => {
              setJour(e.target.value);
              setHeure("");
              setOffreId("");
            }}
          >
            {jours.map((j) => (
              <option key={j.valeur} value={j.valeur}>
                {j.libelle}
              </option>
            ))}
          </select>
          {erreurs.jour ? <span className="field-error">{erreurs.jour}</span> : null}
        </div>
        <div className={`field${erreurs.heure ? " has-error" : ""}`}>
          <label htmlFor="reservation-heure">Heure</label>
          <select id="reservation-heure" value={heure} onChange={(e) => setHeure(e.target.value)} aria-describedby="reservation-heure-aide">
            <option value="">Choisir…</option>
            {heuresProposees.map((h) => {
              const libres = libresDuJour[h];
              const libelle = libres === undefined ? null : libellePlaces(libres);
              return (
                <option key={h} value={h} disabled={libres !== undefined && !placesSuffisantes(libres, Number(nbPersonnes))}>
                  {libelle ? `${h} · ${libelle}` : h}
                </option>
              );
            })}
          </select>
          {erreurs.heure ? <span className="field-error">{erreurs.heure}</span> : null}
        </div>
      </div>
      <p id="reservation-heure-aide" className="reservation-aide">
        Heure de Conakry. Créneaux toutes les 15 minutes, au moins 30 minutes à l&apos;avance.
      </p>

      {offresDuJour.length > 0 ? (
        <fieldset className="field reservation-offres">
          <legend>Offres de ce jour</legend>
          <label className="reservation-offre">
            <input type="radio" name="reservation-offre" checked={offre === null} onChange={() => setOffreId("")} />
            <span>Sans offre</span>
          </label>
          {offresDuJour.map((o) => (
            <label key={o.id} className="reservation-offre">
              <input
                type="radio"
                name="reservation-offre"
                checked={offre?.id === o.id}
                disabled={!offreUtilisable(o)}
                onChange={() => {
                  setOffreId(o.id);
                  if (heure !== "" && !heuresDansOffre([heure], o).length) setHeure("");
                }}
              />
              <span>
                <strong>{o.libelle}</strong>
                <span className="reservation-offre-detail">
                  {resumeOffreDuJour(o)}
                  {o.personnesMin > 1 ? ` · dès ${o.personnesMin} personnes` : ""}
                </span>
              </span>
            </label>
          ))}
          <p className="reservation-aide">L&apos;offre est appliquée sur place par le restaurant, pour une table réservée dans sa plage horaire.</p>
        </fieldset>
      ) : null}

      <div className={`field${erreurs.nbPersonnes ? " has-error" : ""}`}>
        <label htmlFor="reservation-personnes">Nombre de personnes</label>
        <select id="reservation-personnes" value={nbPersonnes} onChange={(e) => setNbPersonnes(e.target.value)}>
          {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
            <option key={n} value={String(n)}>
              {n}
            </option>
          ))}
        </select>
        {erreurs.nbPersonnes ? <span className="field-error">{erreurs.nbPersonnes}</span> : null}
      </div>

      {carte.length > 0 ? <ChoixPlats ouvertAuDepart={platsDepuisMenu} carte={carte} selection={plats} onChange={setPlats} /> : null}

      <div className={`field${erreurs.nom ? " has-error" : ""}`}>
        <label htmlFor="reservation-nom">Nom pour la réservation</label>
        <input id="reservation-nom" value={nom} onChange={(e) => setNom(e.target.value)} maxLength={60} autoComplete="name" />
        {erreurs.nom ? <span className="field-error">{erreurs.nom}</span> : null}
      </div>

      <div className={`field${erreurs.telephone ? " has-error" : ""}`}>
        <label htmlFor="reservation-telephone">Téléphone</label>
        <input id="reservation-telephone" type="tel" inputMode="tel" value={telephone} onChange={(e) => setTelephone(e.target.value)} placeholder="620 00 00 00" autoComplete="tel" />
        {erreurs.telephone ? <span className="field-error">{erreurs.telephone}</span> : null}
      </div>

      <div className={`field${erreurs.note ? " has-error" : ""}`}>
        <label htmlFor="reservation-note">Note pour le restaurant (facultatif)</label>
        <textarea id="reservation-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} rows={3} />
        {erreurs.note ? <span className="field-error">{erreurs.note}</span> : null}
      </div>

      {erreurs.formulaire ? <Alert ton="danger">{erreurs.formulaire}</Alert> : null}
      {etat.erreur && !etat.incertain ? <Alert ton="danger">{etat.erreur}</Alert> : null}
      <div className="reservation-actions">
        <Button type="button" onClick={continuer}>
          Vérifier ma demande
        </Button>
      </div>
    </div>
  );
}
