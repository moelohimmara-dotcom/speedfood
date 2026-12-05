import type { CSSProperties, ReactNode } from "react";
import { themes, variablesCss } from "@speedfood/shared/takeit/design";
import { figtree, unbounded } from "./polices";
import "./takeit.css";

const bloc = (sel: string, v: Record<string, string>) => `${sel}{${Object.entries(v).map(([k, x]) => `${k}:${x}`).join(";")}}`;
const css = bloc(".ti", variablesCss(themes.clair)) + bloc('[data-theme="sombre"] .ti', variablesCss(themes.sombre));

// Racine du design système (lot 2, repris par le nouveau design Speedfood) : polices, variables de couleur et styles, tout sous .ti.
// Le thème suit le réglage déjà gardé sur l'appareil (data-theme sur <html>).
export function CadreDesign({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div className={`ti ${unbounded.variable} ${figtree.variable}`} style={style}>
      {/* Chaîne construite uniquement à partir des jetons fixes du dépôt : aucune donnée extérieure. */}
      <style dangerouslySetInnerHTML={{ __html: css }} />
      {children}
    </div>
  );
}
