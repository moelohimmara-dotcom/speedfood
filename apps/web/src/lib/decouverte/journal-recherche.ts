import "server-only";
import { creerClientPublic } from "@/lib/db/public";
import { normaliserNom } from "@/lib/menu/types-plats";

/**
 * Journal ANONYME des recherches sans offre du plat (lot 1 de la recherche, 01/12/2026) : terme normalisé et quartier choisi, comptés par
 * jour (table `recherches_sans_offre`). Aucune donnée personnelle. Ne lève jamais : un échec (table absente, réseau) est seulement signalé.
 */
export async function noterRechercheSansOffre(terme: string, quartierId: string | null): Promise<void> {
  const t = normaliserNom(terme).slice(0, 60);
  if (t.length < 2) return;
  try {
    const { error } = await creerClientPublic().rpc("fn_noter_recherche_sans_offre", { p_terme: t, p_quartier: quartierId });
    if (error) console.error("journal_recherche_echec", { code: error.code });
  } catch {
    console.error("journal_recherche_echec", { code: "exception" });
  }
}
