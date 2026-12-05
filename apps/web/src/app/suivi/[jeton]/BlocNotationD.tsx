"use client";

import { useCallback, useState, useTransition } from "react";
import Star from "lucide-react/icons/star";
import { noterCommandeAction } from "@/lib/notation/actions";
import { COMMENTAIRE_MAX, ETIQUETTES, type ReponsePortion, type ReponsePrix } from "@/lib/notation/regles";
import type { AvisExistant } from "@/lib/notation/service";
import { Alerte } from "@/takeit/composants";

interface Props {
  /** Absent sur `/suivi` : le lien reste dans le cookie, jamais dans la page. */
  jeton?: string;
  restaurantNom: string;
  restaurant: AvisExistant | null;
  livreur: { nom: string; avis: AvisExistant | null } | null;
  /** Les réponses sur la portion et le prix peuvent être enregistrées : sinon les deux questions ne sont pas posées. */
  questionsDisponibles: boolean;
}

/** Cinq étoiles en boutons radio natifs (clavier : flèches), au trait ; le choix est écrit en mots à côté. */
function Etoiles({ nom, id, valeur, onChange, desactive }: { nom: string; id: string; valeur: number; onChange: (n: number) => void; desactive: boolean }) {
  return (
    <fieldset className="sf-etoiles" disabled={desactive}>
      <legend className="ti-masque">{nom}</legend>
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n} className="sf-etoile" data-pleine={n <= valeur || undefined}>
          <input type="radio" name={id} value={n} checked={valeur === n} onChange={() => onChange(n)} />
          <Star size={32} aria-hidden="true" />
          <span className="ti-masque">{n} sur 5</span>
        </label>
      ))}
      <span className="sf-etoiles__mots" aria-hidden="true">{valeur ? `${valeur} sur 5` : "Pas encore de note"}</span>
    </fieldset>
  );
}

