// Pur, sans dépendance : testable seul (npm run test:unit). Voir docs/AIDE-AU-CHOIX.md.

/**
 * « Aide-moi à choisir » : à partir de la position et du budget d'un client, propose quelques restaurants du moins cher au plus
 * huppé. Règles de fond :
 *  - la GAMME d'un restaurant vient de ses prix réels (prix typique = médiane de ses plats disponibles) comparés à des seuils en GNF
 *    réglés par l'exploitation ; une gamme VALIDÉE par l'exploitation (à la demande du restaurateur) l'emporte ;
 *  - seuls les restaurants ouverts, qui acceptent des commandes, proches (rayon) et dont au moins un plat tient dans le budget
 *    (ou le dépasse d'une marge annoncée) sont proposés : aucun signal inventé, aucune promotion payante ;
 *  - quand il y a plus de restaurants que de places, la sélection couvre toutes les gammes (le plus proche de chaque gamme d'abord),
 *    puis l'affichage est trié du moins cher au plus huppé.
 */

export type Gamme = "economique" | "intermediaire" | "haut_de_gamme" | "premium";

export const GAMMES: readonly Gamme[] = ["economique", "intermediaire", "haut_de_gamme", "premium"];

export const LIBELLES_GAMME: Record<Gamme, string> = {
  economique: "Économique",
  intermediaire: "Intermédiaire",
  haut_de_gamme: "Haut de gamme",
  premium: "Premium",
};

export function estGamme(valeur: unknown): valeur is Gamme {
  return typeof valeur === "string" && (GAMMES as readonly string[]).includes(valeur);
}

export function rangGamme(g: Gamme): number {
  return GAMMES.indexOf(g);
}

/** Bornes hautes INCLUSES (GNF) du prix typique : au-delà de la dernière, c'est « Premium ». */
export interface SeuilsGamme {
  economiqueJusqua: number;
  intermediaireJusqua: number;
  hautDeGammeJusqua: number;
}

export const SEUILS_PAR_DEFAUT: SeuilsGamme = { economiqueJusqua: 25_000, intermediaireJusqua: 50_000, hautDeGammeJusqua: 100_000 };

export function seuilsValides(s: SeuilsGamme): boolean {
  const v = [s.economiqueJusqua, s.intermediaireJusqua, s.hautDeGammeJusqua];
  return v.every((x) => Number.isInteger(x) && x >= 1000 && x <= 10_000_000) && v[0] < v[1] && v[1] < v[2];
}

/** Gamme déduite du prix typique ; `null` sans prix (jamais de gamme inventée). */
export function gammeAutomatique(prixTypique: number | null, seuils: SeuilsGamme = SEUILS_PAR_DEFAUT): Gamme | null {
  if (prixTypique === null || !Number.isFinite(prixTypique) || prixTypique <= 0) return null;
  if (prixTypique <= seuils.economiqueJusqua) return "economique";
  if (prixTypique <= seuils.intermediaireJusqua) return "intermediaire";
  if (prixTypique <= seuils.hautDeGammeJusqua) return "haut_de_gamme";
  return "premium";
}

/** La gamme validée par l'exploitation l'emporte sur le calcul. */
export function gammeEffective(automatique: Gamme | null, validee: Gamme | null): Gamme | null {
  return validee ?? automatique;
}

// ---------------------------------------------------------------- budget

export const BUDGET_MIN_GNF = 5_000;
export const BUDGET_MAX_GNF = 1_000_000;

/** Budget par personne : entier en GNF, borné. */
export function budgetValide(valeur: unknown): valeur is number {
  return typeof valeur === "number" && Number.isInteger(valeur) && valeur >= BUDGET_MIN_GNF && valeur <= BUDGET_MAX_GNF;
}

export interface CandidatChoix {
  id: string;
  nom: string;
  ouvert: boolean;
  accepteCommandes: boolean;
  /** Prix (GNF, promo comprise) des plats DISPONIBLES. */
  prixPlats: number[];
  /** Distance estimée au client ; `null` si elle ne peut pas être calculée. */
  distanceKm: number | null;
  /** Vrai si la distance part du centre du quartier du restaurant (sans coordonnées propres) : affichée « environ ». */
  distanceApprochee?: boolean;
  /** Même quartier ou même commune que le client : permet de proposer un restaurant sans coordonnées. */
  memeZone: boolean;
  gamme: Gamme | null;
  noteMoyenne: number | null;
  avisTotal: number;
}

export interface ParametresChoix {
  budgetGnf: number;
  rayonKm: number;
  /** Dépassement toléré, en pourcentage du budget, pour la section « un peu au-dessus ». */
  margeAuDessusPct: number;
  /** Nombre maximal de propositions. */
  max: number;
}

export type GroupeChoix = "dans_budget" | "un_peu_au_dessus";

