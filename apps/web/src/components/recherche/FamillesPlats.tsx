import Link from "next/link";
import { FAMILLES_PLATS, famillesDuMoment, momentDeLaJournee, normaliserPourFamille } from "@/lib/menu/equivalences-plats";
import { ordonnerParBandit } from "@/lib/menu/apprentissage";
import { lireStatsRubrique } from "@/lib/decouverte/apprentissage";
import { ZoneMesuree } from "./ZoneMesuree";

/** Plat minimal pour choisir la photo d'une famille : un vrai plat du catalogue, disponible, avec sa photo. */
export interface PlatPourFamille {
  nom: string;
  photo: string | null;
  disponible: boolean;
}

/**
 * Photo de chaque famille : celle d'un plat RÉEL du catalogue qui en fait partie (disponible et photographié), jamais une image inventée.
 * Une famille sans plat dans le catalogue n'est pas proposée (elle mènerait à une recherche vide).
 */
export function famillesAvecPhotos(plats: Iterable<PlatPourFamille>): { cle: string; libelle: string; q: string; photo: string | null; duMoment: boolean }[] {
  const photos = new Map<string, string | null>();
  for (const p of plats) {
    const n = normaliserPourFamille(p.nom);
    for (const f of FAMILLES_PLATS) {
      if (!f.motif.test(n)) continue;
      const deja = photos.get(f.cle);
      if (deja === undefined || (deja === null && p.photo && p.disponible)) photos.set(f.cle, p.disponible && p.photo ? p.photo : null);
    }
  }
  // Lot 2 : les familles du moment d'abord (bouillie le matin, riz sauce à midi, braisés le soir), pour tous.
  return famillesDuMoment(FAMILLES_PLATS, new Date()).filter((f) => photos.has(f.cle)).map((f) => ({ cle: f.cle, libelle: f.libelle, q: f.q, photo: photos.get(f.cle) ?? null, duMoment: f.moments.includes(momentDeLaJournee(new Date())) }));
}

/**
 * Familles de plats en images (lot 1 de la recherche, 01/12/2026) : un geste pour lancer une recherche réelle (« Foutou, tô, foufou »
 * cherche « foutou » ; les plats voisins complètent). Liens simples : fonctionne sans JavaScript et au clavier.
 */
export async function FamillesPlats({ plats, titre }: { plats: Iterable<PlatPourFamille>; titre?: string }) {
  // Lot 3 : à l'intérieur des familles du moment (puis des autres), l'exploration réordonne selon ce que les visiteurs touchent vraiment.
  // Sans assez d'affichages mesurés, l'ordre reste celui du moment.
  const familles = ordonnerParBandit(famillesAvecPhotos(plats), (f) => f.cle, await lireStatsRubrique("familles"), Math.random, (f) => (f.duMoment ? 0 : 1));
  if (familles.length === 0) return null;
  return (
    <ZoneMesuree rubrique="familles">
    <nav aria-label={titre ?? "Familles de plats"} className="familles-plats">
      {titre ? <p className="familles-plats-titre">{titre}</p> : null}
      <ul>
        {familles.map((f) => (
          <li key={f.cle}>
            <Link href={`/recherche?q=${encodeURIComponent(f.q)}`} className="familles-plats-lien" data-bras={f.cle}>
              {f.photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- photo d'un plat du catalogue (Supabase Storage), déjà servie ailleurs.
                <img src={f.photo} alt="" width={56} height={56} loading="lazy" className="familles-plats-photo" />
              ) : (
                <span className="familles-plats-photo familles-plats-sans-photo" aria-hidden="true" />
              )}
              <span>{f.libelle}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
    </ZoneMesuree>
  );
}
