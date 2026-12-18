import { commandeEnLigneOuverte } from "@/lib/commande/ouverture-serveur";
import Link from "next/link";
import { creerClientPublic } from "@/lib/db/public";
import { BarreFiltres, type OptionFiltre } from "@/components/site/BarreFiltres";
import { RecherchesRecentes } from "@/components/site/RecherchesRecentes";
import { CarrouselVedettes } from "@/components/site/CarrouselVedettes";
import { VecteurDecouverte } from "@/components/site/vecteurs/VecteurDecouverte";
import { VecteurIntrouvable } from "@/components/site/vecteurs/VecteurIntrouvable";
import { RestaurantCard, type PlatCarte } from "@/components/RestaurantCard";
import { Alert } from "@/components/ui";
import { StampFraicheur } from "@/components/StampFraicheur";
import { rechercherCatalogue } from "@/lib/decouverte/recherche";
import { LIBELLES_TRI, estModeTri, type ModeTri } from "@/lib/decouverte/recommandation";
import { LIBELLES_GROUPES, ORDRE_GROUPES, type ResultatClasse } from "@/lib/decouverte/classement";
import { estReferenceSansCommandes, etatRestaurant, libelleDisponibilite } from "@/lib/disponibilite/etat";
import type { ReputationRestaurant, RestaurantCatalogue } from "@/lib/decouverte/recherche";
import type { Metadata } from "next";
import { lirePromesse } from "@/lib/parametres/promesse";
import { lireChiffresEnDirect } from "@/lib/decouverte/chiffres";
import { origineDuSite } from "@/lib/partage/origine";
import { lireTout } from "@/lib/db/lecture-complete";
import { fonctionnaliteActive } from "@/lib/fonctionnalites/lire";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { MentionIllustrative } from "@/components/MentionIllustrative";
import { estImageIllustrative } from "@/lib/menu/image-illustrative";
import { libellesLivraisonCatalogue } from "@/lib/site/livraison-lecture";

interface Recherche {
  q?: string;
  categorie?: string;
  quartier?: string;
  /** Commune, préfecture ou région choisie depuis l'accueil (nom d'adresse de la zone). */
  commune?: string;
  prefecture?: string;
  region?: string;
  ouvert?: string;
  commandes?: string;
  dispo?: string;
  tri?: string;
  compte?: string;
}

const MAX_PLATS_PAR_CARTE = 3;

// Aperçu de partage de l'accueil et du catalogue : logo officiel (adresse absolue, requise par WhatsApp et les réseaux).
export async function generateMetadata(): Promise<Metadata> {
  const origine = await origineDuSite();
  const { partage: description } = await lirePromesse();
  return {
    title: "Découvrir les restaurants",
    description,
    alternates: { canonical: `${origine}/restaurants` },
    openGraph: {
      title: "Speedfood · Restaurants en Guinée",
      description,
      type: "website",
      siteName: "Speedfood",
      locale: "fr_FR",
      images: [{ url: `${origine}/logo-speedfood.webp`, width: 1024, height: 1024, alt: "Speedfood" }],
    },
  };
}

