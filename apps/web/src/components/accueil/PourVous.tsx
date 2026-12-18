import Link from "next/link";
import { BoutonRecommander } from "@/components/BoutonRecommander";
import { commandeEnLigneOuverte } from "@/lib/commande/ouverture-serveur";
import { lireProfilGouts } from "@/lib/client/profil-gouts";
import { listerMesCommandes } from "@/lib/client/mes-commandes";
import { lireCatalogueOffres } from "@/lib/decouverte/offres";
import { brasDecouverte, suggestionsPourVous, type Suggestion } from "@/lib/menu/profil-gouts";
import { facettesDe } from "@/lib/menu/equivalences-plats";
import { coefficientBandit } from "@/lib/menu/apprentissage";
import { lireStatsRubrique } from "@/lib/decouverte/apprentissage";
import { ZoneMesuree } from "@/components/recherche/ZoneMesuree";
import { formaterDateCommande } from "@/lib/client/espace";

const gnf = (n: number) => `${n.toLocaleString("fr-FR")} GNF`;
/** Commandes proposées à « Commander à nouveau » : les plus récentes, abouties. */
const A_REFAIRE = 2;

function Carte({ s, bras }: { s: Suggestion; bras: string }) {
  return (
    <li>
      <Link href={`/restaurants/${s.restaurant.id}#plat-${s.article.id}`} className="pour-vous-carte" data-bras={bras}>
        {s.article.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- photo du plat (Supabase Storage), déjà servie sur la fiche.
          <img src={s.article.photo} alt="" width={140} height={96} loading="lazy" className="pour-vous-photo" />
        ) : (
          <span className="pour-vous-photo pour-vous-sans-photo" aria-hidden="true" />
        )}
        <span className="pour-vous-plat">{s.article.nom}</span>
        <span className="pour-vous-resto">{s.restaurant.nom}{s.restaurant.lieu ? ` · ${s.restaurant.lieu}` : ""}</span>
        <span className="pour-vous-prix">{gnf(s.article.prixGnf)}</span>
        <span className="pour-vous-raison">{s.raison}</span>
      </Link>
    </li>
  );
}

/**
 * « Pour vous » (lot 2 de la recherche, 01/12/2026) : pour un client connecté, « Commander à nouveau » (ses dernières commandes), ses plats
 * préférés commandables maintenant, puis des découvertes à son goût (variées). Rien pour un visiteur ; seulement « Commander à nouveau »
 * quand les suggestions personnalisées sont coupées. Rendu côté serveur ; une panne n'affiche rien.
 */
export async function PourVous() {
  const { profil, utilisateurId } = await lireProfilGouts();
  if (!utilisateurId) return null;
  const [commandes, offres, statsDecouvertes] = await Promise.all([
    listerMesCommandes(utilisateurId).catch(() => []),
    profil ? lireCatalogueOffres().catch(() => null) : Promise.resolve(null),
    lireStatsRubrique("pour_vous_decouvertes"),
  ]);
  const aRefaire = (await commandeEnLigneOuverte()) ? commandes.filter((c) => !c.estTest && c.statut === "terminee").slice(0, A_REFAIRE) : [];
  const { preferes, decouvertes } = profil && offres && !offres.erreur ? suggestionsPourVous(profil, offres.catalogue, { coefficient: (bras) => coefficientBandit(bras, statsDecouvertes, Math.random) }) : { preferes: [], decouvertes: [] };
  if (aRefaire.length === 0 && preferes.length === 0 && decouvertes.length === 0) return null;

  return (
    <section className="pub-conteneur pub-rubrique pour-vous" aria-labelledby="pour-vous-titre">
      <div className="pour-vous-entete">
        <h2 id="pour-vous-titre" className="pub-titre pub-h2">Pour vous</h2>
        <Link href="/compte/preferences" className="lien-texte pour-vous-reglages">Réglages</Link>
      </div>
      {aRefaire.length > 0 ? (
        <div className="pour-vous-bloc">
          <h3 className="pour-vous-sous">Commander à nouveau</h3>
          <ul className="pour-vous-refaire">
            {aRefaire.map((c) => (
              <li key={c.id}>
                <span>
                  <strong>{c.restaurantNom}</strong> · {formaterDateCommande(c.creeLe)} · {gnf(c.totalGnf)}
                </span>
                <BoutonRecommander orderId={c.id} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {preferes.length > 0 ? (
        <div className="pour-vous-bloc">
          <h3 className="pour-vous-sous">Vos plats préférés, disponibles maintenant</h3>
          <ZoneMesuree rubrique="pour_vous_preferes"><ul className="pour-vous-rangee">{preferes.map((s) => <Carte key={s.article.id} s={s} bras="prefere" />)}</ul></ZoneMesuree>
        </div>
      ) : null}
      {decouvertes.length > 0 ? (
        <div className="pour-vous-bloc">
          <h3 className="pour-vous-sous">À découvrir</h3>
          <ZoneMesuree rubrique="pour_vous_decouvertes"><ul className="pour-vous-rangee">{decouvertes.map((s) => <Carte key={s.article.id} s={s} bras={brasDecouverte(facettesDe(s.article.nom))} />)}</ul></ZoneMesuree>
        </div>
      ) : null}
    </section>
  );
}