export const LIBELLES_GROUPE_CHOIX: Record<GroupeChoix, string> = {
  dans_budget: "Dans votre budget",
  un_peu_au_dessus: "Un peu au-dessus de votre budget",
};

export interface Proposition {
  id: string;
  nom: string;
  groupe: GroupeChoix;
  gamme: Gamme | null;
  prixMin: number;
  prixTypique: number;
  platsDansBudget: number;
  distanceKm: number | null;
  /** Phrases courtes et vérifiables qui expliquent pourquoi ce restaurant est proposé. */
  raisons: string[];
}

export function mediane(valeurs: readonly number[]): number {
  const t = [...valeurs].sort((a, b) => a - b);
  const m = Math.floor(t.length / 2);
  return t.length % 2 === 1 ? t[m] : Math.round((t[m - 1] + t[m]) / 2);
}

function formaterGnf(n: number): string {
  return `${Math.round(n).toLocaleString("fr-FR")} GNF`;
}

function arrondiDistance(km: number): string {
  return km < 1 ? "moins d'1 km" : `${(Math.round(km * 10) / 10).toLocaleString("fr-FR")} km`;
}

/** Évalue un candidat : `null` s'il ne peut pas être proposé. */
function evaluer(c: CandidatChoix, p: ParametresChoix): Proposition | null {
  if (!c.ouvert || !c.accepteCommandes) return null;
  const prix = c.prixPlats.filter((x) => Number.isFinite(x) && x > 0);
  if (prix.length === 0) return null; // sans prix, impossible de juger le budget
  // Position : une distance connue doit tenir dans le rayon ; sans distance, il faut au moins la même zone.
  if (c.distanceKm !== null) {
    if (c.distanceKm > p.rayonKm) return null;
  } else if (!c.memeZone) {
    return null;
  }
  const prixMin = Math.min(...prix);
  const plafond = Math.floor(p.budgetGnf * (1 + p.margeAuDessusPct / 100));
  const dansBudget = prix.filter((x) => x <= p.budgetGnf).length;
  let groupe: GroupeChoix;
  if (dansBudget > 0) groupe = "dans_budget";
  else if (prixMin <= plafond) groupe = "un_peu_au_dessus";
  else return null;

  const raisons: string[] = [];
  if (c.distanceKm !== null) raisons.push(`${c.distanceApprochee && c.distanceKm >= 1 ? "À environ" : "À"} ${arrondiDistance(c.distanceKm)} de vous`);
  else raisons.push("Dans votre zone");
  if (groupe === "dans_budget") raisons.push(`${dansBudget} plat${dansBudget > 1 ? "s" : ""} dans votre budget, dès ${formaterGnf(prixMin)}`);
  else raisons.push(`Plats dès ${formaterGnf(prixMin)}, soit ${formaterGnf(prixMin - p.budgetGnf)} de plus que votre budget`);
  if (c.noteMoyenne !== null) raisons.push(`Noté ${c.noteMoyenne.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} sur ${c.avisTotal} avis`);

  return {
    id: c.id,
    nom: c.nom,
    groupe,
    gamme: c.gamme,
    prixMin,
    prixTypique: mediane(prix),
    platsDansBudget: dansBudget,
    distanceKm: c.distanceKm,
    raisons,
  };
}

const compare = (a: Proposition, b: Proposition): number =>
  a.prixTypique - b.prixTypique || (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity) || a.id.localeCompare(b.id);

/**
 * Propositions du moins cher au plus huppé. Les restaurants « dans le budget » passent avant ceux « un peu au-dessus » ; à l'intérieur
 * d'un groupe, tri par prix typique croissant. Si la liste est plus longue que `max`, on retient en priorité le plus proche de chaque
 * gamme (tour à tour), pour que le client voie tout l'éventail et pas seulement les moins chers.
 */
export function proposer(candidats: readonly CandidatChoix[], params: ParametresChoix): Proposition[] {
  const evaluees = candidats.map((c) => evaluer(c, params)).filter((x): x is Proposition => x !== null);
  const max = Math.max(1, Math.floor(params.max));
  let retenues = evaluees;
  if (evaluees.length > max) {
    const parGamme = new Map<string, Proposition[]>();
    for (const e of evaluees) {
      const cle = e.groupe + ":" + (e.gamme ?? "inconnue");
      parGamme.set(cle, [...(parGamme.get(cle) ?? []), e]);
    }
    // Dans chaque paquet : le plus proche d'abord ; groupe « dans le budget » avant « au-dessus ».
    const paquets = [...parGamme.entries()]
      .sort(([a], [b]) => (a.startsWith("dans_budget") === b.startsWith("dans_budget") ? a.localeCompare(b) : a.startsWith("dans_budget") ? -1 : 1))
      .map(([, liste]) => [...liste].sort((x, y) => (x.distanceKm ?? Infinity) - (y.distanceKm ?? Infinity) || x.prixTypique - y.prixTypique || x.id.localeCompare(y.id)));
    retenues = [];
    for (let tour = 0; retenues.length < max && paquets.some((p) => p.length > tour); tour++) {
      for (const p of paquets) {
        if (retenues.length >= max) break;
        if (p[tour]) retenues.push(p[tour]);
      }
    }
  }
  const ordreGroupe: Record<GroupeChoix, number> = { dans_budget: 0, un_peu_au_dessus: 1 };
  return retenues.sort((a, b) => ordreGroupe[a.groupe] - ordreGroupe[b.groupe] || compare(a, b));
}

