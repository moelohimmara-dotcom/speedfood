import { Fragment, type ReactNode } from "react";
import { after } from "next/server";
import { noterActivite } from "@/lib/suivi/service";
import { FamillesPlats } from "@/components/recherche/FamillesPlats";
import { prixDuMoment } from "@/lib/site/prix-du-moment";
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
  resumeBudget,
  versOffreBudget,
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
import { MemoireBudget } from "@/speedfood/budget-panier";
import { commandeEnLigneOuverte } from "@/lib/commande/ouverture-serveur";
import { DernieresRecherches, NoterRecherche } from "@/speedfood/dernieres-recherches";
import { BUDGETS_PROPOSES_GNF, RECHERCHE_LONGUEUR_MAX } from "@/lib/commande/regles-commande";
import { cookies } from "next/headers";
import Check from "lucide-react/icons/check";
import CookingPot from "lucide-react/icons/cooking-pot";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { fourchettePrix } from "@/lib/menu/fourchette-prix";
import { formatPrincipal, prixHabituels, signalPrix, type PrixHabituel, type SignalPrix } from "@/lib/menu/prix-habituel";
import { libelleFormat } from "@/lib/menu/formats-plats";
import { lireReglagesComparateur } from "@/lib/parametres/comparateur";
import ArrowDown from "lucide-react/icons/arrow-down";
import ArrowUp from "lucide-react/icons/arrow-up";
import Equal from "lucide-react/icons/equal";
import { COOKIE_ZONE, lireZoneCookie } from "@/lib/site/zone-choisie";
import { Alerte, EtatVide } from "@/takeit/composants";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Rechercher un plat", alternates: { canonical: "/recherche" } };

interface Params { q?: string; quartier?: string; tri?: string; ouvert?: string; livre?: string; emporter?: string; budget?: string; pers?: string; page?: string }
/** Montants proposés : règle partagée (jamais sous le budget plancher). */
const BUDGETS: readonly number[] = BUDGETS_PROPOSES_GNF;
/** Résultats par page : jamais tout d'un coup (« Voir 1 848 plats de plus » dépassait la limite de calcul du Worker, 08/12/2026). */
const PAR_PAGE = 30;
const PERSONNES = [1, 2, 3, 4];
const gnf = (n: number) => `${n.toLocaleString("fr-FR")} GNF`;
const estTri = (t: string | undefined): t is TriOffres => t === "pertinence" || t === "prix" || t === "distance";

/** Adresse de la recherche avec des paramètres changés (`undefined` retire le paramètre) : l'état reste dans l'adresse, partageable, et Retour le restitue. */
function lien(etat: Params, change: Partial<Params>, garderAucunQuartier = false): string {
  const p = new URLSearchParams();
  // Nouveau design : « Aucun quartier » choisi exprès (`quartier=` vide) reste dans les liens, sinon le quartier de l'arrivée reviendrait.
  for (const [k, v] of Object.entries({ ...etat, ...change })) if (v || (garderAucunQuartier && k === "quartier" && v === "")) p.set(k, v);
  const s = p.toString();
  return s ? `/recherche?${s}` : "/recherche";
}

/**
 * Recherche par ARTICLE dans tout le catalogue (29/11/2026) : le plat d'abord, une ligne par offre (plat, établissement, lieu, prix en GNF,
 * plat confirmé, commandes, réception). Le quartier est un REPÈRE (libellés « Livre à … », distance depuis son centre), jamais un filtre implicite.
 * Formulaires GET : fonctionne sans JavaScript, au clavier, et Retour revient aux mêmes résultats.
 */
