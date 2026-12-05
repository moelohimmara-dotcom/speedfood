"use client";

import Link from "next/link";
import { useActionState, useMemo, useState, type FormEvent } from "react";
import Minus from "lucide-react/icons/minus";
import Plus from "lucide-react/icons/plus";
import { creerReservationAction, type EtatReservation } from "@/lib/reservation/actions";
import { creneauxDuJour, formaterJour, heureCreneauEnMots, jourCourt, jourEnPhrase, joursReservables, momentCreneau } from "@/lib/reservation/creneaux";
import { nombrePersonnesMaximum, validerFormulaireReservation, type ChampReservation } from "@/lib/reservation/formulaire";
import { Alerte } from "@/takeit/composants";

const etatInitial: EtatReservation = {};

interface Props {
  restaurantId: string;
  restaurantNom: string;
  nbPersonnesMax: number;
  /** Instant donné par le SERVEUR : jours et créneaux se calculent à partir de lui, en UTC (heure de Conakry). */
  maintenantIso: string;
  nomInitial: string;
  telephoneInitial: string;
}

/**
 * « Réserver une table » au nouveau design (lot C5c, compléments écran 4) : jour, personnes, créneau, un mot facultatif, puis un récapitulatif
 * vivant et un seul envoi. Mêmes règles et même action serveur que l'ancien formulaire (le serveur revérifie tout). Jours et heures sont de
 * vrais boutons radio (clavier, lecteurs d'écran) habillés en puces. Aucun paiement.
 */
