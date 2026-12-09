import Link from "next/link";
import { famillesAvecPhotos, type PlatPourFamille } from "@/lib/menu/familles-photos";
import { ordonnerParBandit } from "@/lib/menu/apprentissage";
import { lireStatsRubrique } from "@/lib/decouverte/apprentissage";
import { ZoneMesuree } from "./ZoneMesuree";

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
              {f.miniGnf ? <span className="familles-plats-prix">dès {f.miniGnf.toLocaleString("fr-FR")} GNF</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
    </ZoneMesuree>
  );
}
