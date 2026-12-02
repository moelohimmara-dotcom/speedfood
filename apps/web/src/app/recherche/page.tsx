import { Fragment } from "react";
import { after } from "next/server";
import { FamillesPlats } from "@/components/recherche/FamillesPlats";
import { ZoneMesuree } from "@/components/recherche/ZoneMesuree";
import { noterRechercheSansOffre } from "@/lib/decouverte/journal-recherche";
import { lireProfilGouts } from "@/lib/client/profil-gouts";
import { ChoixQuartierRecherche } from "./ChoixQuartierRecherche";
import { MemoireResultats } from "@/components/recherche/MemoireResultats";
import Link from "next/link";
import type { Metadata } from "next";
import { lireCatalogueOffres, repereDuQuartier } from "@/lib/decouverte/offres";
import {
  chercherOffres,
  titreOffres,
  libelleDistance,
  messageFiltreVide,
  offresBudget,
  phraseBudget,
  teteCoteACote,
  messagePlatAbsent,
  distinctionsOffres,
  sansOffreDuPlat,
  type FiltreOffres,
  type Offre,
  type TriOffres,
} from "@/lib/menu/offres-recherche";
import { estImageIllustrative } from "@/lib/menu/image-illustrative";
import { ChampRechercheArticle } from "@/components/site/ChampRechercheArticle";
import { DefilementRecherche } from "./DefilementRecherche";
import { BUDGETS_PROPOSES_GNF, RECHERCHE_LONGUEUR_MAX, SEUIL_LIVRAISON_INCLUSE_GNF } from "@/lib/commande/regles-commande";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Rechercher un plat", alternates: { canonical: "/recherche" } };

interface Params { q?: string; quartier?: string; tri?: string; ouvert?: string; livre?: string; emporter?: string; budget?: string; tout?: string }
/** Montants proposés : règle partagée (jamais sous le budget plancher). */
const BUDGETS: readonly number[] = BUDGETS_PROPOSES_GNF;
const PREMIERES = 30;
const gnf = (n: number) => `${n.toLocaleString("fr-FR")} GNF`;
const estTri = (t: string | undefined): t is TriOffres => t === "pertinence" || t === "prix" || t === "distance";

/** Adresse de la recherche avec des paramètres changés (`undefined` retire le paramètre) : l'état reste dans l'adresse, partageable, et Retour le restitue. */
function lien(etat: Params, change: Partial<Params>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...etat, ...change })) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `/recherche?${s}` : "/recherche";
}

/**
 * Recherche par ARTICLE dans tout le catalogue (29/11/2026) : le plat d'abord, une ligne par offre (plat, établissement, lieu, prix en GNF,
 * plat confirmé, commandes, réception). Le quartier est un REPÈRE (libellés « Livre à … », distance depuis son centre), jamais un filtre implicite.
 * Formulaires GET : fonctionne sans JavaScript, au clavier, et Retour revient aux mêmes résultats.
 */
