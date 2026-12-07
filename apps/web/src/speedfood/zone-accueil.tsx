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
              {/* eslint-disable-next-line @next/next/no-img-element -- vignette de 48 px, chargée à la demande */}
              {r.image ? <img src={adresseVignette(r.image)} alt="" loading="lazy" decoding="async" /> : <CookingPot size={24} aria-hidden="true" />}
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