export default async function CataloguePage({
  searchParams,
}: {
  searchParams: Promise<Recherche>;
}) {
  const params = await searchParams;
  const promesse = await lirePromesse();
  const commandeOuverte = await commandeEnLigneOuverte();
  // Interrupteur de la console : mention « Image illustrative » sur les images générées par ordinateur (plats à découvrir).
  const mentionIllustrative = await fonctionnaliteActive("mention_image_illustrative");
  const q = (params.q ?? "").trim().slice(0, 100);
  const { categorie, quartier } = params;
  const filtres = {
    ouvert: params.ouvert === "1",
    commandes: commandeOuverte && params.commandes === "1",
    dispo: params.dispo === "1",
  };

  const tri: ModeTri = params.tri && estModeTri(params.tri) ? params.tri : "recommandes";

  const supabase = creerClientPublic();
  const [{ data: categories, error: erreurCategories }, { data: quartiers, error: erreurQuartiers }, recherche, base] =
    await Promise.all([
      supabase.from("menu_categories").select("id, nom").order("ordre"),
      lireTout((de, a) => supabase.from("neighborhoods").select("id, nom").order("ordre").order("id").range(de, a)),
      rechercherCatalogue({ q, categorie, quartier, filtres, tri }),
      // Même recherche sans filtre de cuisine ni de quartier : sert aux compteurs des puces (avec l'autre filtre actif).
      rechercherCatalogue({ q, filtres }),
    ]);

  // Accueil « nu » (sans recherche ni filtre) : preuve en direct et trois étapes ; une recherche affiche d'abord ses résultats.
  const communeFiltre = (params.commune ?? "").slice(0, 80);
  const prefectureFiltre = (params.prefecture ?? "").slice(0, 80);
  const regionFiltre = (params.region ?? "").slice(0, 80);
  const zoneFiltre = communeFiltre || prefectureFiltre || regionFiltre;
  const accueilNu = !q && !categorie && !quartier && !zoneFiltre && !filtres.ouvert && !filtres.commandes && !filtres.dispo && tri === "recommandes";
  const chiffres = accueilNu ? await lireChiffresEnDirect() : null;

  const erreur = erreurCategories || erreurQuartiers || recherche.erreur;
  const etat = { q, categorie, quartier, ...filtres, tri };
  // Commune choisie depuis l'accueil : on garde les restaurants de cette commune, et les plats mis en avant qui en viennent.
  const dansLaZoneFiltree = (r: RestaurantCatalogue) =>
    communeFiltre ? r.communeSlug === communeFiltre : prefectureFiltre ? r.prefectureSlug === prefectureFiltre : r.regionSlug === regionFiltre;
  const resultats = zoneFiltre ? recherche.resultats.filter((r) => dansLaZoneFiltree(r.restaurant)) : recherche.resultats;
  const idsFiltres = new Set(resultats.map((r) => r.restaurant.id));
  const vedettes = zoneFiltre ? recherche.vedettes.filter((v) => idsFiltres.has(v.restaurantId)) : recherche.vedettes;
  const premierRestaurantZone = recherche.resultats.find((r) => dansLaZoneFiltree(r.restaurant))?.restaurant;
  const nomZoneFiltre = !zoneFiltre
    ? ""
    : communeFiltre
      ? (premierRestaurantZone?.communeNom ?? "")
      : prefectureFiltre
        ? (premierRestaurantZone?.prefectureNom ?? "")
        : (premierRestaurantZone?.regionNom ?? "");
  const typeZoneFiltre = communeFiltre ? "Commune" : prefectureFiltre ? "Préfecture" : "Région";
  const nomQuartierActif = (quartiers ?? []).find((x) => x.id === quartier)?.nom;
  // SF-09 : « Livre à … » sur les cartes quand un quartier ou une commune est choisi (même règle que l'accueil, rien sans déclaration).
  const livraisons = await libellesLivraisonCatalogue({ quartierId: quartier, communeSlug: communeFiltre || undefined }, resultats.map((r) => r.restaurant.id));
  const compter = (liste: ResultatClasse<RestaurantCatalogue>[]) => liste.length;
  const optionsCuisine: OptionFiltre[] = (categories ?? []).map((c) => ({
    cle: c.id,
    libelle: c.nom,
    n: compter(base.resultats.filter((r) => r.restaurant.categorieId === c.id && (!nomQuartierActif || r.restaurant.quartier === nomQuartierActif))),
    href: lien(etat, { categorie: categorie === c.id ? undefined : c.id }),
    actif: categorie === c.id,
  }));
  // Un quartier sans aucun restaurant (la Guinée en compte des centaines, ajoutés à l'avance) n'est pas proposé : sauf s'il est déjà choisi.
  const optionsQuartier: OptionFiltre[] = (quartiers ?? []).flatMap((x) => {
    const sansFiltreCuisine = base.resultats.filter((r) => r.restaurant.quartier === x.nom);
    if (sansFiltreCuisine.length === 0 && quartier !== x.id) return [];
    return [
      {
        cle: x.id,
        libelle: x.nom,
        n: compter(sansFiltreCuisine.filter((r) => !categorie || r.restaurant.categorieId === categorie)),
        href: lien(etat, { quartier: quartier === x.id ? undefined : x.id }),
        actif: quartier === x.id,
      },
    ];
  });
  const effacerFiltres = categorie || quartier ? lien(etat, { categorie: undefined, quartier: undefined }) : null;
  const nbConfirmes = vedettes.filter((v) => v.etat.type === "disponible").length;

  // Nouveau design : le cadre Speedfood fournit déjà la balise <main>.
  const Racine = (await nouveauDesignActif()) ? "div" : "main";
  return (
    <Racine className="decouverte">
      {params.compte === "supprime" ? (
        <p className="accueil-confirmation" role="status">
          Votre compte a été supprimé. Vous pouvez toujours parcourir les restaurants ; pour {commandeOuverte ? "commander" : "réserver"}, il faudra vous connecter ou créer un compte.
        </p>
      ) : null}
      <section className="decouverte-bandeau">
        <div className="decouverte-bandeau-interieur">
          <div className="decouverte-bandeau-texte">
          <p className="decouverte-surtitre">{promesse.signature}</p>
          <h1 className="decouverte-hero pub-titre">Qu&apos;est-ce qui vous ferait plaisir aujourd&apos;hui ?</h1>
          <p className="decouverte-sous">
            {commandeOuverte ? promesse.sousTitre : "Trouvez des restaurants et des plats disponibles en Guinée. Cherchez un plat, puis réservez votre table."}
          </p>

          <form action="/restaurants" method="GET" role="search" className="decouverte-recherche">
            {categorie ? <input type="hidden" name="categorie" value={categorie} /> : null}
            {quartier ? <input type="hidden" name="quartier" value={quartier} /> : null}
            {filtres.ouvert ? <input type="hidden" name="ouvert" value="1" /> : null}
            {filtres.commandes ? <input type="hidden" name="commandes" value="1" /> : null}
            {filtres.dispo ? <input type="hidden" name="dispo" value="1" /> : null}
            <label htmlFor="q" className="sr-only">Rechercher un plat ou un restaurant</label>
            <input id="q" name="q" type="search" defaultValue={q} maxLength={100} placeholder="Un plat, un restaurant…" />
            <button type="submit" className="btn btn-primary decouverte-recherche-bouton">Rechercher</button>
          </form>

          <RecherchesRecentes courante={q} />

          {q ? (
            <Link href={`/recherche?q=${encodeURIComponent(q)}${quartier ? `&quartier=${encodeURIComponent(quartier)}` : ""}`} className="btn btn-primary aide-choix-cta">
              Voir toutes les offres pour « {q} », dans tous les quartiers
            </Link>
          ) : null}
          <Link href={`/recherche?budget=30000${quartier ? `&quartier=${encodeURIComponent(quartier)}` : ""}`} className="btn btn-secondary aide-choix-cta">
            Trouver un plat dans mon budget
          </Link>

          <div className="chip-row decouverte-puces">
            <Link href={lien(etat, { ouvert: !filtres.ouvert })} className={`chip ${filtres.ouvert ? "actif" : ""}`}>
              Ouvert maintenant
            </Link>
            {commandeOuverte && (
              <Link href={lien(etat, { commandes: !filtres.commandes })} className={`chip ${filtres.commandes ? "actif" : ""}`}>
                Accepte les commandes
              </Link>
            )}
            <Link href={lien(etat, { dispo: !filtres.dispo })} className={`chip ${filtres.dispo ? "actif" : ""}`}>
              Plat disponible
            </Link>
          </div>
          <nav className="notation-tri" aria-label="Trier les restaurants">
            <span className="notation-tri-titre">Trier par</span>
            {(Object.keys(LIBELLES_TRI) as ModeTri[]).map((mode) => (
              <Link
                key={mode}
                href={lien(etat, { tri: mode })}
                className={`chip ${tri === mode ? "actif" : ""}`}
                aria-current={tri === mode ? "true" : undefined}
              >
                {LIBELLES_TRI[mode]}
              </Link>
            ))}
          </nav>
          </div>
          {/* Illustration vectorielle animée (ordinateur) : une loupe qui passe de plat en plat, en rapport avec la rubrique. */}
          <div className="decouverte-vecteur" aria-hidden="true">
            <VecteurDecouverte />
          </div>
        </div>
      </section>

      {accueilNu ? (
        <section className="accueil-preuve" aria-label="En ce moment">
          {chiffres && (chiffres.platsConfirmes > 0 || chiffres.restaurantsOuverts > 0) ? (
            <p className="accueil-preuve-direct" role="status">
              <span className="accueil-preuve-point boucle" suppressHydrationWarning aria-hidden="true" />
              En ce moment :{" "}
              {chiffres.restaurantsOuverts > 0 ? (
                <strong>
                  {chiffres.restaurantsOuverts} restaurant{chiffres.restaurantsOuverts > 1 ? "s" : ""} ouvert
                  {chiffres.restaurantsOuverts > 1 ? "s" : ""}{commandeOuverte ? " aux commandes" : ""}
                </strong>
              ) : null}
              {chiffres.restaurantsOuverts > 0 && chiffres.platsConfirmes > 0 ? " · " : null}
              {chiffres.platsConfirmes > 0 ? (
                <strong>
                  {chiffres.platsConfirmes} plat{chiffres.platsConfirmes > 1 ? "s" : ""} confirmé
                  {chiffres.platsConfirmes > 1 ? "s" : ""} depuis moins d&apos;une heure
                </strong>
              ) : null}
            </p>
          ) : null}
        </section>
      ) : null}

      {zoneFiltre ? (
        <p className="decouverte-zone-active">
          {typeZoneFiltre} : <strong>{nomZoneFiltre || zoneFiltre}</strong> ·{" "}
          <Link href="/restaurants" className="lien-texte">
            Voir tous les restaurants
          </Link>
        </p>
      ) : null}
      {!erreur ? <BarreFiltres cuisines={optionsCuisine} quartiers={optionsQuartier} effacer={effacerFiltres} total={resultats.length} /> : null}

      <div className="decouverte-corps decouverte-corps-large">
        <div className="decouverte-resultats">
      {!erreur && !q && vedettes.length > 0 ? (
        <section aria-labelledby="titre-vedettes" className="u-mb-s5">
          {/* Titre fidèle au contenu : « du moment » seulement s'il y a des plats confirmés récemment ; sinon « à découvrir ». */}
          <h2 id="titre-vedettes" className="groupe-resultats-titre">
            {nbConfirmes > 0 ? "Plats du moment" : "Plats à découvrir"}
          </h2>
          {nbConfirmes < vedettes.length ? (
            <p className="decouverte-note-dispo" role="note">
              <strong>« À confirmer »</strong> : le restaurant n&apos;a pas reconfirmé ce plat depuis {recherche.fraicheurHeures} h.{commandeOuverte ? " Il le confirme à la commande." : ""}
            </p>
          ) : null}
          <CarrouselVedettes key={lien(etat, {})} libelle="Plats à découvrir, défilement horizontal">
            {vedettes.map((vedette) => (
              <Link key={vedette.platId} href={`/restaurants/${vedette.restaurantId}#plat-${vedette.platId}`} className="carte-vedette">
                <span className="carte-vedette-media">
                  {/* eslint-disable-next-line @next/next/no-img-element -- URL Supabase Storage dynamique, pas un asset local. */}
                  <img src={vedette.photoUrl} alt="" loading="lazy" />
                  {mentionIllustrative && estImageIllustrative(vedette.photoUrl) ? <MentionIllustrative focusable={false} /> : null}
                </span>
                <span className="carte-vedette-corps">
                  <span className="carte-vedette-nom">{vedette.nom}</span>
                  <span className="carte-vedette-resto">
                    {vedette.restaurantNom} · {vedette.lieu}
                  </span>
                  <StampFraicheur disponibilite={libelleDisponibilite(vedette.etat, recherche.maintenant)} />
                  <span className="carte-vedette-prix">{vedette.prixAffiche.toLocaleString("fr-FR")} GNF</span>
                </span>
              </Link>
            ))}
          </CarrouselVedettes>
        </section>
      ) : null}

      {!q && !erreur && resultats.length > 0 ? (
        <h2 className="groupe-resultats-titre">Restaurants</h2>
      ) : null}

      {q || filtres.dispo ? (
        <p className="u-c-secondaire-fs-0-85rem-m-0-0-s3">
          La disponibilité est déclarée par chaque restaurant. Sans reconfirmation depuis{" "}
          {recherche.fraicheurHeures} h, elle s&apos;affiche « à confirmer »{commandeOuverte ? " : le restaurant confirme à la commande" : ""}.
        </p>
      ) : null}

      {erreur ? (
        <Alert ton="danger">
          Impossible de charger le catalogue pour le moment. Réessayez dans un instant.
        </Alert>
      ) : resultats.length === 0 ? (
        <div className="decouverte-vide" role="status">
          <VecteurIntrouvable />
          <p className="decouverte-vide-titre">Aucun restaurant ne correspond à cette recherche.</p>
          <p className="decouverte-vide-texte">Essayez un autre plat, retirez un filtre ou parcourez tous les restaurants.</p>
          <Link href="/restaurants" className="btn btn-primary">
            Réinitialiser les filtres
          </Link>
          {(categories ?? []).length > 0 ? (
            <p className="decouverte-vide-pistes">
              <span>Ou essayez :</span>
              {(categories ?? []).slice(0, 4).map((c) => (
                <Link key={c.id} href={`/restaurants?categorie=${c.id}`} className="chip">
                  {c.nom}
                </Link>
              ))}
            </p>
          ) : null}
        </div>
      ) : q ? (
        ORDRE_GROUPES.map((groupe) => {
          const duGroupe = resultats.filter((r) => r.groupe === groupe);
          if (duGroupe.length === 0) {
            return null;
          }
          return (
            <section key={groupe}>
              <h2 className="groupe-resultats-titre">{LIBELLES_GROUPES[groupe]}</h2>
              <div className="grille-restaurants">
                {duGroupe.map((r) => carte(r, recherche.maintenant, recherche.reputations, livraisons.get(r.restaurant.id) ?? null))}
              </div>
            </section>
          );
        })
      ) : (
        <div className="grille-restaurants">{resultats.map((r) => carte(r, recherche.maintenant, recherche.reputations, livraisons.get(r.restaurant.id) ?? null))}</div>
      )}
        </div>
      </div>
    </Racine>
  );
}

