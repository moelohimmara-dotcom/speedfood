import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { creerClientAdmin } from "@/lib/db/admin";
import { RUBRIQUES_MESUREES, lireStatsRubrique, type RubriqueMesuree } from "@/lib/decouverte/apprentissage";
import { SEUIL_ACTIVATION, SEUIL_PAIRE, banditActif, tauxToucher, type StatBras } from "@/lib/menu/apprentissage";

/** Tableau de bord du lot 3 (01/12/2026) : uniquement des compteurs anonymes et des agrégats, jamais une personne. Lectures par la clé de service. */
const admin = () => creerClientAdmin() as unknown as SupabaseClient;

export interface LigneRubrique { rubrique: RubriqueMesuree; bras: { bras: string; stat: StatBras; taux: number | null }[]; total: StatBras; banditActif: boolean }
export interface TableauRecherche {
  recherches: { terme: string; nombre: number }[];
  rubriques: LigneRubrique[];
  paires: { restaurant: string; a: string; b: string; nombre: number }[];
  pairesTotal: number;
  seuils: { activation: number; paire: number };
}

export async function lireTableauRecherche(): Promise<TableauRecherche> {
  const depuis7 = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
  const [recherchesLues, pairesLues, ...stats] = await Promise.all([
    admin().from("recherches_sans_offre").select("terme, nombre").gte("jour", depuis7).limit(2000),
    admin()
      .from("paires_commandees")
      .select("nombre, restaurants(nom), a:menu_items!paires_commandees_article_a_fkey(nom), b:menu_items!paires_commandees_article_b_fkey(nom)", { count: "exact" })
      .order("nombre", { ascending: false })
      .limit(15),
    ...RUBRIQUES_MESUREES.map((r) => lireStatsRubrique(r)),
  ]);
  const cumul = new Map<string, number>();
  for (const l of (recherchesLues.data ?? []) as { terme: string; nombre: number }[]) cumul.set(l.terme, (cumul.get(l.terme) ?? 0) + l.nombre);
  const recherches = [...cumul.entries()].map(([terme, nombre]) => ({ terme, nombre })).sort((a, b) => b.nombre - a.nombre).slice(0, 30);
  const rubriques = RUBRIQUES_MESUREES.map((rubrique, i) => {
    const m = stats[i] as Map<string, StatBras>;
    const bras = [...m.entries()].map(([b, s]) => ({ bras: b, stat: s, taux: tauxToucher(s) })).sort((a, b) => b.stat.affiches - a.stat.affiches);
    const total = bras.reduce((t, x) => ({ affiches: t.affiches + x.stat.affiches, touches: t.touches + x.stat.touches }), { affiches: 0, touches: 0 });
    return { rubrique, bras, total, banditActif: banditActif(m) };
  });
  type LignePaire = { nombre: number; restaurants: { nom: string } | null; a: { nom: string } | null; b: { nom: string } | null };
  const paires = ((pairesLues.data ?? []) as unknown as LignePaire[]).map((p) => ({ restaurant: p.restaurants?.nom ?? "", a: p.a?.nom ?? "", b: p.b?.nom ?? "", nombre: p.nombre }));
  return { recherches, rubriques, paires, pairesTotal: pairesLues.count ?? paires.length, seuils: { activation: SEUIL_ACTIVATION, paire: SEUIL_PAIRE } };
}