export function FormulaireReservationD({ restaurantId, restaurantNom, nbPersonnesMax, maintenantIso, nomInitial, telephoneInitial }: Props) {
  const maintenant = useMemo(() => new Date(maintenantIso), [maintenantIso]);
  const jours = useMemo(() => joursReservables(maintenant), [maintenant]);
  const max = nombrePersonnesMaximum(nbPersonnesMax);

  const [jour, setJour] = useState(jours[0]?.valeur ?? "");
  const [heure, setHeure] = useState("");
  const [nb, setNb] = useState(Math.min(2, max));
  const [nom, setNom] = useState(nomInitial);
  const [telephone, setTelephone] = useState(telephoneInitial);
  const [note, setNote] = useState("");
  const [erreurs, setErreurs] = useState<Partial<Record<ChampReservation, string>>>({});
  const [etat, action, enCours] = useActionState(creerReservationAction, etatInitial);

  const heures = useMemo(() => creneauxDuJour(jour, maintenant), [jour, maintenant]);
  const parMoment = useMemo(() => {
    const groupes = new Map<string, string[]>();
    for (const h of heures) groupes.set(momentCreneau(h), [...(groupes.get(momentCreneau(h)) ?? []), h]);
    return [...groupes.entries()];
  }, [heures]);
  // Le nom et le téléphone du profil sont proposés ; on les ouvre d'office s'ils manquent.
  const [coordonneesOuvertes, setCoordonneesOuvertes] = useState(!nomInitial || !telephoneInitial);

  if (jours.length === 0) return <Alerte type="info" titre="Aucun créneau pour le moment">Réessayez un peu plus tard.</Alerte>;

  function verifier(e: FormEvent<HTMLFormElement>) {
    const verdict = validerFormulaireReservation({ restaurantId, jour, heure, nbPersonnes: String(nb), nom, telephone, note }, maintenant, max);
    if (!verdict.ok) {
      e.preventDefault();
      setErreurs(verdict.erreurs);
      if (verdict.erreurs.nom || verdict.erreurs.telephone) setCoordonneesOuvertes(true);
      return;
    }
    setErreurs({});
  }

  const personnes = `${nb} ${nb > 1 ? "personnes" : "personne"}`;
  const erreurServeur = etat.erreur && !etat.incertain ? etat.erreur : null;

  return (
    <form action={action} onSubmit={verifier} className="sf-reserver" noValidate>
      <input type="hidden" name="restaurantId" value={restaurantId} />
      <input type="hidden" name="nbPersonnes" value={String(nb)} />

      <fieldset className="sf-reserver__groupe">
        <legend className="ti-t3">Jour</legend>
        <div className="sf-rangee sf-choix-puces">
          {jours.map((j) => (
            <label key={j.valeur} className="sf-puce-radio">
              <input type="radio" name="jour" value={j.valeur} checked={jour === j.valeur} onChange={() => { setJour(j.valeur); setHeure(""); }} />
              <span aria-hidden="true">{jourCourt(j.valeur)}</span>
              <span className="ti-masque">{formaterJour(j.valeur)}</span>
            </label>
          ))}
        </div>
        {erreurs.jour ? <p className="sf-erreur">{erreurs.jour}</p> : null}
      </fieldset>

      <div className="sf-reserver__groupe" role="group" aria-labelledby="reserver-personnes">
        <p id="reserver-personnes" className="ti-t3">Personnes</p>
        <div className="sf-compteur">
          <button type="button" className="sf-compteur__bouton" onClick={() => setNb((n) => Math.max(1, n - 1))} disabled={nb <= 1} aria-label="Une personne de moins"><Minus size={20} aria-hidden="true" /></button>
          <output className="sf-compteur__valeur" aria-live="polite">{personnes}</output>
          <button type="button" className="sf-compteur__bouton" onClick={() => setNb((n) => Math.min(max, n + 1))} disabled={nb >= max} aria-label="Une personne de plus"><Plus size={20} aria-hidden="true" /></button>
        </div>
        {erreurs.nbPersonnes ? <p className="sf-erreur">{erreurs.nbPersonnes}</p> : null}
      </div>

      <fieldset className="sf-reserver__groupe">
        <legend className="ti-t3">Heure</legend>
        <p className="ti-petit ti-doux">Heure de Conakry, au moins 30 minutes à l&apos;avance.</p>
        {parMoment.map(([moment, liste]) => (
          <div key={moment} className="sf-reserver__moment">
            <p className="ti-petit ti-doux" aria-hidden="true">{moment}</p>
            <div className="sf-choix-grille">
              {liste.map((h) => (
                <label key={h} className="sf-puce-radio">
                  <input type="radio" name="heure" value={h} checked={heure === h} onChange={() => setHeure(h)} />
                  <span>{heureCreneauEnMots(h)}</span>
                </label>
              ))}
            </div>
          </div>
        ))}
        {erreurs.heure ? <p className="sf-erreur">{erreurs.heure}</p> : null}
      </fieldset>

      <div className="ti-champ">
        <label htmlFor="reserver-note">Un mot pour l&apos;établissement, facultatif</label>
        <textarea id="reserver-note" name="note" className="ti-saisie" rows={3} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} aria-invalid={erreurs.note ? true : undefined} />
        {erreurs.note ? <p className="ti-erreur">{erreurs.note}</p> : null}
      </div>

      <details className="sf-reserver__coordonnees" open={coordonneesOuvertes} onToggle={(e) => setCoordonneesOuvertes((e.currentTarget as HTMLDetailsElement).open)}>
        <summary>Au nom de {nom.trim() || "…"}{telephone.trim() ? `, ${telephone.trim()}` : ""}</summary>
        <div className="ti-champ">
          <label htmlFor="reserver-nom">Nom pour la réservation</label>
          <input id="reserver-nom" name="nom" className="ti-saisie" value={nom} onChange={(e) => setNom(e.target.value)} maxLength={60} autoComplete="name" aria-invalid={erreurs.nom ? true : undefined} />
          {erreurs.nom ? <p className="ti-erreur">{erreurs.nom}</p> : null}
        </div>
        <div className="ti-champ">
          <label htmlFor="reserver-telephone">Téléphone</label>
          <input id="reserver-telephone" name="telephone" type="tel" inputMode="tel" className="ti-saisie" value={telephone} onChange={(e) => setTelephone(e.target.value)} placeholder="620 00 00 00" autoComplete="tel" aria-invalid={erreurs.telephone ? true : undefined} />
          {erreurs.telephone ? <p className="ti-erreur">{erreurs.telephone}</p> : null}
        </div>
      </details>

      <div className="sf-reserver__recap" aria-live="polite">
        <p className="sf-reserver__quand">{jourEnPhrase(jour)}{heure ? `, ${heureCreneauEnMots(heure)}` : ", heure à choisir"}</p>
        <p>{personnes} · {restaurantNom}</p>
        <p className="ti-petit ti-doux">L&apos;établissement confirme votre demande. Aucun paiement n&apos;est demandé pour réserver.</p>
      </div>

      {erreurs.formulaire ? <Alerte type="danger" titre="Demande incomplète">{erreurs.formulaire}</Alerte> : null}
      {erreurServeur ? <Alerte type="danger" titre="Demande non envoyée">{erreurServeur}</Alerte> : null}
      {etat.incertain ? (
        <>
          <Alerte type="info" titre="Envoi incertain">{etat.erreur ?? "Vérifiez vos réservations avant de renvoyer la demande."}</Alerte>
          <Link href="/compte/reservations" className="ti-btn ti-btn--principal ti-btn--large">Voir mes réservations</Link>
        </>
      ) : (
        <button type="submit" className="ti-btn ti-btn--principal ti-btn--large" disabled={enCours}>{enCours ? "Envoi en cours…" : "Envoyer la demande"}</button>
      )}
    </form>
  );
}
