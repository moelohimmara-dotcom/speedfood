"use client";

import Link from "next/link";
import { useActionState, useMemo, useRef, useState, type FormEvent } from "react";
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
  const formulaire = useRef<HTMLFormElement>(null);

  if (jours.length === 0) return <Alerte type="info" titre="Aucun créneau pour le moment">Réessayez un peu plus tard.</Alerte>;

  function verifier(e: FormEvent<HTMLFormElement>) {
    const verdict = validerFormulaireReservation({ restaurantId, jour, heure, nbPersonnes: String(nb), nom, telephone, note }, maintenant, max);
    if (!verdict.ok) {
      e.preventDefault();
      setErreurs(verdict.erreurs);
      if (verdict.erreurs.nom || verdict.erreurs.telephone) setCoordonneesOuvertes(true);
      // Le refus doit se voir et s'entendre : le focus va au premier champ en erreur, dans l'ordre de la page.
      const premier = (["jour", "nbPersonnes", "heure", "note", "nom", "telephone"] as const).find((c) => verdict.erreurs[c]);
      const cible: Record<string, string[]> = { jour: ['input[name="jour"]:checked', 'input[name="jour"]'], nbPersonnes: ["#reserver-moins"], heure: ['input[name="heure"]'], note: ["#reserver-note"], nom: ["#reserver-nom"], telephone: ["#reserver-telephone"] };
      const qs = (sel: string) => formulaire.current?.querySelector<HTMLElement>(sel) ?? null;
      if (premier) requestAnimationFrame(() => cible[premier].map(qs).find(Boolean)?.focus());
      return;
    }
    setErreurs({});
  }

  const personnes = `${nb} ${nb > 1 ? "personnes" : "personne"}`;
  const erreurServeur = etat.erreur && !etat.incertain ? etat.erreur : null;

  return (
    <form ref={formulaire} action={action} onSubmit={verifier} className="sf-reserver" noValidate>
      <input type="hidden" name="restaurantId" value={restaurantId} />
      <input type="hidden" name="nbPersonnes" value={String(nb)} />

      <fieldset className="sf-reserver__groupe">
        <legend className="ti-t3">Jour</legend>
        <div className="sf-rangee sf-choix-puces">
          {jours.map((j) => (
            <label key={j.valeur} className="sf-puce-radio">
              <input type="radio" name="jour" value={j.valeur} checked={jour === j.valeur} onChange={() => { setJour(j.valeur); setHeure(""); }} aria-describedby={erreurs.jour ? "reserver-jour-erreur" : undefined} />
              <span aria-hidden="true">{jourCourt(j.valeur)}</span>
              <span className="ti-masque">{formaterJour(j.valeur)}</span>
            </label>
          ))}
        </div>
        {erreurs.jour ? <p id="reserver-jour-erreur" className="sf-erreur">{erreurs.jour}</p> : null}
      </fieldset>

      <div className="sf-reserver__groupe" role="group" aria-labelledby="reserver-personnes">
        <p id="reserver-personnes" className="ti-t3">Personnes</p>
        <div className="sf-compteur">
          {/* aria-disabled (et non disabled) aux bornes : le focus reste sur le bouton. */}
          <button id="reserver-moins" type="button" className="sf-compteur__bouton" onClick={() => setNb((n) => Math.max(1, n - 1))} aria-disabled={nb <= 1} aria-label="Une personne de moins" aria-describedby={erreurs.nbPersonnes ? "reserver-personnes-erreur" : undefined}><Minus size={20} aria-hidden="true" /></button>
          <output className="sf-compteur__valeur" aria-live="polite">{personnes}</output>
          <button type="button" className="sf-compteur__bouton" onClick={() => setNb((n) => Math.min(max, n + 1))} aria-disabled={nb >= max} aria-label="Une personne de plus"><Plus size={20} aria-hidden="true" /></button>
        </div>
        {erreurs.nbPersonnes ? <p id="reserver-personnes-erreur" className="sf-erreur">{erreurs.nbPersonnes}</p> : null}
      </div>

      <fieldset className="sf-reserver__groupe">
        <legend className="ti-t3">Heure</legend>
        <p className="ti-petit ti-doux">Heure de Conakry, au moins 30 minutes à l&apos;avance.</p>
        {parMoment.map(([moment, liste]) => (
          <div key={moment} className="sf-reserver__moment" role="group" aria-labelledby={`reserver-moment-${moment}`.replace(/[^a-z-]/gi, "")}>
            <p id={`reserver-moment-${moment}`.replace(/[^a-z-]/gi, "")} className="ti-petit ti-doux">{moment}</p>
            <div className="sf-choix-grille">
              {liste.map((h) => (
                <label key={h} className="sf-puce-radio">
                  <input type="radio" name="heure" value={h} checked={heure === h} onChange={() => setHeure(h)} aria-describedby={erreurs.heure ? "reserver-heure-erreur" : undefined} />
                  <span>{heureCreneauEnMots(h)}</span>
                </label>
              ))}
            </div>
          </div>
        ))}
        {erreurs.heure ? <p id="reserver-heure-erreur" className="sf-erreur">{erreurs.heure}</p> : null}
      </fieldset>

      <div className="ti-champ">
        <label htmlFor="reserver-note">Un mot pour l&apos;établissement, facultatif</label>
        <textarea id="reserver-note" name="note" className="ti-saisie" rows={3} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} aria-invalid={erreurs.note ? true : undefined} aria-describedby={erreurs.note ? "reserver-note-erreur" : undefined} />
        {erreurs.note ? <p id="reserver-note-erreur" className="ti-erreur">{erreurs.note}</p> : null}
      </div>

      <details className="sf-reserver__coordonnees" open={coordonneesOuvertes} onToggle={(e) => setCoordonneesOuvertes((e.currentTarget as HTMLDetailsElement).open)}>
        <summary>Au nom de {nom.trim() || "…"}{telephone.trim() ? `, ${telephone.trim()}` : ""}</summary>
        <div className="ti-champ">
          <label htmlFor="reserver-nom">Nom pour la réservation</label>
          <input id="reserver-nom" name="nom" className="ti-saisie" value={nom} onChange={(e) => setNom(e.target.value)} maxLength={60} autoComplete="name" aria-invalid={erreurs.nom ? true : undefined} aria-describedby={erreurs.nom ? "reserver-nom-erreur" : undefined} />
          {erreurs.nom ? <p id="reserver-nom-erreur" className="ti-erreur">{erreurs.nom}</p> : null}
        </div>
        <div className="ti-champ">
          <label htmlFor="reserver-telephone">Téléphone</label>
          <input id="reserver-telephone" name="telephone" type="tel" inputMode="tel" className="ti-saisie" value={telephone} onChange={(e) => setTelephone(e.target.value)} placeholder="620 00 00 00" autoComplete="tel" aria-invalid={erreurs.telephone ? true : undefined} aria-describedby={erreurs.telephone ? "reserver-telephone-erreur" : undefined} />
          {erreurs.telephone ? <p id="reserver-telephone-erreur" className="ti-erreur">{erreurs.telephone}</p> : null}
        </div>
      </details>

      <div className="sf-reserver__recap">
        <p className="sf-reserver__quand">{jourEnPhrase(jour)}{heure ? `, ${heureCreneauEnMots(heure)}` : ", heure à choisir"}</p>
        <p>{personnes} · {restaurantNom}</p>
        <p className="ti-petit ti-doux">L&apos;établissement doit confirmer votre demande. Aucun paiement n&apos;est demandé pour réserver.</p>
      </div>

      {Object.keys(erreurs).length > 0 ? <Alerte type="danger" titre="Demande incomplète">{erreurs.formulaire ?? "Vérifiez les champs signalés plus haut."}</Alerte> : null}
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
