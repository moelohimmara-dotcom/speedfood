"use client";
import Link from "next/link";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { CLE_RECHERCHES, ajouterRecherche, lireRecherches } from "@/lib/site/dernieres-recherches";

const abonnes = new Set<() => void>();
const lireBrut = () => { try { return localStorage.getItem(CLE_RECHERCHES) ?? ""; } catch { return ""; } };
const ecrire = (liste: string[]) => {
  try { if (liste.length > 0) localStorage.setItem(CLE_RECHERCHES, JSON.stringify(liste)); else localStorage.removeItem(CLE_RECHERCHES); } catch { /* stockage refusé : rien n'est gardé */ }
  abonnes.forEach((f) => f());
};
const abonner = (f: () => void) => { abonnes.add(f); window.addEventListener("storage", f); return () => { abonnes.delete(f); window.removeEventListener("storage", f); }; };

/** Sur une recherche qui a donné des plats : la retient sur l'appareil. N'affiche rien. */
export function NoterRecherche({ terme }: { terme: string }) {
  useEffect(() => { ecrire(ajouterRecherche(lireRecherches(lireBrut()), terme)); }, [terme]);
  return null;
}

export function DernieresRecherches() {
  const brut = useSyncExternalStore(abonner, lireBrut, () => "");
  const liste = useMemo(() => lireRecherches(brut), [brut]);
  if (liste.length === 0) return null;
  return (
    <section className="sf-section sf-recents" aria-labelledby="sf-recents">
      <h2 id="sf-recents" className="ti-t2">Vos dernières recherches</h2>
      <nav className="sf-rangee" aria-label="Vos dernières recherches">
        {liste.map((t) => <Link key={t} href={`/recherche?q=${encodeURIComponent(t)}`} prefetch={false} className="sf-puce">{t}</Link>)}
      </nav>
      <p className="ti-petit ti-doux">Gardées sur cet appareil seulement. <button type="button" className="sf-lien" onClick={() => ecrire([])}>Effacer</button></p>
    </section>
  );
}
