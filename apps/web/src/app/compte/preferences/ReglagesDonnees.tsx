"use client";

import { useActionState, useRef, useState } from "react";
import Link from "next/link";
import { effacerHistoriqueAction, enregistrerDonneesAction, type EtatDonnees } from "@/lib/suivi/actions";
import { Alert, Button } from "@/components/ui";

const etatInitial: EtatDonnees = {};

export function ReglagesDonnees({ activite, offres }: { activite: boolean; offres: boolean }) {
  const [etat, action, enCours] = useActionState(enregistrerDonneesAction, etatInitial);
  const [effacement, setEffacement] = useState<EtatDonnees>({});
  const fenetre = useRef<HTMLDialogElement>(null);

  return (
    <>
      <h2>Mes données</h2>
      <form action={action} className="espace-formulaire">
        <div className="field">
          <label className="compte-choix">
            <input type="checkbox" name="activite" defaultChecked={activite} /> Propositions selon mon activité
          </label>
          <p className="aide-champ">Plats consultés, recherches, panier, budget choisi, heure et quartier. Gardé 90 jours.</p>
        </div>
        <div className="field">
          <label className="compte-choix">
            <input type="checkbox" name="offres" defaultChecked={offres} /> Recevoir les offres
          </label>
          <p className="aide-champ">Messages commerciaux de Speedfood. Aucun n&apos;est envoyé pour le moment.</p>
        </div>
        {etat.erreur ? <Alert ton="danger">{etat.erreur}</Alert> : null}
        {etat.succes ? <Alert ton="succes">{etat.succes}</Alert> : null}
        <Button type="submit" disabled={enCours}>{enCours ? "Enregistrement…" : "Enregistrer"}</Button>
      </form>
      {effacement.erreur ? <Alert ton="danger">{effacement.erreur}</Alert> : null}
      {effacement.succes ? <Alert ton="succes">{effacement.succes}</Alert> : null}
      <p>
        <Button type="button" variante="secondary" onClick={() => fenetre.current?.showModal()}>Effacer mon historique</Button>
      </p>
      <p><Link href="/confidentialite#conf-suggestions">Quelles données ?</Link></p>
      <dialog ref={fenetre} aria-labelledby="effacer-titre">
        <h3 id="effacer-titre">Effacer mon historique ?</h3>
        <p>Votre activité enregistrée est supprimée et vos commandes passées ne servent plus aux suggestions. Vos commandes restent dans « Mes commandes ». Cette action est définitive.</p>
        <Button type="button" onClick={async () => { fenetre.current?.close(); setEffacement(await effacerHistoriqueAction()); }}>Effacer</Button>{" "}
        <Button type="button" variante="secondary" onClick={() => fenetre.current?.close()}>Annuler</Button>
      </dialog>
    </>
  );
}
