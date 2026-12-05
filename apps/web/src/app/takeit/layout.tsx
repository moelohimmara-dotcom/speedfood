import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { CadreDesign } from "@/takeit/cadre";

// Espace Take It en construction (refonte, lots 2 à 4) : caché en production tant que TAKEIT_VITRINE ne vaut pas « 1 ».
// Aucune page Speedfood en ligne n'y renvoie ; le thème suit le réglage déjà gardé sur l'appareil (data-theme sur <html>).
export const metadata: Metadata = { title: "Take It", robots: { index: false, follow: false } };

export default function LayoutTakeIt({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === "production" && process.env.TAKEIT_VITRINE !== "1") notFound();
  return <CadreDesign>{children}</CadreDesign>;
}
