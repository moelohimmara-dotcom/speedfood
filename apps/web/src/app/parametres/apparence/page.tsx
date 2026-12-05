import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { CadreSpeedfood } from "@/speedfood/cadre-speedfood";
import { ApparenceSpeedfood } from "@/speedfood/apparence-speedfood";

export const metadata: Metadata = { title: "Apparence", robots: { index: false } };

/** Paramètres, Apparence du nouveau design (lot L6) : ouverte aux visiteurs (le choix est gardé sur l'appareil), introuvable tant que le design est éteint. */
export default async function PageApparence() {
  if (!(await nouveauDesignActif())) notFound();
  return <CadreSpeedfood actif="compte"><ApparenceSpeedfood /></CadreSpeedfood>;
}
