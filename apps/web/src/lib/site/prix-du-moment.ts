/**
 * « Les prix du moment » (recherche sans terme, 09/12/2026) : un plat, ses prix d'une adresse à l'autre. Pur, testé (scripts/tests/prix-du-moment.test.mts).
 * Même règle que l'accueil : seulement des plats au NOM IDENTIQUE, jamais boissons ni à-côtés, au moins 3 adresses, un type de plat et une photo une seule fois.
 * Avec un quartier, le total compte la livraison de l'adresse la moins chère livrable ; sans quartier, jamais « livraison comprise ».
 * Un prix non reconfirmé depuis plus de 7 jours (décision du 05/12/2026) est dit « à confirmer » : on regarde le prix de l'adresse retenue.
 */
import { estRepas } from "../menu/offres-recherche";
import { normaliserNom, typeDePlat } from "../menu/types-plats";
import { vraiePhoto } from "./photos-accueil";

export interface ArticlePrix { nom: string; prixGnf: number; disponible: boolean; photo?: string | null; restaurantId: string; aConfirmer?: boolean }
export interface CartePrixMoment {
  nom: string;
  photo: string | null;
  adresses: number;
  miniGnf: number;
  maxiGnf: number;
  /** Prix (hors livraison) de l'adresse retenue : la moins chère livrée avec un quartier, la moins chère sinon. */
  retenuGnf: number;
  /** Lieu de l'adresse retenue. */
  ou: string;
  /** Le prix de l'adresse retenue n'a pas été reconfirmé à temps. */
  aConfirmer: boolean;
  /** Avec quartier : livraison de l'adresse retenue et total ; `null` si aucune adresse ne livre ce quartier. */
  fraisGnf: number | null;
  totalGnf: number | null;
  /** Avec budget : le total (ou le prix, sans quartier) tient-il ? `null` sans budget. */
  dansBudget: boolean | null;
  /** Montant qui sert au classement et au budget : le total livré avec un quartier (`null` si rien ne livre), le prix seul sinon. */
  aComparerGnf: number | null;
}

const MIN_ADRESSES = 3;
const MAX_CARTES = 6;

export function prixDuMoment(
  articles: Iterable<ArticlePrix>,
  lieuDe: (restaurantId: string) => string | null,
  fraisVers: ((restaurantId: string, prixGnf: number) => number | null) | null,
  budgetGnf: number | null,
  options: { livreesSeulement?: boolean } = {},
): CartePrixMoment[] {
  const groupes = new Map<string, { nom: string; photo: string | null; offres: Map<string, { prix: number; vieux: boolean }> }>();
  for (const a of articles) {
    if (!a.disponible || !Number.isSafeInteger(a.prixGnf) || a.prixGnf <= 0 || !estRepas(a.nom)) continue;
    // « Les prix livrés à … » : seules les adresses qui livrent ce quartier entrent dans le compte et la fourchette.
    if (options.livreesSeulement && fraisVers && fraisVers(a.restaurantId, a.prixGnf) === null) continue;
    const cle = normaliserNom(a.nom);
    const g = groupes.get(cle) ?? { nom: a.nom.trim(), photo: null, offres: new Map<string, { prix: number; vieux: boolean }>() };
    g.photo ??= vraiePhoto(a.photo);
    const deja = g.offres.get(a.restaurantId);
    if (!deja || a.prixGnf < deja.prix) g.offres.set(a.restaurantId, { prix: a.prixGnf, vieux: a.aConfirmer === true });
    groupes.set(cle, g);
  }
  const cartes: CartePrixMoment[] = [];
  for (const g of groupes.values()) {
    if (g.offres.size < MIN_ADRESSES) continue;
    const prix = [...g.offres.values()].map((o) => o.prix);
    const [idMini] = [...g.offres].reduce((m, o) => (o[1].prix < m[1].prix ? o : m));
    let livrable: { id: string; frais: number; total: number } | null = null;
    if (fraisVers) {
      for (const [id, o] of g.offres) {
        const f = fraisVers(id, o.prix);
        if (f !== null && (!livrable || o.prix + f < livrable.total)) livrable = { id, frais: f, total: o.prix + f };
      }
    }
    const miniGnf = Math.min(...prix);
    const aComparerGnf = fraisVers ? livrable?.total ?? null : miniGnf;
    const retenu = livrable?.id ?? idMini;
    cartes.push({
      nom: g.nom, photo: g.photo, adresses: g.offres.size, miniGnf, maxiGnf: Math.max(...prix), retenuGnf: livrable ? livrable.total - livrable.frais : miniGnf,
      ou: lieuDe(retenu) ?? "", aConfirmer: g.offres.get(retenu)?.vieux ?? false, fraisGnf: livrable?.frais ?? null, totalGnf: livrable?.total ?? null,
      dansBudget: budgetGnf === null ? null : aComparerGnf !== null && aComparerGnf <= budgetGnf, aComparerGnf,
    });
  }
  const ordre = budgetGnf === null
    ? cartes.sort((a, b) => b.adresses - a.adresses || a.nom.localeCompare(b.nom, "fr"))
    : cartes.sort((a, b) => Number(b.dansBudget) - Number(a.dansBudget) || (a.aComparerGnf ?? Infinity) - (b.aComparerGnf ?? Infinity) || a.nom.localeCompare(b.nom, "fr"));
  const types = new Set<string>();
  const photos = new Set<string>();
  const sortie: CartePrixMoment[] = [];
  for (const c of ordre) {
    const type = typeDePlat(c.nom) ?? c.nom;
    if (types.has(type) || (c.photo && photos.has(c.photo))) continue;
    types.add(type);
    if (c.photo) photos.add(c.photo);
    sortie.push(c);
    if (sortie.length === MAX_CARTES) break;
  }
  return sortie;
}