export default async function RecherchePage({ searchParams }: { searchParams: Promise<Params> }) {
  const [params, design] = await Promise.all([searchParams, nouveauDesignActif()]);
  // Nouveau design : sans quartier dans l'adresse, le quartier choisi à l'arrivée (lot C3) sert de repère. /recherche n'est jamais
  // mise en micro-cache (absente de lib/worker/microcache.ts), elle peut donc lire ce cookie. L'ancien affichage ne change pas.
  let quartierDuCookie = false;
  if (design && params.quartier === undefined) {
    const brut = (await cookies()).get(COOKIE_ZONE)?.value;
    // Next a déjà décodé la valeur : on la ré-encode pour la lecture commune (qui décode une fois).
    const zone = brut ? lireZoneCookie(`${COOKIE_ZONE}=${brut === "aucune" ? brut : encodeURIComponent(brut)}`) : null;
    if (zone && zone !== "aucune" && zone.niveau === "quartier") {
      params.quartier = zone.id;
      quartierDuCookie = true;
    }
  }
  const q = (params.q ?? "").trim().slice(0, RECHERCHE_LONGUEUR_MAX);
  const tri: TriOffres = estTri(params.tri) ? params.tri : "pertinence";
  const budget = BUDGETS.includes(Number(params.budget)) ? Number(params.budget) : null;
  const personnes = budget && PERSONNES.includes(Number(params.pers)) ? Number(params.pers) : 1;
  const etat: Params = { q: q || undefined, quartier: params.quartier, tri: tri === "pertinence" ? undefined : tri, ouvert: params.ouvert === "1" ? "1" : undefined, livre: params.livre === "1" ? "1" : undefined, emporter: params.emporter === "1" ? "1" : undefined, budget: budget ? String(budget) : undefined, pers: personnes > 1 ? String(personnes) : undefined };

  // Commande et livraison fermées : ni frais, ni filtres « livré » ou « à emporter », ni mention de réception.
  const commandeOuverte = await commandeEnLigneOuverte();
  const [{ catalogue, quartiers, maintenant, erreur, livraison }, { profil, utilisateurId }] = await Promise.all([lireCatalogueOffres(), lireProfilGouts()]);
  const quartier = quartiers.find((x) => x.id === params.quartier);
  // Quartier du cookie inconnu du site (supprimé, désactivé) : ignoré, et pas recopié dans les liens.
  if (quartierDuCookie && !quartier) etat.quartier = undefined;
  const repere = commandeOuverte ? repereDuQuartier(quartier, livraison) : null;
  // Origine des distances : le centre du quartier choisi, et seulement lui (le site ne demande pas la position). Libellé fidèle : « du centre de Kipé ».
  const origine = quartier?.centre ?? null;
  const origineLibelle = quartier && origine ? ({ type: "quartier", nom: quartier.nom } as const) : null;
  const filtres = { ouvertMaintenant: etat.ouvert === "1", livreDansMonQuartier: commandeOuverte && etat.livre === "1", aEmporter: commandeOuverte && etat.emporter === "1", budgetMax: budget };
  const resultat = q ? chercherOffres(q, catalogue, { tri, filtres, repere, origine, maintenant, profil, personnes }) : null;
  const modeBudget = !q && budget !== null;
  const budgetOffres = modeBudget ? offresBudget(catalogue, budget, { repere, origine, maintenant, personnes, filtres: { ouvertMaintenant: filtres.ouvertMaintenant, livreDansMonQuartier: filtres.livreDansMonQuartier } }) : [];
  const offres = resultat && (resultat.etat === "ok" || resultat.etat === "filtre_vide") ? resultat.offres : [];
  // Lot 1 (01/12/2026) : le plat demandé partout d'abord ; s'il n'existe que loin, il est mis côte à côte avec la meilleure offre près de vous.
  const duo = resultat && resultat.etat === "ok" ? teteCoteACote(offres, Boolean(repere || origine)) : null;
  const idsDuo = new Set(duo ? [duo.demande.article.id, duo.presDeVous.article.id] : []);
  const liste = offres.filter((o) => !idsDuo.has(o.article.id));
  const nbPages = Math.max(1, Math.ceil((modeBudget ? budgetOffres.length : liste.length) / PAR_PAGE));
  const page = Math.min(Math.max(1, Math.floor(Number(params.page)) || 1), nbPages);
  const tranche = <T,>(t: readonly T[]) => t.slice((page - 1) * PAR_PAGE, page * PAR_PAGE);
  const visibles = tranche(liste);
  const pageParam = (p: number) => (p > 1 ? String(p) : undefined);
  const absent = resultat && resultat.etat === "ok" ? messagePlatAbsent(offres, q) : null;
  const distinctions = distinctionsOffres(offres);
  const platsFamilles = [...catalogue.articles.values()].map((a) => ({ nom: a.nom, photo: a.photo ?? null, disponible: a.disponibilite !== "epuise", prixGnf: a.prixGnf }));
  const voisinsPresents = offres.some((o) => o.voisin);
  // Journal ANONYME des recherches sans offre du plat (terme et quartier, comptés par jour) : après la réponse, sans la ralentir.
  if (q && resultat && (resultat.etat === "introuvable" || (resultat.etat === "ok" && sansOffreDuPlat(offres)))) {
    after(() => noterRechercheSansOffre(q, quartier?.id ?? null));
  }
  // Activité du client connecté, seulement avec son accord (vérifié par le service).
  if (utilisateurId && (q || budget)) {
    after(() => noterActivite(utilisateurId, { type: "recherche", terme: q, budgetGnf: budget, quartierId: quartier?.id ?? null }));
  }

  const retour = encodeURIComponent(lien(etat, { page: pageParam(page) }));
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
            <span className="offre-detail">{o.libelles.plat}{commandeOuverte ? ` · ${o.libelles.reception}` : ""}</span>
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
    return <Link key={cle} href={lien(etat, { [cle]: actif ? undefined : "1", page: undefined })} className={`chip${actif ? " actif" : ""}`} aria-pressed={actif}>{libelle}</Link>;
  };
  const filtreVersParam: Record<FiltreOffres, keyof Params> = { ouvertMaintenant: "ouvert", livreDansMonQuartier: "livre", aEmporter: "emporter", budgetMax: "budget" };

  if (design) {
    // Comparateur au nouveau design (lot C4, maquette D écrans 2 et 3) : mêmes données, mêmes liens, même ordre que l'ancien affichage.
    // La fourchette est un constat (du moins cher au plus cher, plat demandé seulement). Lot C4b : prix habituel et signaux, seulement
    // au même format déclaré et dans la zone choisie (quartier, sinon sa commune), avec les seuils réglés en base.
    const lienD = (change: Partial<Params>) => lien(etat, change, true);
    const retourD = encodeURIComponent(lienD({ page: pageParam(page) }));
    // Résultat tronqué : la fourchette ne porte que sur une partie des offres, elle serait fausse ; on ne l'affiche pas.
    const fourchette = resultat && resultat.etat === "ok" && !resultat.tronque ? fourchettePrix(offres) : null;
    const filtresActifs = etat.ouvert === "1" || etat.livre === "1" || etat.emporter === "1" || budget !== null;
    // Le prix habituel porte sur TOUTES les offres du plat dans la zone, jamais sur la sélection filtrée ; résultat tronqué : aucun (il serait faux).
    const reglages = await lireReglagesComparateur();
    const baseHabituel = !resultat || resultat.etat === "introuvable" || resultat.etat === "requete_vide" ? null
      : filtresActifs ? chercherOffres(q, catalogue, { tri, filtres: {}, repere, origine, maintenant, profil, personnes }) : resultat;
    const offresHabituel = baseHabituel && (baseHabituel.etat === "ok" || baseHabituel.etat === "filtre_vide") && !baseHabituel.tronque ? baseHabituel.offres : [];
    const zoneComparaison = quartier ? { quartierId: quartier.id, communeId: quartier.communeId, quartierNom: quartier.nom, communeNom: quartier.communeNom } : null;
    const habituels = prixHabituels(offresHabituel, zoneComparaison, reglages);
    const principal = formatPrincipal(habituels, q);
    const formatsConnus = offresHabituel.some((o) => o.niveau === "exact" && !o.voisin && o.article.format);
    // Budget : chaque offre dit son total ; si rien n'est livré dans le budget, le moins cher livré et à emporter (sur toutes les offres du plat).
    const surBudget = (o: Offre) => (budget && commandeOuverte ? phraseBudget(versOffreBudget(o, budget, personnes), budget, repere) : undefined);
    const rienDeLivre = budget && q && commandeOuverte ? resumeBudget(offresHabituel, budget, personnes, repere) : null;
    const ligneHabituel = resumeHabituel(principal, zoneComparaison, reglages, formatsConnus);
    const ligne = (o: Offre, complement?: string, bras?: string) => {
      const ouvert = o.restaurant.ouvert && o.restaurant.accepteCommandes;
      const distance = libelleDistance(o.distanceKm, origineLibelle);
      const etiquettes = [...(o.voisin ? ["Plat voisin"] : []), ...(o.dejaCommande ? ["Déjà commandé"] : []), ...(distinctions.get(o.article.id) ?? [])];
      return (
        <li key={o.article.id}>
          <Link href={`/restaurants/${o.restaurant.id}?retour=${retourD}#plat-${o.article.id}`} className="sf-offre" data-ferme={!ouvert || undefined} data-bras={bras ?? (o.voisin ? "voisin" : undefined)}>
            <span className="sf-offre__image">
              {/* eslint-disable-next-line @next/next/no-img-element -- vignette de 64 px, chargée à la demande */}
              {o.article.photo ? <img src={o.article.photo} alt="" loading="lazy" title={estImageIllustrative(o.article.photo) ? "Image illustrative" : undefined} /> : <CookingPot size={28} aria-hidden="true" />}
            </span>
            <span className="sf-offre__info">
              {etiquettes.length > 0 ? <span className="sf-offre__etiquettes">{etiquettes.map((e) => <span key={e} className="sf-offre__etiquette">{e}</span>)}</span> : null}
              <span className="sf-offre__resto">{o.restaurant.nom}</span>
              <span className="sf-offre__meta">{ouvert ? <span className="sf-ouvert">Ouvert</span> : <span>{o.libelles.commandes}</span>}{o.restaurant.lieu ? <> · {o.restaurant.lieu}</> : null}{distance ? <> · {distance}</> : null}</span>
              <span className="sf-offre__plat">{o.article.nom}{libelleFormat(o.article.format, o.article.formatQuantite) ? <span className="sf-offre__format"> ({libelleFormat(o.article.format, o.article.formatQuantite)})</span> : null}, {o.libelles.plat}</span>
              {commandeOuverte ? <span className="sf-offre__meta">{o.libelles.reception}</span> : null}
              {complement ? <span className="sf-offre__meta">{complement}</span> : null}
            </span>
            <span className="sf-offre__prix">
              <span className="ti-prix">{gnf(o.article.prixGnf)}</span>
              <MarqueSignal signal={signalPrix(o, habituels, reglages)} />
            </span>
          </Link>
        </li>
      );
    };
    const puce = (cle: keyof Params, libelle: string) => {
      const actif = etat[cle] === "1";
      return (
        <Link key={cle} href={lienD({ [cle]: actif ? undefined : "1", page: undefined })} className="sf-puce" data-actif={actif || undefined} aria-pressed={actif}>
          {actif ? <Check size={16} aria-hidden="true" /> : null}{libelle}{actif ? <span className="ti-masque"> (filtre actif)</span> : null}
        </Link>
      );
    };

    // Les prix du moment : un plat, ses prix d'une adresse à l'autre (calcul léger, une seule passe sur le catalogue déjà chargé).
    const blocPrixDuMoment = () => {
      const articles = [...catalogue.articles.values()].map((a) => ({ nom: a.nom, prixGnf: a.prixGnf, disponible: a.disponibilite !== "epuise", photo: a.photo, restaurantId: a.restaurantId, aConfirmer: a.prixAConfirmer }));
      const lieuDe = (id: string) => catalogue.restaurants.get(id)?.lieu ?? null;
      const fraisVers = repere?.fraisVers ? (id: string, prix: number) => { const r = catalogue.restaurants.get(id); const f = r ? repere.fraisVers!(r, prix) : null; return typeof f === "number" ? f : null; } : null;
      // Avec un quartier : d'abord les adresses qui le livrent ; s'il n'y a pas de quoi comparer, tout le pays, et la page le dit.
      const locales = quartier && fraisVers ? prixDuMoment(articles, lieuDe, fraisVers, budget, { livreesSeulement: true }) : [];
      const cartes = locales.length > 0 ? locales : prixDuMoment(articles, lieuDe, fraisVers, budget);
      if (cartes.length === 0) return null;
      return (
        <section className="sf-section" aria-labelledby="sf-prix-moment">
          <h2 id="sf-prix-moment" className="ti-t2">{locales.length > 0 ? `Les prix livrés à ${quartier!.nom}` : "Les prix en Guinée"}</h2>
          {quartier && fraisVers && locales.length === 0 ? <p className="ti-petit ti-doux">Pas encore assez de prix livrés à {quartier.nom} pour comparer.</p> : null}
          <p className="ti-petit ti-doux">Le même plat, selon l&apos;adresse. La réglette va du prix le plus bas au plus haut, le point marque l&apos;adresse retenue.</p>
          <ul className="sf-pm-liste">
            {cartes.map((c) => (
              <li key={c.nom}>
                <Link href={lienD({ q: c.nom, page: undefined })} className="sf-pm" data-hors={c.dansBudget === false || undefined}>
                  <span className="sf-pm__image">
                    {/* eslint-disable-next-line @next/next/no-img-element -- vignette de 40 px, chargée à la demande */}
                    {c.photo ? <img src={c.photo} alt="" loading="lazy" /> : <CookingPot size={18} aria-hidden="true" />}
                  </span>
                  <span className="sf-pm__info">
                    <b className="sf-pm__nom">{c.nom}{c.aConfirmer ? <>{" "}<span className="sf-pm__tag">à confirmer</span></> : null}</b>
                    <span className="sf-pm__meta">{c.adresses} adresses · dès {c.ou}</span>
                    {commandeOuverte ? <span className="sf-pm__meta">{repere ? (c.fraisGnf !== null ? `Livraison ${gnf(c.fraisGnf)} comprise` : `Pas de livraison à ${repere.nom}`) : "Hors livraison"}</span> : null}
                    {c.dansBudget === true ? <span className="sf-pm__ok">Dans votre budget</span> : null}
                    {c.dansBudget === false ? <span className="sf-pm__ko">{c.totalGnf !== null ? `Il manque ${gnf(c.totalGnf - budget!)}` : repere ? "Hors de votre budget" : `Il manque ${gnf(c.miniGnf - budget!)}`}</span> : null}
                  </span>
                  <span className="sf-pm__prix">
                    <b className="ti-prix">{gnf(c.totalGnf ?? c.miniGnf)}</b>
                    {c.totalGnf !== null ? <small>livraison comprise</small> : null}
                    <span className="sf-pm__rail" aria-hidden="true"><i style={{ left: `${c.maxiGnf > c.miniGnf ? ((c.retenuGnf - c.miniGnf) / (c.maxiGnf - c.miniGnf)) * 100 : 0}%` }} /></span>
                    <small>{c.miniGnf.toLocaleString("fr-FR")} à {c.maxiGnf.toLocaleString("fr-FR")}</small>
                    {c.totalGnf !== null ? <small>hors livraison</small> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      );
    };

    return (
      <>
        <MemoireResultats />
        <DefilementRecherche key={page} />
        {budget ? <MemoireBudget budgetGnf={budget} quartierId={quartier?.id ?? null} quartierNom={quartier?.nom ?? null} /> : null}
        <section className="sf-carte-q" aria-label="Rechercher un plat">
          <form action="/recherche" method="GET" role="search" className="sf-recherche-form">
            <label htmlFor="recherche-q" className="ti-masque">Rechercher un plat</label>
            <div className="sf-habillage"><ChampRechercheArticle id="recherche-q" defaut={q} /></div>
            {etat.budget ? <input type="hidden" name="budget" value={etat.budget} /> : null}
            {etat.pers ? <input type="hidden" name="pers" value={etat.pers} /> : null}
            <div className="sf-habillage sf-recherche-repere">
              <ChoixQuartierRecherche initial={etat.quartier ?? ""} options={quartiers.map((x) => ({ valeur: x.id, libelle: x.communeNom ? `${x.nom} (${x.communeNom})` : x.nom }))} />
            </div>
            <noscript><p className="ti-petit ti-doux">Après avoir choisi un quartier, touchez « Chercher ».</p></noscript>
          </form>
          <div className="sf-recherche-raccourcis">
          <nav aria-label="Raccourcis">
            <Link href={lienD({ tri: "distance" })} className="sf-puce" data-actif={tri === "distance" || undefined}>Près de moi</Link>
          </nav>
          <details className="sf-recherche-budget" open={budget !== null}>
            <summary className="sf-puce">{budget ? `Budget : ${gnf(budget)}` : "Mon budget"}</summary>
          <p className="ti-petit ti-doux">{commandeOuverte ? "Mon budget, en GNF, livraison comprise" : "Mon budget, en GNF"}</p>
          <nav className="sf-rangee" aria-label="Budgets">
            {/* SF-06 (registre du 30/11/2026) : toucher le montant actif le garde ; « Retirer le budget » le retire. */}
            {BUDGETS.map((m) => (
              <Link key={m} href={lienD({ budget: String(m), page: undefined })} className="sf-puce" data-actif={budget === m || undefined} aria-current={budget === m ? "true" : undefined}>
                {budget === m ? <Check size={16} aria-hidden="true" /> : null}{gnf(m)} max
              </Link>
            ))}
            {budget ? <Link href={lienD({ budget: undefined, page: undefined })} className="sf-puce">Retirer le budget</Link> : null}
          </nav>
          {budget ? (
            <nav className="sf-rangee" aria-label="Nombre de personnes">
              {PERSONNES.map((n) => (
                <Link key={n} href={lienD({ pers: n > 1 ? String(n) : undefined, page: undefined })} prefetch={false} className="sf-puce" data-actif={personnes === n || undefined} aria-current={personnes === n ? "true" : undefined}>
                  {personnes === n ? <Check size={16} aria-hidden="true" /> : null}{n} personne{n > 1 ? "s" : ""}
                </Link>
              ))}
            </nav>
          ) : null}
          </details>
          </div>
        </section>

        {erreur ? <Alerte type="danger" titre="Le catalogue est indisponible pour le moment">Réessayez dans un instant.</Alerte> : null}
        {tri === "distance" && !origine ? <p className="ti-petit ti-doux">Pour trier par distance, choisissez votre quartier : la distance est calculée depuis son centre. Sans quartier, l&apos;ordre de pertinence est gardé.</p> : null}

        {resultat && resultat.etat !== "requete_vide" ? (
          <section aria-labelledby="offres-titre" className="sf-section sf-resultats">
            <h1 id="offres-titre" className="ti-t1">{resultat.etat === "ok" ? titreOffres(offres, q) : `Offres pour « ${q} »`}</h1>
            {resultat.etat === "ok" ? <NoterRecherche terme={q} /> : null}
            {fourchette ? (
              <p className="sf-fourchette">
                {fourchette.minGnf !== fourchette.maxGnf
                  ? <>De <b className="ti-prix">{gnf(fourchette.minGnf)}</b> à <b className="ti-prix">{gnf(fourchette.maxGnf)}</b>, {fourchette.nbPrix} prix dans {fourchette.nbAdresses} adresse{fourchette.nbAdresses > 1 ? "s" : ""}</>
                  : fourchette.nbPrix > 1
                    ? <><b className="ti-prix">{gnf(fourchette.minGnf)}</b> dans les {fourchette.nbAdresses > 1 ? `${fourchette.nbAdresses} adresses` : "offres de l'adresse"}</>
                    : <><b className="ti-prix">{gnf(fourchette.minGnf)}</b>, 1 prix dans 1 adresse</>}
                {filtresActifs ? ", avec ces filtres" : ""}.
              </p>
            ) : null}
            {ligneHabituel ? <p className="sf-habituel" data-publie={principal?.medianeGnf != null || undefined}>{ligneHabituel}</p> : null}
            {resultat.etat !== "introuvable" ? (
              <div className="sf-filtres">
                <nav className="sf-rangee" aria-label="Filtres">
                  {puce("ouvert", "Ouvert maintenant")}
                  {repere ? puce("livre", `Livré à ${repere.nom}`) : null}
                  {commandeOuverte ? puce("emporter", "À emporter") : null}
                </nav>
                <nav className="sf-tris" aria-label="Trier les offres">
                  <span className="ti-petit ti-doux">Trier</span>
                  {(["pertinence", "prix", "distance"] as TriOffres[]).map((t) => (
                    <Link key={t} href={lienD({ tri: t === "pertinence" ? undefined : t })} className="sf-tri" aria-current={tri === t ? "true" : undefined}>{t === "pertinence" ? "Pertinence" : t === "prix" ? "Prix" : "Distance"}</Link>
                  ))}
                </nav>
              </div>
            ) : null}
            {resultat.etat === "introuvable" ? (
              <>
                <EtatVide titre={`Aucun plat trouvé pour « ${q} »`} texte="Essayez un autre mot, ou une partie du nom. Ou laissez-vous tenter :" />
                <div className="sf-habillage"><FamillesPlats plats={platsFamilles} /></div>
              </>
            ) : null}
            {absent ? <p className="ti-doux" role="status">{absent}</p> : null}
            {rienDeLivre ? <p className="sf-habituel" role="status">{rienDeLivre}</p> : null}
            <ZoneMesuree rubrique="recherche" className="sf-section">
              {duo && page === 1 ? (
                <div className="sf-duo">
                  <section aria-labelledby="duo-demande" className="sf-section">
                    <h2 id="duo-demande" className="ti-t3">Ce que vous cherchez</h2>
                    <ol className="sf-liste sf-liste--offres">{ligne(duo.demande, surBudget(duo.demande), "demande")}</ol>
                  </section>
                  <section aria-labelledby="duo-proche" className="sf-section">
                    <h2 id="duo-proche" className="ti-t3">{duo.presDeVous.voisin ? "Plat voisin, près de vous" : "Près de vous"}</h2>
                    <ol className="sf-liste sf-liste--offres">{ligne(duo.presDeVous, surBudget(duo.presDeVous), duo.presDeVous.voisin ? "pres-voisin" : "pres")}</ol>
                  </section>
                </div>
              ) : null}
              {resultat.etat === "filtre_vide" ? (
                <div role="status" className="sf-section">
                  <EtatVide titre={messageFiltreVide(resultat.filtresBloquants[0] ?? "ouvertMaintenant", repere, budget)} texte={`${resultat.totalSansFiltres} offre${resultat.totalSansFiltres > 1 ? "s" : ""} sans ce filtre.`} action={<Link href={lienD({ [filtreVersParam[resultat.filtresBloquants[0] ?? "ouvertMaintenant"]]: undefined })} className="ti-btn ti-btn--secondaire">Voir toutes les offres</Link>} />
                </div>
              ) : null}
              {liste.length > 0 ? (
                <ol className="sf-liste sf-liste--offres">
                  {visibles.map((o, i) => (
                    <Fragment key={o.article.id}>{o.niveau === "similaire" && (i === 0 || visibles[i - 1].niveau !== "similaire") ? <li className="sf-liste__sous"><h2 className="ti-t3">{voisinsPresents ? "Plats proches de votre recherche" : "Suggestions plus larges"}</h2></li> : null}{ligne(o, surBudget(o))}</Fragment>
                  ))}
                </ol>
              ) : null}
            </ZoneMesuree>
            {resultat.tronque ? <p role="status" className="ti-petit ti-doux">Beaucoup de plats portent ce nom : seuls les premiers résultats du catalogue sont affichés. Précisez le nom du plat pour affiner.</p> : null}
            <PagesResultats page={page} nbPages={nbPages} href={(p) => lienD({ page: pageParam(p) })} classe="ti-btn ti-btn--secondaire" />
          </section>
        ) : null}

        {modeBudget ? (
          <section aria-labelledby="budget-titre" className="sf-section">
            <h1 id="budget-titre" className="ti-t1">{budgetOffres.length} plat{budgetOffres.length > 1 ? "s" : ""} à {gnf(budget!)} ou moins{personnes > 1 ? ` pour ${personnes}` : ""}</h1>
            {commandeOuverte ? <p className="ti-petit ti-doux">{repere ? `Les plats livrés à ${repere.nom} dans votre budget d'abord. Les frais de livraison sont des estimations.` : "Choisissez votre quartier pour voir le total avec la livraison."}</p> : null}
            {budgetOffres.length === 0 ? <EtatVide titre="Rien dans ce budget pour l'instant" texte="Essayez un montant un peu plus élevé." /> : <ol className="sf-liste sf-liste--offres">{tranche(budgetOffres).map((o) => ligne(o, commandeOuverte ? phraseBudget(o, budget!, repere) : undefined))}</ol>}
            <PagesResultats page={page} nbPages={nbPages} href={(p) => lienD({ page: pageParam(p) })} classe="ti-btn ti-btn--secondaire" />
          </section>
        ) : null}

        {!q && !modeBudget ? (
          <>
            <h1 className="ti-masque">Comparer les prix</h1>
            <DernieresRecherches />
            <section className="sf-section" aria-labelledby="sf-envies">
              <h2 id="sf-envies" className="ti-t2">Envie de…</h2>
              <div className="sf-habillage"><FamillesPlats plats={platsFamilles} /></div>
            </section>
            {blocPrixDuMoment()}
          </>
        ) : null}
      </>
    );
  }

  return (
    <main className="recherche-offres">
      <MemoireResultats />
      <DefilementRecherche key={page} />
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
              {BUDGETS.map((m) => <Link key={m} href={lien(etat, { budget: String(m), page: undefined })} aria-current={budget === m ? "true" : undefined} className={`chip${budget === m ? " actif" : ""}`}>{gnf(m)}</Link>)}
              {budget ? <Link href={lien(etat, { budget: undefined, page: undefined })} className="chip chip-retirer">Retirer le budget</Link> : null}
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
                {commandeOuverte ? puceFiltre("emporter", "À emporter") : null}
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
          {duo && page === 1 ? (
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
          <PagesResultats page={page} nbPages={nbPages} href={(p) => lien(etat, { page: pageParam(p) })} classe="btn btn-secondary" />
        </section>
      ) : null}

      {modeBudget ? (
        <section aria-labelledby="budget-titre" className="recherche-offres-resultats">
          <h1 id="budget-titre" className="recherche-offres-h1">{budgetOffres.length} plat{budgetOffres.length > 1 ? "s" : ""} à {gnf(budget!)} ou moins</h1>
          {commandeOuverte ? <p className="recherche-offres-aide">{repere ? `Les plats livrés à ${repere.nom} dans votre budget d'abord. Les frais de livraison sont des estimations.` : "Choisissez votre quartier pour voir le total avec la livraison."}</p> : null}
          <ol className="recherche-offres-liste">{tranche(budgetOffres).map((o) => carte(o, commandeOuverte ? phraseBudget(o, budget!, repere) : undefined))}</ol>
          <PagesResultats page={page} nbPages={nbPages} href={(p) => lien(etat, { page: pageParam(p) })} classe="btn btn-secondary" />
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

function PagesResultats({ page, nbPages, href, classe }: { page: number; nbPages: number; href: (p: number) => string; classe: string }) {
  if (nbPages < 2) return null;
  return (
    <nav className="sf-pagination" data-pages aria-label="Pages de résultats">
      {page > 1 ? <Link href={href(page - 1)} prefetch={false} className={classe}>Précédent</Link> : <span />}
      <span>Page {page} sur {nbPages}</span>
      {page < nbPages ? <Link href={href(page + 1)} prefetch={false} className={classe}>Suivant</Link> : <span />}
    </nav>
  );
}

/** Phrase du prix habituel (lot C4b) : publié, insuffisant (avec ce qui manque), ou invitation à choisir un quartier. Rien sans format déclaré. */
function resumeHabituel(
  principal: PrixHabituel | null,
  zone: { quartierNom?: string; communeNom?: string } | null,
  reglages: { minPrix: number; minAdresses: number },
  formatsConnus: boolean
): ReactNode {
  if (!formatsConnus) return null;
  if (!zone) return "Choisissez votre quartier pour voir le prix habituel de ce plat près de chez vous.";
  if (!principal) return null;
  const lieu = principal.portee === "commune" ? zone.communeNom || zone.quartierNom : zone.quartierNom;
  const compte = `${principal.nbPrix} prix dans ${principal.nbAdresses} adresse${principal.nbAdresses > 1 ? "s" : ""}`;
  const plat = `${principal.nomPlat} (${principal.libelleFormat})`;
  if (principal.medianeGnf !== null) {
    return <>Prix habituel du plat {plat} à {lieu} : <b className="ti-prix">{gnf(principal.medianeGnf)}</b>, sur {compte}.</>;
  }
  const lieuConnu = zone.quartierNom || zone.communeNom;
  const enCommune = principal.commune && principal.commune.nbPrix > principal.nbPrix && zone.communeNom
    ? `, ${principal.commune.nbPrix} prix dans ${principal.commune.nbAdresses} adresse${principal.commune.nbAdresses > 1 ? "s" : ""} à ${zone.communeNom}`
    : "";
  return `Pas encore de prix habituel pour le plat ${plat} : ${compte} à ${lieuConnu}${enCommune}. Il en faut au moins ${reglages.minPrix}, venant d'au moins ${reglages.minAdresses} adresses différentes.`;
}

/** Signal de prix d'une offre : une icône ET des mots (jamais la couleur seule). */
function MarqueSignal({ signal }: { signal: SignalPrix | null }) {
  if (!signal) return null;
  if (signal.type === "bon_prix") return <span className="sf-signal" data-signal="bon_prix"><ArrowDown size={14} aria-hidden="true" />Bon prix<span className="ti-masque">, {gnf(signal.ecartGnf)} de moins que le prix habituel</span></span>;
  if (signal.type === "plus_cher") return <span className="sf-signal" data-signal="plus_cher"><ArrowUp size={14} aria-hidden="true" />Plus cher<span className="ti-masque">, {gnf(signal.ecartGnf)} de plus que le prix habituel</span></span>;
  return <span className="sf-signal" data-signal="habituel"><Equal size={14} aria-hidden="true" />Prix habituel</span>;
}
