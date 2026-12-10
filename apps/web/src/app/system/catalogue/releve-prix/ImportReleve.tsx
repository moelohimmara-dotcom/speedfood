"use client";

import { useRef, useState } from "react";
import { apercuImportReleveAction, appliquerImportReleveAction, type EtatImportReleve } from "@/lib/system-admin/releve-prix-actions";
import { Alert, Button } from "@/components/ui";
import { Pastille } from "@/components/admin/blocs";

const gnf = (n: number) => `${n.toLocaleString("fr-FR")} GNF`;

export function ImportReleve() {
  const formulaire = useRef<HTMLFormElement>(null);
  const [etat, setEtat] = useState<EtatImportReleve>({});
  const [enCours, setEnCours] = useState(false);
  const [confirme, setConfirme] = useState(false);
  const apercu = etat.apercu;
  const pret = apercu !== undefined && apercu.erreurs.length === 0 && apercu.prix > 0 && (apercu.signales === 0 || confirme);

  async function lancer(action: typeof apercuImportReleveAction) {
    if (!formulaire.current) return;
    const donnees = new FormData(formulaire.current);
    if (confirme) donnees.set("ecarts_confirmes", "oui");
    setEnCours(true);
    try { setEtat(await action({}, donnees)); } finally { setEnCours(false); }
  }

  return (
    <form ref={formulaire} onSubmit={(e) => e.preventDefault()}>
      <p>
        <input type="file" name="fichier" accept=".csv,text/csv" aria-label="Tableau rempli (CSV)" onChange={() => { setEtat({}); setConfirme(false); }} />{" "}
        <Button type="button" variante="secondary" disabled={enCours} onClick={() => void lancer(apercuImportReleveAction)}>{enCours ? "Vérification…" : "Vérifier le fichier"}</Button>
      </p>
      {etat.succes ? <Alert ton="succes">{etat.succes}</Alert> : null}
      {etat.erreur ? <Alert ton="danger">{etat.erreur}</Alert> : null}
      {apercu ? (
        <>
          <p>
            {apercu.prix} prix relevé{apercu.prix > 1 ? "s" : ""} pour {apercu.restaurants} restaurant{apercu.restaurants > 1 ? "s" : ""} : {apercu.modifies} modifié{apercu.modifies > 1 ? "s" : ""}, {apercu.prix - apercu.modifies} confirmé{apercu.prix - apercu.modifies > 1 ? "s" : ""} à l&apos;identique.
          </p>
          {apercu.erreurs.length > 0 ? (
            <Alert ton="danger">
              <strong>Rien ne sera enregistré tant que le fichier contient des erreurs ({apercu.erreurs.length}) :</strong>
              <ul>{apercu.erreurs.slice(0, 20).map((e, i) => <li key={i}>{e}</li>)}</ul>
              {apercu.erreurs.length > 20 ? <p>… et {apercu.erreurs.length - 20} autres.</p> : null}
            </Alert>
          ) : null}
          {apercu.lignes.length > 0 ? (
            <div className="ad-table-cadre">
              <table className="ad-table">
                <caption className="sr-only">Prix qui changent</caption>
                <thead><tr><th scope="col">Restaurant</th><th scope="col">Plat</th><th scope="col">Ancien prix</th><th scope="col">Nouveau prix</th><th scope="col">Écart</th></tr></thead>
                <tbody>
                  {apercu.lignes.map((l, i) => (
                    <tr key={i}>
                      <td className="ad-secondaire" data-label="Restaurant">{l.restaurant}</td>
                      <td className="ad-cellule-principale" data-label="Plat">{l.plat}</td>
                      <td className="ad-secondaire" data-label="Ancien prix">{gnf(l.ancien)}</td>
                      <td data-label="Nouveau prix">{gnf(l.nouveau)}</td>
                      <td data-label="Écart">{l.signale ? <Pastille ton="danger">{l.ecart === null ? "à vérifier" : `${l.ecart > 0 ? "+" : ""}${l.ecart} %`}</Pastille> : `${l.ecart !== null && l.ecart > 0 ? "+" : ""}${l.ecart} %`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {apercu.modifies > apercu.lignes.length ? <p className="ad-aide-champ">Affichage limité aux {apercu.lignes.length} écarts les plus forts.</p> : null}
          {apercu.signales > 0 ? (
            <p>
              <label>
                <input type="checkbox" checked={confirme} onChange={(e) => setConfirme(e.target.checked)} /> J&apos;ai vérifié les {apercu.signales} écart{apercu.signales > 1 ? "s" : ""} supérieur{apercu.signales > 1 ? "s" : ""} à 50 % et je veux les enregistrer.
              </label>
            </p>
          ) : null}
          <p><Button type="button" disabled={enCours || !pret} onClick={() => void lancer(appliquerImportReleveAction)}>{enCours ? "Enregistrement…" : "Enregistrer les prix du fichier"}</Button></p>
        </>
      ) : null}
    </form>
  );
}
