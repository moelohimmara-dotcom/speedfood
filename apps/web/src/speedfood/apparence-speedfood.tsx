"use client";
import { useEffect, useState } from "react";
import { themes, type NomTheme } from "@speedfood/shared/takeit/design";
import { CLE_THEME, lireChoixTheme, themeEffectif, type ModeTheme } from "@/lib/site/theme";

const CHOIX: { id: ModeTheme; libelle: string; detail?: string }[] = [
  { id: "clair", libelle: "Clair" },
  { id: "sombre", libelle: "Sombre" },
  { id: "systeme", libelle: "Automatique", detail: "Suit le réglage de l'appareil" },
];

const sombreAppareil = () => window.matchMedia("(prefers-color-scheme: dark)").matches;

function appliquer(mode: ModeTheme) {
  const racine = document.documentElement;
  racine.dataset.theme = themeEffectif({ mode, accent: "" }, sombreAppareil());
  delete racine.dataset.accent;
}

function Apercu({ theme, legende }: { theme: NomTheme; legende: string }) {
  const t = themes[theme];
  return (
    <div>
      <div className="sf-apercu" style={{ background: t.page.fond, color: t.page.texte, borderColor: t.bordure }}>
        <b>Combien ça coûte&nbsp;?</b>
        <span className="sf-apercu__bouton" style={{ background: t.action.fond, color: t.action.texte }}>Comparer</span>
      </div>
      <p className="sf-apercu__legende">{legende}</p>
    </div>
  );
}

/** Paramètres, Apparence (lot L6) : Clair, Sombre ou Automatique, gardé sur l'appareil et appliqué tout de suite. */
export function ApparenceSpeedfood() {
  const [mode, setMode] = useState<ModeTheme | null>(null);

  useEffect(() => {
    const lu = lireChoixTheme(window.localStorage).mode;
    // Lecture du stockage au montage seulement (indisponible au rendu serveur). « Personnalisé » (ancien design) s'affiche en clair.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMode(lu === "personnalise" ? "clair" : lu);
  }, []);

  // Automatique : un changement de l'appareil pendant la visite est suivi sans recharger.
  useEffect(() => {
    if (mode !== "systeme") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const suivre = () => appliquer("systeme");
    media.addEventListener("change", suivre);
    return () => media.removeEventListener("change", suivre);
  }, [mode]);

  const choisir = (m: ModeTheme) => {
    setMode(m);
    appliquer(m);
    try { window.localStorage.setItem(CLE_THEME, m); } catch { /* stockage refusé : le thème reste pour cette visite */ }
  };

  return (
    <>
      <h1 className="ti-t1">Apparence</h1>
      <section className="sf-section" aria-labelledby="sf-apercu-titre">
        <h2 id="sf-apercu-titre" className="ti-t3">Aperçu</h2>
        <div className="sf-apercus" aria-hidden="true">
          <Apercu theme="clair" legende="Clair" />
          <Apercu theme="sombre" legende="Sombre" />
        </div>
      </section>
      <fieldset className="sf-faits sf-choix">
        <legend className="ti-t3">Thème</legend>
        {CHOIX.map((c) => (
          <label key={c.id} className="sf-choix__option">
            <span><span className="sf-choix__libelle">{c.libelle}</span>{c.detail && <small>{c.detail}</small>}</span>
            <input type="radio" name="theme" value={c.id} checked={mode === c.id} disabled={mode === null} onChange={() => choisir(c.id)} />
          </label>
        ))}
      </fieldset>
      <p className="ti-petit ti-doux">Le choix est gardé sur cet appareil seulement.</p>
    </>
  );
}
