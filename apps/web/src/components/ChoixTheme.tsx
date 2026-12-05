"use client";

import { useEffect, useRef, useState } from "react";
import Sun from "lucide-react/icons/sun";
import Moon from "lucide-react/icons/moon";
import Monitor from "lucide-react/icons/monitor";
import Palette from "lucide-react/icons/palette";
import { ACCENTS_THEME, CHOIX_DEFAUT, CLE_ACCENT, CLE_THEME, lireChoixTheme, MODES_THEME, themeEffectif, type ChoixTheme, type ModeTheme } from "@/lib/site/theme";

const ICONES = { clair: Sun, sombre: Moon, systeme: Monitor, personnalise: Palette } as const;

/** Applique un choix à la racine, sans écrire le stockage : c'est l'aperçu. */
function appliquer(choix: ChoixTheme) {
  const sombre = typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const racine = document.documentElement;
  racine.dataset.theme = themeEffectif(choix, sombre);
  if (choix.mode === "personnalise" && choix.accent) racine.dataset.accent = choix.accent;
  else delete racine.dataset.accent;
}

/**
 * Choix du thème dans l'en-tête : Clair, Sombre, Système, Personnalisé (avec accent).
 * L'aperçu est immédiat ; « Appliquer » garde le choix sur l'appareil, « Annuler » revient au choix
 * gardé, « Réinitialiser » revient au mode Système. Changer de thème ne recharge ni ne remonte rien.
 */
export function ChoixTheme() {
  const [ouvert, setOuvert] = useState(false);
  const [applique, setApplique] = useState<ChoixTheme>(CHOIX_DEFAUT);
  const [brouillon, setBrouillon] = useState<ChoixTheme>(CHOIX_DEFAUT);
  const boite = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const lu = lireChoixTheme(window.localStorage);
    // Lecture du stockage au montage seulement (indisponible au rendu serveur).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setApplique(lu);
    setBrouillon(lu);
  }, []);

  useEffect(() => {
    if (!ouvert) return;
    const fermerDehors = (e: PointerEvent) => { if (boite.current && !boite.current.contains(e.target as Node)) { setOuvert(false); appliquer(applique); setBrouillon(applique); } };
    const echap = (e: KeyboardEvent) => { if (e.key === "Escape") { setOuvert(false); appliquer(applique); setBrouillon(applique); } };
    document.addEventListener("pointerdown", fermerDehors);
    document.addEventListener("keydown", echap);
    return () => { document.removeEventListener("pointerdown", fermerDehors); document.removeEventListener("keydown", echap); };
  }, [ouvert, applique]);

  // Mode Système vivant : un basculement de l'appareil pendant la visite est suivi sans recharger.
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const suivre = () => appliquer(applique);
    media.addEventListener("change", suivre);
    return () => media.removeEventListener("change", suivre);
  }, [applique]);

  const changer = (nouveau: ChoixTheme) => { setBrouillon(nouveau); appliquer(nouveau); };
  const valider = () => {
    try {
      window.localStorage.setItem(CLE_THEME, brouillon.mode);
      window.localStorage.setItem(CLE_ACCENT, brouillon.accent);
    } catch { /* stockage refusé : le thème reste pour cette visite */ }
    setApplique(brouillon);
    setOuvert(false);
  };
  const annuler = () => { appliquer(applique); setBrouillon(applique); setOuvert(false); };
  const reinitialiser = () => changer(CHOIX_DEFAUT);

  const Icone = ICONES[applique.mode] ?? Monitor;
  const libelle = `Thème : ${MODES_THEME.find((m) => m.id === applique.mode)?.libelle ?? "Système"}`;

  return (
    <div ref={boite} className="theme-choix">
      <button type="button" className="pub-icone-bouton" aria-label={libelle} title={libelle} aria-expanded={ouvert} aria-haspopup="dialog" onClick={() => { if (ouvert) annuler(); else setOuvert(true); }}>
        <Icone size={20} strokeWidth={2} aria-hidden="true" />
      </button>
      {ouvert && (
        <div role="dialog" aria-label="Choisir le thème d'affichage" className="theme-panneau">
          <div role="group" aria-label="Mode de thème" className="theme-modes">
            {MODES_THEME.map((m) => (
              <button key={m.id} type="button" aria-pressed={brouillon.mode === m.id} className={brouillon.mode === m.id ? "theme-mode actif" : "theme-mode"} onClick={() => changer({ ...brouillon, mode: m.id as ModeTheme })}>
                {m.libelle}
              </button>
            ))}
          </div>
          {brouillon.mode === "personnalise" && (
            <div role="group" aria-label="Accent personnalisé" className="theme-accents">
              {ACCENTS_THEME.map((a) => (
                <button key={a.id || "defaut"} type="button" aria-pressed={brouillon.accent === a.id} className={brouillon.accent === a.id ? "theme-accent actif" : "theme-accent"} data-accent-apercu={a.id || "defaut"} onClick={() => changer({ ...brouillon, accent: a.id })}>
                  {a.libelle}
                </button>
              ))}
            </div>
          )}
          <div className="theme-actions">
            <button type="button" className="btn btn-primary btn-compact" onClick={valider}>Appliquer</button>
            <button type="button" className="btn btn-secondary btn-compact" onClick={annuler}>Annuler</button>
            <button type="button" className="btn btn-secondary btn-compact" onClick={reinitialiser}>Réinitialiser</button>
          </div>
        </div>
      )}
    </div>
  );
}
