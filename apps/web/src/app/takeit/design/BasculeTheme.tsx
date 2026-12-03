"use client";
import { useSyncExternalStore } from "react";

// Bascule clair / sombre de la vitrine : change data-theme sur <html> pour la visite, sans toucher au réglage gardé.
const racine = () => document.documentElement;
function abonner(rappel: () => void) {
  const o = new MutationObserver(rappel);
  o.observe(racine(), { attributes: true, attributeFilter: ["data-theme"] });
  return () => o.disconnect();
}
function choisir(t: string) { racine().setAttribute("data-theme", t); }

export function BasculeTheme() {
  const theme = useSyncExternalStore(abonner, () => racine().dataset.theme ?? "clair", () => "clair");
  return (
    <div style={{ display: "flex", gap: 8 }}>
      {["clair", "sombre"].map((t) => (
        <button key={t} type="button" className="ti-puce" aria-pressed={theme === t} onClick={() => choisir(t)}>
          {t === "clair" ? "Clair" : "Sombre"}
        </button>
      ))}
    </div>
  );
}
