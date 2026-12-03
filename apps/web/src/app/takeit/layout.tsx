import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { themes, variablesCss } from "@speedfood/shared/takeit/design";
import { figtree, unbounded } from "@/takeit/polices";
import "@/takeit/takeit.css";

// Espace Take It en construction (refonte, lots 2 à 4) : caché en production tant que TAKEIT_VITRINE ne vaut pas « 1 ».
// Aucune page Speedfood en ligne n'y renvoie ; le thème suit le réglage déjà gardé sur l'appareil (data-theme sur <html>).
export const metadata: Metadata = { title: "Take It", robots: { index: false, follow: false } };

const bloc = (sel: string, v: Record<string, string>) => `${sel}{${Object.entries(v).map(([k, x]) => `${k}:${x}`).join(";")}}`;
const css = bloc(".ti", variablesCss(themes.clair)) + bloc('[data-theme="sombre"] .ti', variablesCss(themes.sombre));

export default function LayoutTakeIt({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === "production" && process.env.TAKEIT_VITRINE !== "1") notFound();
  return (
    <div className={`ti ${unbounded.variable} ${figtree.variable}`}>
      {/* Chaîne construite uniquement à partir des jetons fixes du dépôt : aucune donnée extérieure. */}
      <style dangerouslySetInnerHTML={{ __html: css }} />
      {children}
    </div>
  );
}