function carte(resultat: ResultatClasse<RestaurantCatalogue>, maintenant: Date, reputations: Map<string, ReputationRestaurant>, livraison: string | null) {
  const r = resultat.restaurant;
  const plats: PlatCarte[] = resultat.platsCorrespondants.slice(0, MAX_PLATS_PAR_CARTE).map((p) => ({
    id: p.plat.id,
    nom: p.plat.nom,
    prixAffiche: p.plat.prixPromo ?? p.plat.prix,
    disponibilite: libelleDisponibilite(p.etat, maintenant),
  }));
  return (
    <RestaurantCard
      key={r.id}
      id={r.id}
      nom={r.nom}
      etat={etatRestaurant(r)}
      photoUrl={r.photoUrl}
      logoUrl={r.logoUrl}
      couleurAccent={r.couleurAccent}
      couvertureIllustration={r.couvertureIllustration}
      logoIllustration={r.logoIllustration}
      reputation={reputations.get(r.id)}
      categorie={r.categorie}
      quartier={r.lieu}
      plats={plats}
      autresPlats={Math.max(0, resultat.platsCorrespondants.length - MAX_PLATS_PAR_CARTE)}
      livraison={livraison}
      referencie={estReferenceSansCommandes(r)}
    />
  );
}

interface EtatFiltres {
  q?: string;
  categorie?: string;
  quartier?: string;
  ouvert: boolean;
  commandes: boolean;
  dispo: boolean;
  tri: ModeTri;
}

/** Lien qui applique des changements aux filtres en conservant tous les autres paramètres. */
function lien(actuel: EtatFiltres, changements: Partial<EtatFiltres>) {
  const suivant = { ...actuel, ...changements };
  const params = new URLSearchParams();
  if (suivant.q) params.set("q", suivant.q);
  if (suivant.categorie) params.set("categorie", suivant.categorie);
  if (suivant.quartier) params.set("quartier", suivant.quartier);
  if (suivant.ouvert) params.set("ouvert", "1");
  if (suivant.commandes) params.set("commandes", "1");
  if (suivant.dispo) params.set("dispo", "1");
  if (suivant.tri !== "recommandes") params.set("tri", suivant.tri);
  const chaine = params.toString();
  return chaine ? `/restaurants?${chaine}` : "/restaurants";
}
