"use client";
/**
 * Arrivée au nouveau design (lot C3, maquette D écrans 27 à 29) : présentation, choix du quartier, puis, seulement si la personne
 * le demande, explication AVANT la demande de localisation du navigateur. Le choix est gardé dans un cookie du navigateur
 * (voir lib/site/zone-choisie.ts) ; la position, elle, n'est jamais gardée : elle est envoyée une fois à /api/zone/position,
 * qui l'arrondit, la fait nommer par OpenStreetMap (Nominatim), la rattache à une zone enregistrée puis l'oublie.
 */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import MapPin from "lucide-react/icons/map-pin";
import LocateFixed from "lucide-react/icons/locate-fixed";
import { Alerte } from "@/takeit/composants";
import { LogoSpeedfood } from "@/takeit/logo-speedfood";
import { ligneCookieZone, serialiserZone, type ZoneMemorisee } from "@/lib/site/zone-choisie";

export interface OptionArrivee {
  niveau: "commune" | "quartier";
  id: string;
  slug: string;
  nom: string;
  /** Commune d'un quartier, ville ou préfecture d'une commune. */
  contexte: string;
  alias?: string[];
  restaurants: number;
}

type Etape = "accueil" | "quartier" | "localisation";
type EtatPosition = "repos" | "recherche" | "refusee" | "indisponible" | "introuvable" | "hors-guinee" | "erreur" | "trop-large";

const MESSAGES_POSITION: Record<Exclude<EtatPosition, "repos" | "recherche" | "trop-large">, string> = {
  refusee: "La localisation n'a pas été autorisée. Choisissez votre quartier dans la liste.",
  indisponible: "Votre téléphone n'a pas pu donner sa position. Choisissez votre quartier dans la liste.",
  introuvable: "Votre position ne correspond à aucune zone Speedfood pour le moment. Choisissez votre quartier dans la liste.",
  "hors-guinee": "Votre position est en dehors de la Guinée. Choisissez votre quartier dans la liste.",
  erreur: "Le service de localisation ne répond pas pour le moment. Choisissez votre quartier dans la liste.",
};

const MAX_LISTE = 8;

