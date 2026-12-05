"use client";

import { useId, useState } from "react";
import { FORMATS_PLATS, formatAvecQuantite, proposerFormat, type FormatPlat } from "@/lib/menu/formats-plats";

/**
 * Format du plat (lot C4b) : portion, demi, entier, familial, pièce, au poids (g) ou en volume (cl). Il sert à comparer les prix
 * entre établissements : un demi-poulet n'est jamais comparé à un poulet entier. Facultatif ; « Deviner d'après le nom » ne fait
 * que proposer, l'établissement confirme. Le champ caché `format_present` dit au serveur que la question a été posée.
 */
export function ChampsFormat({ formatInitial, quantiteInitiale }: { formatInitial: string | null; quantiteInitiale: number | null }) {
  const id = useId();
  const [format, setFormat] = useState<string>(formatInitial ?? "");
  const [quantite, setQuantite] = useState<string>(quantiteInitiale ? String(quantiteInitiale) : "");
  const [message, setMessage] = useState("");
  const choisi = FORMATS_PLATS.find((f) => f.valeur === format);

  function deviner(e: React.MouseEvent<HTMLButtonElement>) {
    const formulaire = e.currentTarget.closest("form");
    const lire = (nom: string) => {
      const champ = formulaire?.elements.namedItem(nom);
      return champ instanceof HTMLInputElement ? champ.value : "";
    };
    const p = proposerFormat(lire("nom"), lire("description"));
    if (!p) {
      setMessage("Rien de sûr d'après le nom : choisissez le format dans la liste.");
      return;
    }
    setFormat(p.format);
    setQuantite(p.quantite ? String(p.quantite) : "");
    setMessage(`Proposé d'après le nom : ${FORMATS_PLATS.find((f) => f.valeur === p.format)?.libelle ?? p.format}. Vérifiez avant d'enregistrer.`);
  }

  return (
    <div className="field">
      <input type="hidden" name="format_present" value="1" />
      <label htmlFor={`${id}-format`}>Format (pour comparer les prix)</label>
      <select id={`${id}-format`} name="format" value={format} aria-describedby={`${id}-format-aide`} onChange={(e) => { setFormat(e.target.value); setQuantite(""); setMessage(""); }}>
        <option value="">Non précisé</option>
        {FORMATS_PLATS.map((f) => (
          <option key={f.valeur} value={f.valeur}>{f.libelle} : {f.aide}</option>
        ))}
      </select>
      {choisi && formatAvecQuantite(choisi.valeur as FormatPlat) ? (
        <div className="field u-mt-s3">
          <label htmlFor={`${id}-quantite`}>{choisi.quantite === "g" ? "Poids (grammes)" : "Volume (centilitres)"}</label>
          <input id={`${id}-quantite`} name="format_quantite" type="number" min={1} max={100000} step={1} inputMode="numeric" required value={quantite} onChange={(e) => setQuantite(e.target.value)} />
        </div>
      ) : null}
      <button type="button" className="btn btn-secondary btn-compact u-mt-s3" onClick={deviner}>Deviner d&apos;après le nom</button>
      <p id={`${id}-format-aide`} className="aide-champ" role="status">{message || "Facultatif. Sans format, le plat reste visible mais n'entre pas dans le prix habituel du quartier."}</p>
    </div>
  );
}