function Choix<T extends string>({ question, id, options, valeur, onChange, desactive }: { question: string; id: string; options: { v: T; libelle: string }[]; valeur: T | null; onChange: (v: T) => void; desactive: boolean }) {
  return (
    <fieldset className="sf-reserver__groupe" disabled={desactive}>
      <legend className="sf-question">{question}</legend>
      <div className="sf-choix-ligne">
        {options.map((o) => (
          <label key={o.v} className="sf-puce-radio">
            <input type="radio" name={id} value={o.v} checked={valeur === o.v} onChange={() => onChange(o.v)} />
            <span>{o.libelle}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function basculer(liste: string[], cle: string): string[] {
  return liste.includes(cle) ? liste.filter((x) => x !== cle) : liste.length >= 5 ? liste : [...liste, cle];
}

/**
 * Notation après une commande terminée, au nouveau design (lot C5d, maquette D écran 39) : les étoiles, puis deux questions sur le repas
 * (portion conforme, prix affiché payé). Étiquettes et commentaire restent proposés, repliés. Même action serveur que l'ancien bloc.
 */
export function BlocNotationD({ jeton, restaurantNom, restaurant, livreur, questionsDisponibles }: Props) {
  const verrouille = restaurant !== null && !restaurant.modifiable;
  const [note, setNote] = useState(restaurant?.note ?? 0);
  const [portion, setPortion] = useState<ReponsePortion | null>(restaurant?.questions?.portion ?? null);
  const [prix, setPrix] = useState<ReponsePrix | null>(restaurant?.questions?.prix ?? null);
  const [etiquettes, setEtiquettes] = useState<string[]>(restaurant?.etiquettes ?? []);
  const [commentaire, setCommentaire] = useState(restaurant?.commentaire ?? "");
  const [noteLivreur, setNoteLivreur] = useState(livreur?.avis?.note ?? 0);
  const [etiqLivreur, setEtiqLivreur] = useState<string[]>(livreur?.avis?.etiquettes ?? []);
  // Ouverture du panneau des détails fixée au chargement, puis laissée au client (jamais refermée pendant la saisie).
  const [detailsOuverts, setDetailsOuverts] = useState((restaurant?.etiquettes?.length ?? 0) > 0 || Boolean(restaurant?.commentaire) || (livreur?.avis?.etiquettes?.length ?? 0) > 0);
  const [enregistre, setEnregistre] = useState(restaurant !== null);
  const focaliser = useCallback((el: HTMLElement | null) => el?.focus(), []);
  const [message, setMessage] = useState<{ ton: "succes" | "danger"; texte: string } | null>(null);
  const [plusTard, setPlusTard] = useState(false);
  const [enCours, demarrer] = useTransition();

  if (plusTard) {
    return <p ref={focaliser} tabIndex={-1} className="ti-petit ti-doux" role="status">Vous pourrez noter {restaurantNom} plus tard depuis «&nbsp;Mes commandes&nbsp;», pendant 14 jours après la commande.</p>;
  }

  function envoyer() {
    if (note === 0) {
      setMessage({ ton: "danger", texte: `Choisissez une note de 1 à 5 pour ${restaurantNom}.` });
      return;
    }
    demarrer(async () => {
      const r = await noterCommandeAction(jeton, {
        restaurant: { note, etiquettes, commentaire },
        livreur: livreur && noteLivreur > 0 ? { note: noteLivreur, etiquettes: etiqLivreur } : null,
        ...(questionsDisponibles ? { questions: { portion, prix } } : {}),
      });
      if (r.ok) setEnregistre(true);
      setMessage(r.ok ? { ton: "succes", texte: "Merci, votre avis est enregistré. Il reste modifiable jusqu'à 24 h après votre premier envoi." } : { ton: "danger", texte: r.erreur });
    });
  }

  return (
    <section className="sf-notation" aria-labelledby="notation-titre">
      <h2 id="notation-titre" className="ti-t2">{enregistre ? "Votre avis" : "Comment était votre repas ?"}</h2>
      {verrouille ? <p className="ti-petit ti-doux">Votre avis est enregistré. Il n&apos;est plus modifiable.</p> : <p className="ti-petit ti-doux">{questionsDisponibles ? `Une note sur ${restaurantNom}, puis deux questions rapides sur la portion et le prix.` : `Une note sur ${restaurantNom}.`}</p>}

      <div className="sf-reserver__groupe">
        <p className="sf-question">Note</p>
        <Etoiles nom={`Note pour ${restaurantNom}, de 1 à 5`} id="note-etablissement" valeur={note} onChange={setNote} desactive={verrouille} />
      </div>
      {questionsDisponibles ? (
        <>
          <Choix question={"La portion était-elle conforme ?"} id="portion" valeur={portion} onChange={setPortion} desactive={verrouille}
            options={[{ v: "oui", libelle: "Oui" }, { v: "non", libelle: "Non" }, { v: "ne_sait_pas", libelle: "Je ne sais pas" }]} />
          <Choix question={"Avez-vous payé le prix affiché ?"} id="prix" valeur={prix} onChange={setPrix} desactive={verrouille}
            options={[{ v: "oui", libelle: "Oui" }, { v: "non", libelle: "Non" }]} />
        </>
      ) : null}

      <details className="sf-reserver__coordonnees" open={detailsOuverts} onToggle={(e) => setDetailsOuverts((e.currentTarget as HTMLDetailsElement).open)}>
        <summary>Ajouter un détail ou un commentaire</summary>
        <fieldset className="sf-reserver__groupe" disabled={verrouille}>
          <legend className="ti-masque">Ce qui vous a plu ou déplu</legend>
          <div className="sf-choix-ligne">
            {ETIQUETTES.restaurant.map((e) => (
              <button key={e.cle} type="button" className="sf-puce" data-actif={etiquettes.includes(e.cle) || undefined} aria-pressed={etiquettes.includes(e.cle)} onClick={() => setEtiquettes((l) => basculer(l, e.cle))}>{e.libelle}</button>
            ))}
          </div>
        </fieldset>
        <div className="ti-champ">
          <label htmlFor="notation-commentaire">Commentaire public, facultatif</label>
          <textarea id="notation-commentaire" className="ti-saisie" rows={3} maxLength={COMMENTAIRE_MAX} value={commentaire} onChange={(e) => setCommentaire(e.target.value)} disabled={verrouille} aria-describedby="notation-commentaire-aide" />
          <p id="notation-commentaire-aide" className="ti-aide">Publié avec votre prénom. L&apos;équipe peut le masquer s&apos;il est signalé.</p>
        </div>
      </details>

      {livreur ? (
        <div className="sf-reserver__groupe">
          <p className="sf-question">Votre livreur, {livreur.nom}</p>
          <Etoiles nom={`Note pour le livreur ${livreur.nom}, de 1 à 5`} id="note-livreur" valeur={noteLivreur} onChange={setNoteLivreur} desactive={verrouille} />
          <fieldset className="sf-reserver__groupe" disabled={verrouille}>
            <legend className="ti-masque">Ce qui vous a plu ou déplu chez le livreur</legend>
            <div className="sf-choix-ligne">
              {ETIQUETTES.livreur.map((e) => (
                <button key={e.cle} type="button" className="sf-puce" data-actif={etiqLivreur.includes(e.cle) || undefined} aria-pressed={etiqLivreur.includes(e.cle)} onClick={() => setEtiqLivreur((l) => basculer(l, e.cle))}>{e.libelle}</button>
              ))}
            </div>
          </fieldset>
          <p className="ti-petit ti-doux">Cette note reste privée.</p>
        </div>
      ) : null}

      {message ? <Alerte type={message.ton} titre={message.ton === "succes" ? "Avis enregistré" : "Avis non enregistré"}>{message.texte}</Alerte> : null}
      {verrouille ? null : (
        <div className="sf-commande__actions">
          <button type="button" className="ti-btn ti-btn--principal" onClick={envoyer} disabled={enCours}>{enCours ? "Envoi…" : enregistre ? "Modifier mon avis" : "Envoyer mon avis"}</button>
          {enregistre ? null : <button type="button" className="ti-btn ti-btn--secondaire" onClick={() => setPlusTard(true)} disabled={enCours}>Plus tard</button>}
        </div>
      )}
    </section>
  );
}
