import type { Metadata } from "next";
import { exigerPermissionPage } from "@/lib/system-admin/contexte";
import { EtatVide, PageHeader, Pastille } from "@/components/admin/blocs";
import { lireTableauRecherche } from "@/lib/system-admin/recherche-suggestions";

export const metadata: Metadata = { title: "Recherche et suggestions (administration)" };
export const dynamic = "force-dynamic";

const LIBELLES: Record<string, string> = {
  familles: "Familles « Envie de… »",
  pour_vous_preferes: "Pour vous : plats préférés",
  pour_vous_decouvertes: "Pour vous : à découvrir",
  recherche: "Recherche : côte à côte et plats voisins",
  souvent_ensemble: "Souvent commandés ensemble",
};
const pct = (t: number | null) => (t === null ? "—" : `${(t * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`);
const nb = (n: number) => n.toLocaleString("fr-FR");

/**
 * Lot 3 de la recherche (01/12/2026) : ce que les visiteurs cherchent sans le trouver, ce qu'ils touchent dans les suggestions, l'état de
 * l'exploration et les plats commandés ensemble. Uniquement des compteurs anonymes et des agrégats : aucune personne n'est identifiable.
 */
export default async function RechercheSuggestionsPage() {
  await exigerPermissionPage("parametres.editer");
  const t = await lireTableauRecherche();
  return (
    <div>
      <PageHeader
        groupe="Commandes"
        titre="Recherche et suggestions"
        description="Compteurs anonymes des 30 derniers jours (7 jours pour les recherches). L'exploration ne réordonne une rubrique qu'au-delà d'un seuil d'affichages ; « Souvent commandés ensemble » n'apparaît qu'à partir d'un seuil de vraies commandes."
      />

      <section className="ad-panneau" aria-labelledby="rs-recherches">
        <h2 id="rs-recherches">Recherches sans offre du plat (7 jours)</h2>
        {t.recherches.length === 0 ? (
          <EtatVide titre="Aucune recherche sans offre" texte="Chaque fois qu'un visiteur cherche un plat introuvable ou épuisé partout, le mot est compté ici, sans rien savoir de lui." />
        ) : (
          <div className="ad-table-cadre">
            <table className="ad-table">
              <caption className="sr-only">Recherches sans offre</caption>
              <thead>
                <tr><th>Recherche</th><th>Fois</th></tr>
              </thead>
              <tbody>
                {t.recherches.map((r) => (
                  <tr key={r.terme}><td className="ad-cellule-principale">{r.terme}</td><td>{nb(r.nombre)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="ad-panneau" aria-labelledby="rs-rubriques">
        <h2 id="rs-rubriques">Suggestions : affichées et touchées (30 jours)</h2>
        <div className="ad-table-cadre">
          <table className="ad-table">
            <caption className="sr-only">Taux de toucher par rubrique</caption>
            <thead>
              <tr><th>Rubrique</th><th>Affichées</th><th>Touchées</th><th>Taux</th><th>Exploration</th></tr>
            </thead>
            <tbody>
              {t.rubriques.map((r) => (
                <tr key={r.rubrique}>
                  <td className="ad-cellule-principale">
                    {LIBELLES[r.rubrique] ?? r.rubrique}
                    {r.bras.length > 0 ? <span className="ad-secondaire u-d-block-fs-0-8rem">{r.bras.slice(0, 6).map((b) => `${b.bras} ${pct(b.taux)}`).join(" · ")}</span> : null}
                  </td>
                  <td>{nb(r.total.affiches)}</td>
                  <td>{nb(r.total.touches)}</td>
                  <td>{pct(r.total.affiches > 0 ? r.total.touches / r.total.affiches : null)}</td>
                  <td>
                    {r.rubrique === "familles" || r.rubrique === "pour_vous_decouvertes" ? (
                      r.banditActif ? <Pastille ton="succes">Active</Pastille> : <Pastille>En attente ({nb(r.total.affiches)} / {nb(t.seuils.activation)})</Pastille>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="ad-panneau" aria-labelledby="rs-paires">
        <h2 id="rs-paires">Plats souvent commandés ensemble</h2>
        <p className="ad-aide-champ">
          {nb(t.pairesTotal)} paire{t.pairesTotal > 1 ? "s" : ""} calculée{t.pairesTotal > 1 ? "s" : ""} cette nuit sur les vraies commandes (ni démonstration, ni essai). Montrées aux clients à partir de {t.seuils.paire} commandes communes.
        </p>
        {t.paires.length === 0 ? null : (
          <div className="ad-table-cadre">
            <table className="ad-table">
              <caption className="sr-only">Paires les plus fréquentes</caption>
              <thead>
                <tr><th>Restaurant</th><th>Plats</th><th>Commandes</th></tr>
              </thead>
              <tbody>
                {t.paires.map((p, i) => (
                  <tr key={i}>
                    <td>{p.restaurant}</td>
                    <td className="ad-cellule-principale">{p.a} + {p.b}</td>
                    <td>{nb(p.nombre)}{p.nombre >= t.seuils.paire ? null : <span className="ad-secondaire"> (sous le seuil)</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