// ---------------------------------------------------------------- questionnaire (lot C5e, compléments client écrans 2 et 3)

/** Poids du classement du questionnaire, réglés dans la console : entiers de 0 à 10, seule leur proportion compte. */
export interface PoidsQuestionnaire {
  prix: number;
  distance: number;
  note: number;
}

export const POIDS_PAR_DEFAUT: PoidsQuestionnaire = { prix: 3, distance: 2, note: 2 };
export const NB_PROPOSITIONS_QUESTIONNAIRE_PAR_DEFAUT = 3;

export function poidsValides(p: PoidsQuestionnaire): boolean {
  const ok = (x: number) => Number.isInteger(x) && x >= 0 && x <= 10;
  return ok(p.prix) && ok(p.distance) && ok(p.note) && p.prix + p.distance + p.note > 0;
}

/** Ce qui compte le plus pour le client (dernière question) : son critère pèse double. */
export type Priorite = "prix" | "distance" | "note";
export const PRIORITES: readonly Priorite[] = ["prix", "distance", "note"];
export function estPriorite(v: unknown): v is Priorite {
  return typeof v === "string" && (PRIORITES as readonly string[]).includes(v);
}

export interface TrancheBudget {
  cle: "petit" | "moyen" | "large";
  /** Libellé en GNF, tiré des seuils de la console : jamais de montant figé dans le code. */
  libelle: string;
  /** Budget envoyé à la recherche (borne haute de la tranche). */
  budgetGnf: number;
}

/** Trois tranches de budget dérivées des seuils des gammes : jusqu'au seuil économique, jusqu'à l'intermédiaire, au-delà. */
export function tranchesBudget(s: SeuilsGamme): TrancheBudget[] {
  const g = (n: number) => formaterGnf(n);
  return [
    { cle: "petit", libelle: `Jusqu'à ${g(s.economiqueJusqua)}`, budgetGnf: s.economiqueJusqua },
    { cle: "moyen", libelle: `De ${g(s.economiqueJusqua)} à ${g(s.intermediaireJusqua)}`, budgetGnf: s.intermediaireJusqua },
    // « Plus de » : aucun plafond caché (le seuil haut de gamme écarterait les adresses premium).
    { cle: "large", libelle: `Plus de ${g(s.intermediaireJusqua)}`, budgetGnf: BUDGET_MAX_GNF },
  ];
}

/** Moment du repas, à l'heure de Conakry (UTC) : « ce matin », « ce midi », « cet après-midi » ou « ce soir ». */
export function momentRepas(maintenant: Date): string {
  const h = maintenant.getUTCHours();
  if (h >= 5 && h < 11) return "ce matin";
  if (h >= 11 && h < 15) return "ce midi";
  if (h >= 15 && h < 18) return "cet après-midi";
  return "ce soir";
}

export interface PropositionNotee extends Proposition {
  note: number | null;
}

export interface PropositionClassee<T extends PropositionNotee> {
  proposition: T;
  /** « Le mieux placé » pour la première, sinon ce qui la distingue de la première (« Moins cher, un peu plus loin »). */
  titre: string;
  /** La raison en clair, faite de faits vérifiables (budget, distance, note). */
  raison: string;
}

function echelle(valeurs: (number | null)[], v: number | null, plusPetitMieux: boolean): number {
  if (v === null) return 0.5; // inconnu : neutre, ni bonus ni pénalité inventés
  const connues = valeurs.filter((x): x is number => x !== null);
  const min = Math.min(...connues);
  const max = Math.max(...connues);
  if (max === min) return 1;
  const r = (v - min) / (max - min);
  return plusPetitMieux ? 1 - r : r;
}