export default async function RecherchePage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const q = (params.q ?? "").trim().slice(0, RECHERCHE_LONGUEUR_MAX);
  const tri: TriOffres = estTri(params.tri) ? params.tri : "pertinence";
  const budget = BUDGETS.includes(Number(params.budget)) ? Number(params.budget) : null;
  const etat: Params = { q: q || undefined, quartier: params.quartier, tri: tri === "pertinence" ? undefined : tri, ouvert: params.ouvert === "1" ? "1" : undefined, livre: params.livre === "1" ? "1" : undefined, emporter: params.emporter === "1" ? "1" : undefined, budget: budget ? String(budget) : undefined };

  const [{ catalogue, quartiers, maintenant, erreur }, { profil }] = await Promise.all([lireCatalogueOffres(), lireProfilGouts()]);
  const quartier = quartiers.find((x) => x.id === params.quartier);
  const repere = repereDuQuartier(quartier);
  // Origine des distances : le centre du quartier choisi, et seulement lui (le site ne demande pas la position). Libellé fidèle : « du centre de Kipé ».
  const origine = quartier?.centre ?? null;
  const origineLibelle = quartier && origine ? ({ type: "quartier", nom: quartier.nom } as const) : null;
  const filtres = { ouvertMaintenant: etat.ouvert === "1", livreDansMonQuartier: etat.livre === "1", aEmporter: etat.emporter === "1", budgetMax: budget };
  const resultat = q ? chercherOffres(q, catalogue, { tri, filtres, repere, origine, maintenant, profil }) : null;
  const modeBudget = !q && budget !== null;
  const budgetOffres = modeBudget ? offresBudget(catalogue, budget, { repere, origine, maintenant, filtres: { ouvertMaintenant: filtres.ouvertMaintenant, livreDansMonQuartier: filtres.livreDansMonQuartier } }) : [];
  const tout = params.tout === "1";
  const offres = resultat && (resultat.etat === "ok" || resultat.etat === "filtre_vide") ? resultat.offres : [];
  // Lot 1 (01/12/2026) : le plat demandé partout d'abord ; s'il n'existe que loin, il est mis côte à côte avec la meilleure offre près de vous.
  const duo = resultat && resultat.etat === "ok" ? teteCoteACote(offres, Boolean(repere || origine)) : null;
  const idsDuo = new Set(duo ? [duo.demande.article.id, duo.presDeVous.article.id] : []);
  const liste = offres.filter((o) => !idsDuo.has(o.article.id));
  const visibles = tout ? liste : liste.slice(0, PREMIERES);
  const absent = resultat && resultat.etat === "ok" ? messagePlatAbsent(offres, q) : null;
  const distinctions = distinctionsOffres(offres);
  const platsFamilles = [...catalogue.articles.values()].map((a) => ({ nom: a.nom, photo: a.photo ?? null, disponible: a.disponibilite !== "epuise" }));
  const voisinsPresents = offres.some((o) => o.voisin);
  // Journal ANONYME des recherches sans offre du plat (terme et quartier, comptés par jour) : après la réponse, sans la ralentir.
  if (q && resultat && (resultat.etat === "introuvable" || (resultat.etat === "ok" && sansOffreDuPlat(offres)))) {
    after(() => noterRechercheSansOffre(q, quartier?.id ?? null));
  }

  const retour = encodeURIComponent(lien(etat, { tout: tout ? "1" : undefined }));
  const carte = (o: Offre, complement?: string, bras?: string) => {
    const ouvert = o.restaurant.ouvert && o.restaurant.accepteCommandes;
    const distance = libelleDistance(o.distanceKm, origineLibelle);
    const etiquettes = [...(o.voisin ? ["Plat voisin"] : []), ...(o.dejaCommande ? ["Déjà commandé"] : []), ...(distinctions.get(o.article.id) ?? [])];
    return (
      <li key={o.article.id}>
        <Link href={`/restaurants/${o.restaurant.id}?retour=${retour}#plat-${o.article.id}`} className="offre-carte" data-bras={bras ?? (o.voisin ? "voisin" : undefined)}>
          <span className="offre-texte">
            {etiquettes.length > 0 ? <span className="offre-etiquettes">{etiquettes.map((e) => <span key={e} className={`offre-etiquette${e === "Plat voisin" ? " offre-etiquette-voisin" : ""}`}>{e}</span>)}</span> : null}
            <span className="offre-plat">{o.article.nom}</span>
            <span className="offre-prix">{gnf(o.article.prixGnf)}</span>
            <span className="offre-resto">{o.restaurant.nom}{o.restaurant.lieu ? ` · ${o.restaurant.lieu}` : ""}</span>
            <span className={`offre-etat ${ouvert ? "offre-etat-ouvert" : "offre-etat-ferme"}`}>{o.libelles.commandes}</span>
            <span className="offre-detail">{o.libelles.plat} · {o.libelles.reception}</span>
            {distance ? <span className="offre-detail">{distance}</span> : null}
            {complement ? <span className="offre-detail">{complement}</span> : null}
          </span>
          {o.article.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={o.article.photo} alt="" width={88} height={88} loading="lazy" className="offre-photo" title={estImageIllustrative(o.article.photo) ? "Image illustrative" : undefined} />
          ) : null}
        </Link>
      </li>
    );
  };

  const puceFiltre = (cle: keyof Params, libelle: string) => {
    const actif = etat[cle] === "1";
    return <Link key={cle} href={lien(etat, { [cle]: actif ? undefined : "1", tout: undefined })} className={`chip${actif ? " actif" : ""}`} aria-pressed={actif}>{libelle}</Link>;
  };
  const filtreVersParam: Record<FiltreOffres, keyof Params> = { ouvertMaintenant: "ouvert", livreDansMonQuartier: "livre", aEmporter: "emporter", budgetMax: "budget" };

  return (
    <main className="recherche-offres">
      <MemoireResultats />
      <DefilementRecherche />
      <form action="/recherche" method="GET" role="search" className="recherche-offres-form">
        <label htmlFor="recherche-q" className="recherche-offres-titre">Qu&apos;est-ce que vous cherchez ?</label>
        <ChampRechercheArticle id="recherche-q" defaut={q} />
        {etat.budget ? <input type="hidden" name="budget" value={etat.budget} /> : null}
        <div className="recherche-offres-raccourcis">
          <ChoixQuartierRecherche initial={etat.quartier ?? ""} options={quartiers.map((x) => ({ valeur: x.id, libelle: x.communeNom ? `${x.nom} (${x.communeNom})` : x.nom }))} />
          <Link href={lien(etat, { tri: "distance" })} className={`chip${tri === "distance" ? " actif" : ""}`}>Près de moi</Link>
          <details className="recherche-offres-budget" open={!q && !budget}>
            <summary className={`chip${budget ? " actif" : ""}`}>{budget ? `${gnf(budget)} max` : "Dans mon budget"}</summary>
            <div className="recherche-offres-budgets">
              {/* SF-06 (registre du 30/11/2026) : toucher le montant actif le garde (il ne retire plus le filtre) ; « Retirer le budget » le retire. */}
              {BUDGETS.map((m) => <Link key={m} href={lien(etat, { budget: String(m), tout: undefined })} aria-current={budget === m ? "true" : undefined} className={`chip${budget === m ? " actif" : ""}`}>{gnf(m)}</Link>)}
              {budget ? <Link href={lien(etat, { budget: undefined, tout: undefined })} className="chip chip-retirer">Retirer le budget</Link> : null}
            </div>
          </details>
        </div>
        <noscript><p className="recherche-offres-aide">Après avoir choisi un quartier, touchez « Chercher ».</p></noscript>
      </form>

      {erreur ? <p role="alert" className="recherche-offres-vide">Le catalogue est indisponible pour le moment. Réessayez dans un instant.</p> : null}
      {tri === "distance" && !origine ? <p className="recherche-offres-aide">Pour trier par distance, choisissez votre quartier : la distance est calculée depuis son centre. Sans quartier, l&apos;ordre de pertinence est gardé.</p> : null}

      {resultat && resultat.etat !== "requete_vide" ? (
        <section aria-labelledby="offres-titre" className="recherche-offres-resultats">
          <h1 id="offres-titre" className="recherche-offres-h1">{resultat.etat === "ok" ? titreOffres(offres, q) : `Offres pour « ${q} »`}</h1>
          {resultat.etat !== "introuvable" ? (
            <>
              <nav aria-label="Trier les offres" className="recherche-offres-tris">
                {(["pertinence", "prix", "distance"] as TriOffres[]).map((t) => (
                  <Link key={t} href={lien(etat, { tri: t === "pertinence" ? undefined : t })} className={`chip${tri === t ? " actif" : ""}`} aria-current={tri === t ? "true" : undefined}>{t === "pertinence" ? "Pertinence" : t === "prix" ? "Prix" : "Distance"}</Link>
                ))}
              </nav>
              <div className="recherche-offres-filtres" aria-label="Filtres">
                {puceFiltre("ouvert", "Ouvert maintenant")}
                {repere ? puceFiltre("livre", `Livre à ${repere.nom}`) : null}
                {puceFiltre("emporter", "À emporter")}
              </div>
            </>
          ) : null}
          {resultat.etat === "introuvable" ? (
            <div className="recherche-offres-vide">
              <p className="recherche-offres-vide-titre">Aucun plat trouvé pour « {q} »</p>
              <p>Essayez un autre mot, ou une partie du nom. Ou laissez-vous tenter :</p>
              <FamillesPlats plats={platsFamilles} />
            </div>
          ) : null}
          {absent ? <p className="recherche-offres-absent" role="status">{absent}</p> : null}
          <ZoneMesuree rubrique="recherche" className="recherche-offres-zone">
          {duo ? (
            <div className="offres-duo">
              <section aria-labelledby="duo-demande">
                <h2 id="duo-demande" className="offres-duo-titre">Ce que vous cherchez</h2>
                <ol className="recherche-offres-liste">{carte(duo.demande, undefined, "demande")}</ol>
              </section>
              <section aria-labelledby="duo-proche">
                <h2 id="duo-proche" className="offres-duo-titre">{duo.presDeVous.voisin ? "Plat voisin, près de vous" : "Près de vous"}</h2>
                <ol className="recherche-offres-liste">{carte(duo.presDeVous, undefined, duo.presDeVous.voisin ? "pres-voisin" : "pres")}</ol>
              </section>
            </div>
          ) : null}
          {resultat.etat === "filtre_vide" ? (
            <div className="recherche-offres-vide" role="status">
              <p className="recherche-offres-vide-titre">{messageFiltreVide(resultat.filtresBloquants[0] ?? "ouvertMaintenant", repere, budget)}</p>
              <p>{resultat.totalSansFiltres} offre{resultat.totalSansFiltres > 1 ? "s" : ""} sans ce filtre.</p>
              <Link href={lien(etat, { [filtreVersParam[resultat.filtresBloquants[0] ?? "ouvertMaintenant"]]: undefined })} className="btn btn-secondary">Voir toutes les offres</Link>
            </div>
          ) : null}
          {liste.length > 0 ? (
            <ol className="recherche-offres-liste">
              {visibles.map((o, i) => (
                <Fragment key={o.article.id}>{o.niveau === "similaire" && (i === 0 || visibles[i - 1].niveau !== "similaire") ? <li className="recherche-offres-sous"><h2>{voisinsPresents ? "Plats proches de votre recherche" : "Suggestions plus larges"}</h2></li> : null}{carte(o)}</Fragment>
              ))}
            </ol>
          ) : null}
          </ZoneMesuree>
          {resultat.tronque ? <p role="status" className="recherche-offres-aide">Beaucoup de plats portent ce nom : seuls les premiers résultats du catalogue sont affichés. Précisez le nom du plat pour affiner.</p> : null}
          {liste.length > 0 && !tout && liste.length > PREMIERES ? <Link href={lien(etat, { tout: "1" })} className="btn btn-secondary">Voir {liste.length - PREMIERES} offres de plus</Link> : null}
        </section>
      ) : null}

      {modeBudget ? (
        <section aria-labelledby="budget-titre" className="recherche-offres-resultats">
          <h1 id="budget-titre" className="recherche-offres-h1">{budgetOffres.length} plat{budgetOffres.length > 1 ? "s" : ""} à {gnf(budget!)} ou moins</h1>
          <p className="recherche-offres-aide">{repere ? `Les plats livrés à ${repere.nom} d'abord, puis les autres quartiers.` : "Choisissez votre quartier pour voir d'abord les plats livrés chez vous."} {budget! <= SEUIL_LIVRAISON_INCLUSE_GNF ? ` Jusqu'à ${gnf(SEUIL_LIVRAISON_INCLUSE_GNF)}, la livraison est comptée dans le budget : si elle le fait dépasser, le plat est proposé à retirer sur place.` : " Le budget porte sur le plat ; les frais de livraison sont indiqués quand le restaurant les a déclarés."}</p>
          <ol className="recherche-offres-liste">{budgetOffres.slice(0, tout ? undefined : PREMIERES).map((o) => carte(o, phraseBudget(o, budget!, repere)))}</ol>
          {!tout && budgetOffres.length > PREMIERES ? <Link href={lien(etat, { tout: "1" })} className="btn btn-secondary">Voir {budgetOffres.length - PREMIERES} plats de plus</Link> : null}
        </section>
      ) : null}

      {!q && !modeBudget ? (
        <>
          <p className="recherche-offres-aide">Tapez un plat, une boisson ou un produit : la recherche couvre tous les restaurants, dans tous les quartiers et toutes les villes.</p>
          <FamillesPlats plats={platsFamilles} titre="Envie de…" />
        </>
      ) : null}
    </main>
  );
}
