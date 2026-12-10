import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerPermissionPage } from "@/lib/system-admin/contexte";
import { lirePlatsReleve } from "@/lib/system-admin/releve-prix-service";
import { EtatVide, PageHeader, Panneau } from "@/components/admin/blocs";
import { FormulaireReleve } from "../FormulaireReleve";

export const dynamic = "force-dynamic";
export const metadata = { title: "Relevé de prix d'un restaurant (administration)" };

export default async function PageRelevePrixRestaurant({ params }: { params: Promise<{ id: string }> }) {
  await exigerPermissionPage("restaurant.moderer");
  const { id } = await params;
  const resto = await lirePlatsReleve(id);
  if (!resto) notFound();
  return (
    <div className="ad-pile">
      <PageHeader titre={`Relevé de prix : ${resto.nom}`} description="Remplissez seulement les prix que vous avez relevés : une case vide ne change rien. Un prix saisi est enregistré et reconfirmé, même s'il est identique." />
      <p><Link href="/system/catalogue/releve-prix">← Tous les restaurants</Link> · <a href={`/system/catalogue/releve-prix/modele?restaurant=${id}`}>Télécharger le tableau de ce restaurant</a></p>
      <Panneau titre="Plats" compteur={resto.plats.length}>
        {resto.plats.length === 0 ? <EtatVide titre="Aucun plat" texte="Ce restaurant n'a pas de plat actif." /> : <FormulaireReleve restaurantId={id} plats={resto.plats} />}
      </Panneau>
    </div>
  );
}
