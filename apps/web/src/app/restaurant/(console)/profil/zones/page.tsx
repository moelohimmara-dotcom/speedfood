import { commandeEnLigneOuverte } from "@/lib/commande/ouverture-serveur";
import Link from "next/link";
import { obtenirContexteRestaurant } from "@/lib/auth/contexte";
import { FilAriane } from "@/components/console/FilAriane";
import { PageHeader } from "@/components/admin/blocs";
import { grouperParCommune, lireQuartiersActifs } from "@/lib/geographie/quartiers";
import { FormulaireQuartier } from "../FormulaireQuartier";
import { FormulaireZonesDesservies } from "../FormulaireZonesDesservies";
import { FormulaireLivraisonResto } from "../FormulaireLivraisonResto";
import { clientLivraison, pointDuRestaurant, speedfoodPossible } from "@/lib/livraison/lecture";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Où je suis, où je livre" };

/** « Où je suis, où je livre » (sous-page du hub « Mon restaurant ») : le quartier du restaurant et les zones où il livre, avec frais et délai. */
export default async function ZonesPage() {
  const { supabase, membership } = await obtenirContexteRestaurant("/restaurant/profil/zones");

  const { data: restaurant } = await supabase.from("restaurants").select("quartier_id, latitude, longitude, livraison_mode").eq("id", membership.restaurant_id).maybeSingle();
  if (!restaurant) {
    return null;
  }
  // Garde-fou « Livreur Speedfood » : proposé seulement s'il existe un livreur réel utilisable près du restaurant.
  const db = clientLivraison();
  const depart = await pointDuRestaurant(db, membership.restaurant_id);
  const dejaSpeedfood = restaurant.livraison_mode === "speedfood";
  const speedfoodDisponible = dejaSpeedfood ? !depart.repli : await speedfoodPossible(db, depart.point, false);
  const quartiers = await lireQuartiersActifs(supabase);
  const quartierActuelValide = quartiers.some((q) => q.id === restaurant.quartier_id);
  const { data: zonesDesservies } = await supabase
    .from("restaurant_zones_desservies")
    .select("id, delai_minutes, communes(nom), neighborhoods(nom, communes(nom))")
    .eq("restaurant_id", membership.restaurant_id);
  const zonesPourFormulaire = (zonesDesservies ?? [])
    .map((z) => {
      const quartierNom = z.neighborhoods?.nom;
      const communeNom = z.neighborhoods?.communes?.nom;
      return {
        id: z.id,
        libelle: quartierNom ? `${quartierNom}${communeNom ? ` (${communeNom})` : ""}` : `Toute la commune de ${z.communes?.nom ?? ""}`,
        delaiMinutes: z.delai_minutes,
      };
    })
    .sort((a, b) => a.libelle.localeCompare(b.libelle, "fr"));

  const commandeOuverte = await commandeEnLigneOuverte();
  const titre = commandeOuverte ? "Où je suis, où je livre" : "Où je suis";

  return (
    <div>
      <FilAriane elements={[{ libelle: "Mon restaurant", href: "/restaurant/profil" }, { libelle: titre }]} />
      <PageHeader titre={titre} description={commandeOuverte ? "Votre quartier, et les zones où vous livrez avec leurs frais et leur délai." : "Le quartier qui permet aux clients de vous trouver."} />

      <div className="profil-section">
        <FormulaireQuartier
          groupes={grouperParCommune(quartiers)}
          quartierActuelId={restaurant.quartier_id}
          quartierActuelValide={quartierActuelValide}
        />
      </div>

      {commandeOuverte ? (<>
      <div className="profil-section">
        <FormulaireLivraisonResto
          mode={restaurant.livraison_mode === "aucune" || restaurant.livraison_mode === "speedfood" ? restaurant.livraison_mode : "propre"}
          latitude={restaurant.latitude}
          longitude={restaurant.longitude}
          speedfoodDisponible={speedfoodDisponible}
        />
      </div>

      <div className="profil-section">
        <p className="aide-champ">
          Vous livrez avec votre personnel ? <Link href="/restaurant/profil/livreurs">Gérez vos livreurs</Link> pour choisir qui livre chaque commande.
        </p>
      </div>

      <div className="profil-section">
        <FormulaireZonesDesservies groupes={grouperParCommune(quartiers)} zones={zonesPourFormulaire} />
      </div>
      </>) : null}
    </div>
  );
}
