import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { CATEGORIES_PLATS, estCleCategoriePlats } from "@/lib/site/categories-plats";
import { lireAccueil } from "@/lib/site/accueil";
import { CategorieSpeedfood } from "@/speedfood/categorie-speedfood";

type Props = { params: Promise<{ cle: string }>; searchParams: Promise<{ ouvert?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { cle } = await params;
  return { title: CATEGORIES_PLATS.find((c) => c.cle === cle)?.libelle ?? "Catégorie", robots: { index: false } };
}

/** Liste d'une catégorie de plats du nouveau design (lot L2) : introuvable tant que le nouveau design est éteint. */
export default async function PageCategorie({ params, searchParams }: Props) {
  const [{ cle }, { ouvert }] = await Promise.all([params, searchParams]);
  if (!estCleCategoriePlats(cle) || !(await nouveauDesignActif())) notFound();
  return <CategorieSpeedfood donnees={await lireAccueil()} cle={cle} seulementOuverts={ouvert === "1"} />;
}