/** Compare sans accents ni casse (« kipe » trouve « Kipé »). */
function normaliser(texte: string): string {
  return texte.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

function memoriser(zone: ZoneMemorisee | "aucune") {
  const valeur = serialiserZone(zone);
  if (valeur) document.cookie = ligneCookieZone(valeur, window.location.protocol === "https:");
}

export function ArriveeSpeedfood({ options, positionPermise, etapeInitiale, suite }: { options: OptionArrivee[]; positionPermise: boolean; etapeInitiale: "accueil" | "quartier"; suite: string }) {
  const routeur = useRouter();
  const idRecherche = useId();
  const titre = useRef<HTMLHeadingElement>(null);
  const [etape, setEtape] = useState<Etape>(etapeInitiale);
  const [saisie, setSaisie] = useState("");
  const [choisie, setChoisie] = useState<OptionArrivee | null>(null);
  const [position, setPosition] = useState<EtatPosition>("repos");
  // Zone large trouvée par la position (préfecture, région) : on la nomme, la personne précise son quartier.
  const [zoneLarge, setZoneLarge] = useState("");
  const premierRendu = useRef(true);

  // Chaque étape remplace la précédente : le focus va sur son titre, pour qu'un lecteur d'écran l'annonce.
  useEffect(() => {
    if (premierRendu.current) {
      premierRendu.current = false;
      return;
    }
    titre.current?.focus();
  }, [etape]);

  const liste = useMemo(() => {
    const cherche = normaliser(saisie);
    const avecRestaurants = (o: OptionArrivee) => (o.restaurants > 0 ? 0 : 1);
    if (!cherche) {
      // Sans saisie : les quartiers où l'on peut déjà commander, les plus fournis d'abord.
      return options
        .filter((o) => o.niveau === "quartier" && o.restaurants > 0)
        .sort((a, b) => b.restaurants - a.restaurants || a.nom.localeCompare(b.nom, "fr"))
        .slice(0, MAX_LISTE);
    }
    const noms = (o: OptionArrivee) => [o.nom, ...(o.alias ?? [])].map(normaliser);
    const rang = (o: OptionArrivee) => (noms(o).some((n) => n.startsWith(cherche)) ? 0 : 1);
    const ordre = (a: OptionArrivee, b: OptionArrivee) => avecRestaurants(a) - avecRestaurants(b) || (a.niveau === b.niveau ? 0 : a.niveau === "quartier" ? -1 : 1) || a.nom.localeCompare(b.nom, "fr");
    const parNom = options.filter((o) => noms(o).some((n) => n.includes(cherche)));
    const vus = new Set(parNom);
    // Puis les quartiers de la commune cherchée (« ratoma » montre aussi Kipé).
    const parCommune = options.filter((o) => !vus.has(o) && o.niveau === "quartier" && normaliser(o.contexte).includes(cherche));
    return [...parNom.sort((a, b) => rang(a) - rang(b) || ordre(a, b)), ...parCommune.sort(ordre)].slice(0, MAX_LISTE);
  }, [saisie, options]);

  function terminer(zone: OptionArrivee | "aucune") {
    memoriser(zone === "aucune" ? "aucune" : { niveau: zone.niveau, id: zone.id, slug: zone.slug, nom: zone.nom });
    // replace : le bouton retour ne ramène pas sur l'arrivée déjà terminée.
    routeur.replace(suite);
  }

  function localiser() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setPosition("indisponible");
      setEtape("quartier");
      return;
    }
    setPosition("recherche");
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        try {
          const reponse = await fetch("/api/zone/position", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ latitude: p.coords.latitude, longitude: p.coords.longitude }),
          });
          if (!reponse.ok) throw new Error("service");
          const donnees: { zone: { niveau: string; slug: string; nom?: string } | null; horsGuinee?: boolean } = await reponse.json();
          const trouvee = donnees.zone ? options.find((o) => o.niveau === donnees.zone?.niveau && o.slug === donnees.zone?.slug) : undefined;
          if (trouvee) {
            setChoisie(trouvee);
            setPosition("repos");
          } else {
            // Zone trouvée mais plus large qu'une commune (préfecture, région) : on la nomme. Aucune : la personne choisit à la main.
            const large = donnees.zone && (donnees.zone.niveau === "prefecture" || donnees.zone.niveau === "region") ? (donnees.zone.nom ?? "").trim() : "";
            setZoneLarge(large);
            setPosition(large ? "trop-large" : donnees.horsGuinee ? "hors-guinee" : "introuvable");
          }
        } catch {
          setPosition("erreur");
        }
        setEtape("quartier");
      },
      (erreur) => {
        setPosition(erreur.code === erreur.PERMISSION_DENIED ? "refusee" : "indisponible");
        setEtape("quartier");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }

  if (etape === "accueil") {
    return (
      <main className="sf-arrivee">
        <LogoSpeedfood hauteur={32} />
        <div className="sf-arrivee__corps">
          <p className="ti-petit ti-doux">Étape 1 sur 2</p>
          <h1 ref={titre} tabIndex={-1} className="ti-t1 sf-arrivee__titre">Le bon <em>prix</em>,<br />près de chez vous</h1>
          <p>Comparez le prix d&apos;un même plat dans votre quartier, puis commandez, appelez ou passez sur place.</p>
        </div>
        <div className="sf-arrivee__actions">
          <button type="button" className="ti-btn ti-btn--principal ti-btn--large" onClick={() => setEtape("quartier")}>Suivant</button>
          <button type="button" className="ti-btn ti-btn--contour ti-btn--large" onClick={() => terminer("aucune")}>Passer</button>
        </div>
      </main>
    );
  }

  if (etape === "localisation") {
    return (
      <main className="sf-arrivee">
        <LogoSpeedfood hauteur={32} />
        <div className="sf-arrivee__corps">
          <span className="sf-arrivee__icone"><LocateFixed size={32} aria-hidden="true" /></span>
          <h1 ref={titre} tabIndex={-1} className="ti-t1 sf-arrivee__titre">Trouver les plats<br /><em>autour</em> de vous</h1>
          <ol className="sf-arrivee__points">
            <li>Votre position sert une seule fois à trouver votre quartier.</li>
            <li>Arrondie à environ 100 mètres, elle est envoyée au service de cartographie OpenStreetMap, qui en donne le nom, puis oubliée : Speedfood ne la garde pas.</li>
            <li>Elle n&apos;est jamais transmise aux établissements. <Link href="/confidentialite" className="sf-lien-texte">En savoir plus</Link></li>
          </ol>
          <p className="ti-petit ti-doux">Votre téléphone va vous demander l&apos;autorisation. Vous pouvez refuser : vous choisirez votre quartier dans la liste.</p>
        </div>
        {position === "recherche" ? <p className="ti-doux" role="status">Recherche de votre quartier…</p> : null}
        <div className="sf-arrivee__actions">
          <button type="button" className="ti-btn ti-btn--principal ti-btn--large" disabled={position === "recherche"} onClick={localiser}>Autoriser la localisation</button>
          <button type="button" className="ti-btn ti-btn--contour ti-btn--large" onClick={() => setEtape("quartier")}>Choisir mon quartier</button>
        </div>
      </main>
    );
  }

  return (
    <main className="sf-arrivee">
      <LogoSpeedfood hauteur={32} />
      <div className="sf-arrivee__corps">
        {etapeInitiale === "accueil" ? <p className="ti-petit ti-doux">Étape 2 sur 2</p> : null}
        <h1 ref={titre} tabIndex={-1} className="ti-t1 sf-arrivee__titre">Où êtes-<em>vous</em>&nbsp;?</h1>
        <p className="ti-doux">Les prix et les délais dépendent du quartier.</p>
      </div>
      {positionPermise ? (
        <button type="button" className="ti-btn ti-btn--secondaire ti-btn--large" onClick={() => { setPosition("repos"); setEtape("localisation"); }}>
          <MapPin size={20} aria-hidden="true" /> Utiliser ma position
        </button>
      ) : null}
      {/* Message de la localisation : il arrive avec le changement d'étape ; le focus va sur le titre, le message se lit juste après. */}
      <div aria-live="polite">
        {position === "trop-large" ? <Alerte type="info" titre={`Vous êtes dans la zone de ${zoneLarge}. Choisissez votre quartier dans la liste.`} /> : null}
        {position !== "repos" && position !== "recherche" && position !== "trop-large" ? <Alerte type="attention" titre={MESSAGES_POSITION[position]} /> : null}
      </div>
      <div className="sf-arrivee__recherche">
        <label htmlFor={idRecherche} className="ti-t3">{positionPermise ? "Ou cherchez votre quartier" : "Cherchez votre quartier"}</label>
        <input id={idRecherche} type="search" className="ti-saisie" value={saisie} onChange={(e) => setSaisie(e.target.value)} placeholder="Kipé, Matoto, Kaloum…" autoComplete="off" />
      </div>
      <fieldset className="sf-arrivee__liste">
        <legend className="ti-masque">{saisie ? "Quartiers et communes trouvés" : "Quartiers"}</legend>
        {liste.length === 0 ? (
          <p className="ti-doux" role="status">{saisie ? "Aucun quartier ne correspond. Essayez une autre orthographe ou le nom de la commune." : "Cherchez votre quartier ou votre commune."}</p>
        ) : (
          liste.map((o) => (
            <label key={`${o.niveau}-${o.id}`} className="sf-arrivee__option">
              <input type="radio" name="sf-zone" checked={choisie?.id === o.id && choisie.niveau === o.niveau} onChange={() => setChoisie(o)} />
              <span className="sf-arrivee__option-nom">{o.nom}</span>{" "}
              <span className="ti-petit ti-doux">{o.niveau === "commune" ? `Commune, ${o.contexte}` : o.contexte}</span>
            </label>
          ))
        )}
      </fieldset>
      {choisie && !liste.some((o) => o.id === choisie.id && o.niveau === choisie.niveau) ? (
        <p className="ti-doux" role="status">Choisi : <b>{choisie.nom}</b> ({choisie.niveau === "commune" ? `commune, ${choisie.contexte}` : choisie.contexte}).</p>
      ) : null}
      <div className="sf-arrivee__actions">
        <button type="button" className="ti-btn ti-btn--principal ti-btn--large sf-arrivee__continuer" disabled={!choisie} onClick={() => choisie && terminer(choisie)}>
          {choisie ? `Continuer avec ${choisie.nom}` : "Choisissez un quartier"}
        </button>
        {etapeInitiale === "accueil" ? (
          <button type="button" className="ti-btn ti-btn--contour ti-btn--large" onClick={() => terminer("aucune")}>Passer</button>
        ) : (
          // Venu de « Changer » : on repart sans rien changer.
          <button type="button" className="ti-btn ti-btn--contour ti-btn--large" onClick={() => routeur.replace(suite)}>Annuler</button>
        )}
      </div>
    </main>
  );
}
