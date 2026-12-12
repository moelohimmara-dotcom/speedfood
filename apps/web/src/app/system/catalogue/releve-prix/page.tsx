import Link from "next/link";
import { exigerPermissionPage } from "@/lib/system-admin/contexte";
import { listerRestaurantsReleve } from "@/lib/system-admin/releve-prix-service";
import { EtatVide, PageHeader, Panneau, Pastille } from "@/components/admin/blocs";
import { ImportReleve } from "./ImportReleve";

// Téléchargement (route, pas une page) : un lien ordinaire, pas une navigation de l'appli.
const LIEN_MODELE = `/system/catalogue/releve-prix/modele?tous=1`;

export const dynamic = "force-dynamic";
export const metadata = { title: "Relevé de prix (administration)" };

export default async function PageRelevePrix() {
  await exigerPermissionPage("restaurant.moderer");
  const restaurants = await listerRestaurantsReleve();
  return (
    <div className="ad-pile">
      <PageHeader
        titre="Relevé de prix"
        description="Saisissez les prix relevés sur le terrain, restaurant par restaurant. Un prix saisi est enregistré et reconfirmé. Seuls les restaurants tenus par l'équipe ou de démonstration apparaissent ici."
      />
      <Panneau titre="Importer un tableau rempli">
        <p><a href={LIEN_MODELE} download>Télécharger le tableau de tous les restaurants</a> (ou celui d&apos;un seul restaurant, depuis sa page). Remplissez seulement la colonne « prix_releve », puis déposez le fichier ici : un aperçu s&apos;affiche avant tout enregistrement.</p>
        <ImportReleve />
      </Panneau>
      <Panneau titre="Restaurants" compteur={restaurants.length}>
        {restaurants.length === 0 ? (
          <EtatVide titre="Aucun restaurant à relever" texte="Aucun restaurant n'est tenu par l'équipe ni marqué démonstration." />
        ) : (
          <div className="ad-table-cadre">
            <table className="ad-table">
              <caption className="sr-only">Prix à jour de chaque restaurant</caption>
              <thead>
                <tr>
                  <th scope="col">Restaurant</th>
                  <th scope="col">Plats</th>
                  <th scope="col">Prix à jour</th>
                  <th scope="col"><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody>
                {restaurants.map((r) => (
                  <tr key={r.id}>
                    <td className="ad-cellule-principale" data-label="Restaurant">
                      {r.nom}
                      <span className="ad-liste-meta">{r.quartier || "Quartier non renseigné"}</span>
                    </td>
                    <td className="ad-secondaire" data-label="Plats">{r.plats}</td>
                    <td data-label="Prix à jour">
                      <Pastille ton={r.plats > 0 && r.aJour === r.plats ? "succes" : r.aJour > 0 ? "attention" : "neutre"}>{r.aJour} sur {r.plats}</Pastille>
                    </td>
                    <td data-label="Action"><Link href={`/system/catalogue/releve-prix/${r.id}`}>Saisir les prix</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panneau>
    </div>
  );
}