function noteEnMots(n: number): string {
  return n.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function raisonEnClair(p: PropositionNotee, budgetLibre: boolean): string {
  const parties: string[] = [];
  if (budgetLibre) parties.push(`plats dès ${formaterGnf(p.prixMin)}`);
  else parties.push(p.groupe === "dans_budget" ? `${p.platsDansBudget} plat${p.platsDansBudget > 1 ? "s" : ""} dans votre budget` : "un peu au-dessus de votre budget");
  parties.push(p.distanceKm !== null ? `à ${arrondiDistance(p.distanceKm)}` : "dans votre zone");
  if (p.note !== null) parties.push(`noté ${noteEnMots(p.note)} sur 5`);
  const phrase = parties.join(", ");
  return phrase.charAt(0).toUpperCase() + phrase.slice(1) + ".";
}

function titreComparatif(p: PropositionNotee, premier: PropositionNotee): string {
  // Comparé sur le prix affiché sur la carte (« dès … »), pour que « moins cher » se vérifie à l'œil.
  const ecartPrix = p.prixMin - premier.prixMin;
  const plusProche = p.distanceKm !== null && premier.distanceKm !== null ? p.distanceKm < premier.distanceKm - 0.2 : false;
  const plusLoin = p.distanceKm !== null && premier.distanceKm !== null ? p.distanceKm > premier.distanceKm + 0.2 : false;
  const mieuxNote = p.note !== null && premier.note !== null && p.note > premier.note + 0.05;
  const atouts: string[] = [];
  const contreparties: string[] = [];
  if (ecartPrix < 0) atouts.push("moins cher");
  else if (ecartPrix > 0) contreparties.push("un peu plus cher");
  if (plusProche) atouts.push("plus proche");
  else if (plusLoin) contreparties.push("un peu plus loin");
  if (mieuxNote) atouts.push("mieux noté");
  if (p.id !== premier.id && atouts.length === 0 && contreparties.length === 0) return "Autre choix comparable";
  const mots = [...atouts, ...contreparties].slice(0, 2).join(", ");
  return atouts.length === 0 ? `Autre choix, ${mots}` : mots.charAt(0).toUpperCase() + mots.slice(1);
}

/**
 * Classement du questionnaire : les propositions dans le budget d'abord, puis un score qui mêle prix typique (plus bas = mieux),
 * distance (plus proche = mieux) et note des clients (plus haute = mieux), pondérés par la console. Le critère prioritaire du client pèse
 * double. Une donnée inconnue (distance, note) compte pour neutre. Aucune place ne s'achète : rien d'autre n'entre dans le calcul.
 */
export function classerQuestionnaire<T extends PropositionNotee>(
  propositions: readonly T[],
  poids: PoidsQuestionnaire,
  priorite: Priorite | null,
  max: number,
  /** Le client a passé la question du budget : la raison ne parle pas de « votre budget ». */
  budgetLibre = false
): PropositionClassee<T>[] {
  if (propositions.length === 0) return [];
  const base = poidsValides(poids) ? poids : POIDS_PAR_DEFAUT;
  const w = { ...base };
  if (priorite) w[priorite] = w[priorite] * 2 || 1;
  const total = w.prix + w.distance + w.note;
  const prix = propositions.map((p) => p.prixTypique);
  const distances = propositions.map((p) => p.distanceKm);
  const notes = propositions.map((p) => p.note);
  const score = (p: T) => (w.prix * echelle(prix, p.prixTypique, true) + w.distance * echelle(distances, p.distanceKm, true) + w.note * echelle(notes, p.note, false)) / total;
  const ordreGroupe: Record<GroupeChoix, number> = { dans_budget: 0, un_peu_au_dessus: 1 };
  const tries = [...propositions].sort(
    (a, b) => ordreGroupe[a.groupe] - ordreGroupe[b.groupe] || score(b) - score(a) || compare(a, b)
  );
  const retenues = tries.slice(0, Math.max(1, Math.floor(max)));
  const premier = retenues[0];
  return retenues.map((p, i) => ({ proposition: p, titre: i === 0 ? "Le mieux placé" : titreComparatif(p, premier), raison: raisonEnClair(p, budgetLibre) }));
}

/** Pourquoi aucune proposition : réponse honnête tirée des compteurs du serveur, jamais d'excuse inventée. */
export function messageAucuneProposition(
  d: { restaurantsPublies: number; ouvertsAuxCommandes: number; dansLaZone: number; avecPrix: number; cuisineFiltree: boolean },
  rayonKm: number
): string {
  if (d.restaurantsPublies === 0) return d.cuisineFiltree ? "Aucune adresse de cette cuisine n'est publiée pour le moment. Essayez « Peu importe »." : "Aucune adresse n'est publiée pour le moment.";
  if (d.ouvertsAuxCommandes === 0) return "Aucune adresse n'accepte de commandes en ce moment.";
  if (d.dansLaZone === 0) return `Aucune adresse ouverte dans un rayon de ${rayonKm.toLocaleString("fr-FR")} km ou dans cette zone.`;
  if (d.avecPrix === 0) return "Les adresses ouvertes de cette zone n'ont pas encore de plat disponible avec un prix.";
  return "Les adresses ouvertes de cette zone dépassent ce budget. Essayez un budget un peu plus large.";
}
