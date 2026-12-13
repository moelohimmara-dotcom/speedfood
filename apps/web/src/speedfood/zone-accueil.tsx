"use client";
/**
 * Accueil, nouveau design (lot C3) : la zone choisie à l'arrivée et la rangée « Ouvert maintenant », établissements de la zone
 * d'abord. Le cookie est lu dans le navigateur seulement : le rendu serveur reste le même pour tous les visiteurs sans session
 * (micro-cache du Worker), puis la page se range selon la zone. Aucun établissement n'est retiré de la rangée.
 */
import { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import CookingPot from "lucide-react/icons/cooking-pot";
import MapPin from "lucide-react/icons/map-pin";
import { dansLaZone, lireZoneCookie, zoneDAbord, type RattachementZone } from "@/lib/site/zone-choisie";
import { adresseVignette } from "@/lib/menu/vignette-photo";
import { cartesPourZone, type PrixAccueil } from "@/lib/site/prix-accueil";

export interface OuvertAccueil extends RattachementZone {
  id: string;
  nom: string;
  lieu: string;
  image: string | null;
}

/** La rangée montre 10 établissements, comme avant le lot C3. */
const MAX_RANGEE = 10;

const sAbonner = () => () => undefined;
const lireCookies = () => document.cookie;
const aucunCookie = () => null;

function useZone() {
  // Pas d'abonnement : le cookie ne change que sur la page d'arrivée, qui ramène ensuite ici.
  const cookies = useSyncExternalStore(sAbonner, lireCookies, aucunCookie);
  return useMemo(() => lireZoneCookie(cookies), [cookies]);
}

/** Ligne de la zone : « Kipé · Changer », ou l'invitation à choisir (même hauteur, pour que rien ne bouge au chargement). */
export function LigneZone() {
  const zone = useZone();
  return (
    <div className="sf-zone-ligne">
      <MapPin size={18} aria-hidden="true" />
      {zone && zone !== "aucune" ? (
        <>
          <span>Autour de <b>{zone.nom}</b></span>
          <Link href="/arrivee?etape=quartier" className="sf-lien" aria-label={`Changer de quartier (actuellement ${zone.nom})`}>Changer</Link>
        </>
      ) : (
        <Link href={zone === "aucune" ? "/arrivee?etape=quartier" : "/arrivee"} className="sf-lien">Choisir mon quartier</Link>
      )}
    </div>
  );
}

/** Aperçu de 3 prix (la comparaison complète est sur /recherche) : ceux de la zone choisie s'il y a de quoi comparer, sinon ceux de tout le pays. */
export function ApercuPrix({ prix }: { prix: PrixAccueil }) {
  const zone = useZone();
  const choisie = zone && zone !== "aucune" ? zone : null;
  const { cartes, local } = useMemo(() => cartesPourZone(prix, choisie), [prix, choisie]);
  if (cartes.length === 0) return null;
  return (
    <section className="sf-section" aria-labelledby="sf-prix">
      <div className="sf-section__titre">
        <h2 id="sf-prix" className="ti-t2">{local && choisie ? `Les prix à ${choisie.nom}` : "Quelques prix"}</h2>
        <Link href="/recherche" className="sf-lien">Comparer</Link>
      </div>
      {choisie && !local ? <p className="ti-petit ti-doux">Pas encore assez de prix à {choisie.nom} pour comparer.</p> : null}
      <div className="sf-apercu-prix">
        {cartes.slice(0, 3).map((c) => (
          <Link key={c.nom} href={`/recherche?q=${encodeURIComponent(c.nom)}`} className="sf-prix">
            {/* eslint-disable-next-line @next/next/no-img-element -- vignette chargée à la demande */}
            <img src={adresseVignette(c.photo)} alt="" loading="lazy" decoding="async" />
            <span className="sf-prix__texte">
              <span className="sf-prix__nom">{c.nom}</span>
              <span className="sf-prix__montant">dès {c.mini.toLocaleString("fr-FR")} GNF</span>
              <span className="sf-proche__info">{c.adresses} adresses{c.aConfirmer ? " · prix à confirmer" : ""}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/** « Ouvrent bientôt » : affiché quand presque tout est fermé ; la zone choisie d'abord. */
export function ListeBientot({ adresses }: { adresses: (OuvertAccueil & { quand: string })[] }) {
  const zone = useZone();
  const choisie = zone && zone !== "aucune" ? zone : null;
  const liste = useMemo(() => zoneDAbord(adresses, choisie).slice(0, 3), [adresses, choisie]);
  return (
    <div className="sf-bientot">
      {liste.map((r) => (
        <Link key={r.id} href={`/restaurants/${r.id}`} className="sf-bientot__ligne">
          <span className="sf-bientot__image">
            {/* eslint-disable-next-line @next/next/no-img-element -- vignette chargée à la demande */}
            {r.image ? <img src={adresseVignette(r.image)} alt="" loading="lazy" decoding="async" /> : <CookingPot size={24} aria-hidden="true" />}
          </span>
          <span>
            <span className="sf-proche__nom">{r.nom}</span>
            <span className="sf-proche__info">{r.quand} · {r.lieu}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}

export function RangeeOuverts({ ouverts }: { ouverts: OuvertAccueil[] }) {
  const zone = useZone();
  const choisie = zone && zone !== "aucune" ? zone : null;
  const rangee = useMemo(() => zoneDAbord(ouverts, choisie).slice(0, MAX_RANGEE), [ouverts, choisie]);
  const aucunDansLaZone = choisie !== null && ouverts.length > 0 && !ouverts.some((r) => dansLaZone(r, choisie));
  if (ouverts.length === 0) return <p className="ti-petit ti-doux">Aucun établissement n&apos;est ouvert en ce moment.</p>;
  return (
    <>
      {aucunDansLaZone ? <p className="ti-petit ti-doux">Aucun établissement n&apos;est ouvert à {choisie.nom} en ce moment. Voici les autres.</p> : null}
      <div className="sf-rangee">
        {rangee.map((r) => (
          <Link key={r.id} href={`/restaurants/${r.id}`} className="sf-proche">
            <span className="sf-proche__image">
              {/* eslint-disable-next-line @next/next/no-img-element -- vignette chargée à la demande */}
              {r.image ? <img src={adresseVignette(r.image)} alt="" loading="lazy" decoding="async" /> : <CookingPot size={32} aria-hidden="true" />}
            </span>
            <div>
              <div className="sf-proche__nom">{r.nom}</div>
              <div className="sf-proche__info"><span className="sf-ouvert">Ouvert</span> · {r.lieu}</div>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
