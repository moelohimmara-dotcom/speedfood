import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { estCheminInterneSur } from "@/lib/auth/redirection";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { fonctionnaliteActive } from "@/lib/fonctionnalites/lire";
import { lireHierarchieZones } from "@/lib/site/zones";
import { CadreDesign } from "@/takeit/cadre";
import { ArriveeSpeedfood, type OptionArrivee } from "@/speedfood/arrivee-speedfood";
import "@/speedfood/speedfood.css";

export const metadata: Metadata = { title: "Bienvenue sur Speedfood", robots: { index: false } };
export const dynamic = "force-dynamic";

/**
 * Arrivée au nouveau design (lot C3, maquette D écrans 27 « Premier lancement », 28 « Choix du quartier », 29 « Avant la demande
 * de localisation »). N'existe que si le nouveau design est allumé (ou en aperçu) : sinon, l'accueil d'aujourd'hui. Les zones
 * proposées sont celles réellement enregistrées (quartiers et communes) ; aucune n'est inventée. `?etape=quartier` ouvre
 * directement le choix (lien « Changer » de l'accueil) ; `?suite=` ramène où la personne était.
 */
export default async function ArriveePage({ searchParams }: { searchParams: Promise<{ etape?: string | string[]; suite?: string | string[] }> }) {
  if (!(await nouveauDesignActif())) redirect("/");
  const params = await searchParams;
  const etape = typeof params.etape === "string" ? params.etape : "";
  // Paramètre répété (`?suite=/a&suite=/b`) : un tableau, ignoré.
  const suite = typeof params.suite === "string" ? params.suite : "";
  const [hierarchie, positionPermise] = await Promise.all([lireHierarchieZones(), fonctionnaliteActive("zone_position").catch(() => false)]);

  const options: OptionArrivee[] = hierarchie.flatMap((r) =>
    r.prefectures.flatMap((p) =>
      p.communes.flatMap((c) => [
        {
          niveau: "commune" as const,
          id: c.id,
          slug: c.slug,
          nom: c.nom,
          contexte: c.villeNom || `préfecture de ${p.nom}`,
          ...(c.nomsAlternatifs.length > 0 ? { alias: c.nomsAlternatifs } : {}),
          restaurants: c.restaurants,
        },
        ...c.quartiers.map((q) => ({
          niveau: "quartier" as const,
          id: q.id,
          slug: q.slug,
          nom: q.nom,
          contexte: c.nom,
          ...(q.nomsAlternatifs.length > 0 ? { alias: q.nomsAlternatifs } : {}),
          restaurants: q.restaurants,
        })),
      ])
    )
  );

  return (
    <CadreDesign>
      <ArriveeSpeedfood
        options={options}
        positionPermise={positionPermise}
        etapeInitiale={etape === "quartier" ? "quartier" : "accueil"}
        suite={estCheminInterneSur(suite) ? suite : "/"}
      />
    </CadreDesign>
  );
}
