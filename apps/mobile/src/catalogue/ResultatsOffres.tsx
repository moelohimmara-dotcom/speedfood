import { COMMANDE_EN_LIGNE_DANS_APPLI } from './mode-reservation';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { RestaurantIndexPublic } from '../../../../packages/shared/src/contracts/catalogue.ts';
import { chercherOffres, titreOffres, libelleDistance, messageFiltreVide, offresBudget, phraseBudget, preparerCatalogueOffres, teteCoteACote, messagePlatAbsent, distinctionsOffres, type FiltreOffres, type FiltresOffres, type Offre, type Point, type RepereLivraison, type TriOffres } from '../../../../packages/shared/src/menu/offres-recherche.ts';
import type { ProfilGouts } from '../../../../packages/shared/src/menu/profil-gouts.ts';
import { Bouton } from '../design/Composants';
import { BUDGETS_PROPOSES_GNF } from '../../../../packages/shared/src/commande/regles-commande.ts';
import { polices } from '../design/tokens';
import { VignettePlat } from './MentionIllustrative';
import type { IndexRecherche, ResultatRecherche } from './recherche-appli';
import type { EtatRecherche } from './useRechercheArticles';
import { feuille, useCouleurs } from '../design/theme';
import { noterToucher } from './mesure-appli';
import { MesureAffichage } from './useMesure';
import { Dessin } from '../design/Dessin';

const gnf = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' GNF';
/** Offres affichées avant « Voir plus d'offres » : la liste reste lisible, la recherche reste complète. */
const PREMIERES = 20;

/** Ce que la recherche retient entre deux écrans (restitué au retour d'une fiche). */
export interface EtatOffres { tri: TriOffres; filtres: FiltresOffres; toutVoir: boolean }
export const ETAT_OFFRES_INITIAL: EtatOffres = { tri: 'pertinence', filtres: {}, toutVoir: false };
/** Montants proposés : règle partagée (jamais sous le budget plancher de 15 000 GNF). */
export const BUDGETS_GNF = BUDGETS_PROPOSES_GNF;

/** Repère de livraison déduit de la zone choisie (« Commander à Kipé ») : le quartier et la commune d'un restaurant de cette zone. Jamais un filtre. */
export function repereDepuisZone(restaurants: readonly RestaurantIndexPublic[], nomZone: string | null | undefined): RepereLivraison | null {
  if (!nomZone) return null;
  const r = restaurants.find(x => x.lieu === nomZone && x.communeId);
  return r?.communeId ? { quartierId: r.quartierId ?? null, communeId: r.communeId, nom: nomZone } : null;
}

/** Index de l'appli → catalogue d'offres (une fois par index). */
export function catalogueDepuisIndex(index: IndexRecherche) {
  const d = index.donnees;
  const base = (p?: string) => (!p ? null : /^https:\/\//.test(p) ? p : d.baseImages ? d.baseImages + p : null);
  return preparerCatalogueOffres(
    d.articles.map(a => ({ id: a.id, restaurantId: d.restaurants[a.r].id, nom: a.nom, description: a.description, prixGnf: a.prixGnf, disponibilite: a.disponibilite, confirmeLe: a.confirmeLe ?? null, photo: base(a.photo), illustratif: a.illustrative === true })),
    d.restaurants.map(r => ({ id: r.id, nom: r.nom, lieu: r.lieu, quartierId: r.quartierId ?? null, communeId: r.communeId ?? null, ouvert: r.ouvert, accepteCommandes: r.accepteCommandes, horaires: r.horaires ?? null, latitude: r.latitude ?? null, longitude: r.longitude ?? null, zones: r.zones?.map(z => ({ communeId: z.c ?? null, quartierId: z.q ?? null })) })),
  );
}

/**
 * Résultats de la recherche par ARTICLE (29/11/2026) : le plat d'abord, une ligne par offre (plat, établissement, lieu, prix, disponibilité, réception),
 * dans TOUT le catalogue. Tri (pertinence, prix, distance) et filtres (ouvert, livre dans mon quartier, à emporter, budget) ; un filtre qui vide la liste
 * se retire seul par « Voir toutes les offres ». Les alertes d'allergies de la personnalisation restent sur chaque plat ; les plats écartés pour allergie ne sont pas proposés.
 */
export function ResultatsOffres({ etatIndex, index, saisie, perso, gouts = null, ecartes, repere, position, etat, changer, ouvrir, situer }: {
  etatIndex: EtatRecherche; index: IndexRecherche | null; saisie: string;
  /** Lot 2 : profil de goûts du compte (ordre à pertinence égale, « Déjà commandé ») ; `null` sans personnalisation. */
  gouts?: ProfilGouts | null;
  /** Résultat personnalisé (alertes par plat) ; `null` sans personnalisation. */
  perso: ResultatRecherche | null;
  /** Plats écartés par la personnalisation (allergie déclarée) : jamais proposés. */
  ecartes: ReadonlySet<string>;
  repere: RepereLivraison | null; position: Point | null;
  etat: EtatOffres; changer(e: EtatOffres): void;
  ouvrir(restaurantId: string, articleId: string): void;
  situer(): void;
}) { const s = useSTheme(); const c = useCouleurs();
  const catalogue = useMemo(() => (index ? catalogueDepuisIndex(index) : null), [index]);
  const resultat = useMemo(() => (catalogue ? chercherOffres(saisie, catalogue, { tri: etat.tri, filtres: etat.filtres, repere, origine: position, profil: gouts }) : null), [catalogue, saisie, etat.tri, etat.filtres, repere, position, gouts]);
  // Personnalisation : alertes par plat, et plats écartés (allergie déclarée) retirés des offres.
  const alertes = useMemo(() => {
    const m = new Map<string, { alertes: string[]; grave: boolean }>();
    for (const r of perso?.restaurants ?? []) for (const a of r.articles) m.set(a.id, { alertes: a.alertes, grave: a.statutAllergie === 'probable' });
    return m;
  }, [perso]);

  if (!resultat) {
    if (etatIndex === 'indisponible') return <Text style={s.secondaire}>La recherche de plats est indisponible pour le moment. Les restaurants correspondants restent listés plus bas.</Text>;
    return <View accessibilityLiveRegion="polite" style={s.ligne}><ActivityIndicator color={c.action} /><Text style={s.secondaire}>Recherche dans tous les restaurants…</Text></View>;
  }
  if (resultat.etat === 'requete_vide') return null;
  if (resultat.etat === 'introuvable') return <View style={s.vide}><Dessin nom="aucunResultat" largeur={160} /><Text accessibilityLiveRegion="polite" style={s.videTitre}>Aucun plat trouvé pour « {saisie.trim()} »</Text><Text style={s.secondaire}>Essayez un autre mot, ou une partie du nom.</Text></View>;

  const toutes = ecartes.size > 0 ? resultat.offres.filter(o => !ecartes.has(o.article.id)) : resultat.offres;
  // Lot 1 (01/12/2026) : plat demandé partout d'abord ; s'il n'est que loin, côte à côte avec la meilleure offre près de vous.
  const duo = resultat.etat === 'ok' ? teteCoteACote(toutes, Boolean(repere || position)) : null;
  const idsDuo = new Set(duo ? [duo.demande.article.id, duo.presDeVous.article.id] : []);
  const offres = toutes.filter(o => !idsDuo.has(o.article.id));
  const absent = resultat.etat === 'ok' ? messagePlatAbsent(toutes, saisie) : null;
  const distinctions = distinctionsOffres(toutes);
  const voisinsPresents = toutes.some(o => o.voisin);
  const visibles = etat.toutVoir ? offres : offres.slice(0, PREMIERES);
  // Lot 3 : mesure anonyme, mêmes bras que le site (duo « demande » / « pres » / « pres-voisin », plats voisins « voisin »).
  const carte = (o: Offre, bras?: string) => { const b = bras ?? (o.voisin ? 'voisin' : undefined); return <CarteOffre offre={o} alerte={alertes.get(o.article.id)} etiquettes={[...(o.voisin ? ['Plat voisin'] : []), ...(COMMANDE_EN_LIGNE_DANS_APPLI && o.dejaCommande ? ['Déjà commandé'] : []), ...(distinctions.get(o.article.id) ?? [])]} distance={libelleDistance(o.distanceKm, position ? { type: 'position' } : null)} ouvrir={() => { noterToucher('recherche', b); ouvrir(o.restaurant.id, o.article.id); }} />; };
  const f = etat.filtres;
  const basculer = (cle: FiltreOffres, valeur: FiltresOffres[FiltreOffres]) => changer({ ...etat, toutVoir: false, filtres: { ...f, [cle]: f[cle] === valeur ? undefined : valeur } });
  const sansFiltre = (cle: FiltreOffres) => changer({ ...etat, filtres: { ...f, [cle]: undefined } });
  const nombre = resultat.etat === 'ok' ? toutes.length : 0;
  const avecListe = (resultat.etat === 'ok' || resultat.etat === 'filtre_vide') && offres.length > 0;
  const brasPres = duo ? (duo.presDeVous.voisin ? 'pres-voisin' : 'pres') : null;
  const brasMesures = [...(duo && brasPres ? ['demande', brasPres] : []), ...(avecListe ? visibles.filter(o => o.voisin).map(() => 'voisin') : [])];
  let niveauPrecedent: string | null = null;

  return <View style={{ gap: 12 }}>
    <MesureAffichage rubrique="recherche" bras={brasMesures} />
    <View style={s.teteResultats}><Text accessibilityRole="header" style={s.titre}>{nombre > 0 ? titreOffres(toutes, saisie) : `Offres pour « ${saisie.trim()} »`}</Text></View>
    {absent && <Text accessibilityLiveRegion="polite" style={s.absent}>{absent}</Text>}
    {/* Tri : un seul choix à la fois. */}
    <View accessibilityRole="radiogroup" accessibilityLabel="Trier les offres" style={s.ligne}>
      {(['pertinence', 'prix', 'distance'] as TriOffres[]).map(t => <Pressable key={t} accessibilityRole="radio" accessibilityState={{ checked: etat.tri === t }} onPress={() => { if (t === 'distance' && !position) situer(); changer({ ...etat, tri: t }); }} style={[s.puce, etat.tri === t && s.puceChoisie]}><Text style={[s.puceTexte, etat.tri === t && s.puceTexteChoisi]}>{t === 'pertinence' ? 'Pertinence' : t === 'prix' ? 'Prix' : 'Distance'}</Text></Pressable>)}
    </View>
    {etat.tri === 'distance' && !position && <Text style={s.secondaire}>Distance : touchez « Près de moi » pour partager votre position (elle reste sur votre téléphone). Sans position, l’ordre de pertinence est gardé.</Text>}
    <View style={s.ligne}>
      <Filtre libelle="Ouvert maintenant" actif={!!f.ouvertMaintenant} agir={() => basculer('ouvertMaintenant', true)} />
      {COMMANDE_EN_LIGNE_DANS_APPLI && repere && <Filtre libelle={`Livre à ${repere.nom}`} actif={!!f.livreDansMonQuartier} agir={() => basculer('livreDansMonQuartier', true)} />}
      {COMMANDE_EN_LIGNE_DANS_APPLI && <Filtre libelle="À emporter" actif={!!f.aEmporter} agir={() => basculer('aEmporter', true)} />}
      {typeof f.budgetMax === 'number' && <Filtre libelle={`${gnf(f.budgetMax)} ou moins`} actif agir={() => sansFiltre('budgetMax')} />}
    </View>
    {resultat.etat === 'filtre_vide' && <View style={s.vide}>
      <Text accessibilityRole="alert" style={s.videTitre}>{messageFiltreVide(resultat.filtresBloquants[0] ?? 'ouvertMaintenant', repere, f.budgetMax)}</Text>
      <Text style={s.secondaire}>{resultat.totalSansFiltres} offre{resultat.totalSansFiltres > 1 ? 's' : ''} sans ce filtre.</Text>
      <Bouton titre="Voir toutes les offres" secondaire onPress={() => sansFiltre(resultat.filtresBloquants[0] ?? 'ouvertMaintenant')} />
    </View>}
    {duo && <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={s.sousTitre}>Ce que vous cherchez</Text>
      {carte(duo.demande, 'demande')}
      <Text accessibilityRole="header" style={s.sousTitre}>{duo.presDeVous.voisin ? 'Plat voisin, près de vous' : 'Près de vous'}</Text>
      {carte(duo.presDeVous, brasPres ?? undefined)}
    </View>}
    {avecListe && visibles.map(o => {
      const titre = o.niveau === 'similaire' && niveauPrecedent !== 'similaire' ? (voisinsPresents ? 'Plats proches de votre recherche' : 'Suggestions plus larges') : null;
      niveauPrecedent = o.niveau;
      return <View key={o.article.id} style={{ gap: 8 }}>
        {titre && <Text accessibilityRole="header" style={s.sousTitre}>{titre}</Text>}
        {carte(o)}
      </View>;
    })}
    {avecListe && !etat.toutVoir && offres.length > PREMIERES && <Bouton titre={`Voir ${offres.length - PREMIERES} offres de plus`} secondaire icone="plus" onPress={() => changer({ ...etat, toutVoir: true })} />}
  </View>;
}

/**
 * « Dans mon budget », sans mot tapé : les plats à ce prix ou moins, du plus proche au plus loin du quartier choisi.
 */
export function ResultatsBudget({ etatIndex, index, budget, repere, position, ouvrir }: { etatIndex: EtatRecherche; index: IndexRecherche | null; budget: number; repere: RepereLivraison | null; position: Point | null; ouvrir(restaurantId: string, articleId: string): void }) { const s = useSTheme(); const c = useCouleurs();
  const catalogue = useMemo(() => (index ? catalogueDepuisIndex(index) : null), [index]);
  const offres = useMemo(() => (catalogue ? offresBudget(catalogue, budget, { repere, origine: position }) : null), [catalogue, budget, repere, position]);
  if (!offres) return etatIndex === 'indisponible' ? <Text style={s.secondaire}>La liste des plats est indisponible pour le moment.</Text> : <View accessibilityLiveRegion="polite" style={s.ligne}><ActivityIndicator color={c.action} /><Text style={s.secondaire}>Recherche des plats dans votre budget…</Text></View>;
  const premiers = offres.slice(0, 30);
  return <View style={{ gap: 12 }}>
    <Text accessibilityRole="header" style={s.titre}>{offres.length} plat{offres.length > 1 ? 's' : ''} à {gnf(budget)} ou moins{repere ? ` · repère ${repere.nom}` : ''}</Text>
    {COMMANDE_EN_LIGNE_DANS_APPLI && <Text style={s.secondaire}>{repere ? `Les plats livrés à ${repere.nom} dans votre budget d’abord. Les frais de livraison sont des estimations.` : 'Choisissez un quartier en haut pour voir le total avec la livraison.'}</Text>}
    {offres.length === 0 && <View style={s.vide}><Dessin nom="respecterBudget" largeur={160} /><Text style={s.videTitre}>Aucun plat à {gnf(budget)} ou moins pour le moment</Text><Text style={s.secondaire}>Essayez un montant un peu plus haut.</Text></View>}
    {premiers.map(o => <View key={o.article.id} style={{ gap: 4 }}><CarteOffre offre={o} distance={libelleDistance(o.distanceKm, position ? { type: 'position' } : null)} ouvrir={() => ouvrir(o.restaurant.id, o.article.id)} /><Text style={[s.secondaire, { paddingHorizontal: 6 }]}>{COMMANDE_EN_LIGNE_DANS_APPLI ? phraseBudget(o, budget, repere) : `${o.personnes > 1 ? `Pour ${o.personnes} : ` : ''}${gnf(o.sousTotalGnf)}, il vous reste ${gnf(budget - o.sousTotalGnf)}`}</Text></View>)}
    {offres.length > premiers.length && <Text style={s.secondaire}>{offres.length - premiers.length} autres plats : tapez un mot pour affiner (« riz », « poulet », « jus »…).</Text>}
  </View>;
}

function Filtre({ libelle, actif, agir }: { libelle: string; actif: boolean; agir(): void }) { const s = useSTheme();
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: actif }} onPress={agir} style={[s.puce, actif && s.puceChoisie]}><Text style={[s.puceTexte, actif && s.puceTexteChoisi]}>{libelle}</Text></Pressable>;
}

function CarteOffre({ offre: o, alerte, etiquettes = [], distance, ouvrir }: { offre: Offre; alerte?: { alertes: string[]; grave: boolean }; etiquettes?: readonly string[]; distance: string | null; ouvrir(): void }) { const s = useSTheme(); const c = useCouleurs();
  const ouvert = o.restaurant.ouvert && (!COMMANDE_EN_LIGNE_DANS_APPLI || o.restaurant.accepteCommandes);
  const etiquette = `${etiquettes.length > 0 ? etiquettes.join(', ') + '. ' : ''}${o.article.nom}, ${gnf(o.article.prixGnf)}, chez ${o.restaurant.nom}${o.restaurant.lieu ? ', ' + o.restaurant.lieu : ''}. ${o.libelles.plat}. ${COMMANDE_EN_LIGNE_DANS_APPLI ? o.libelles.commandes + '. ' + o.libelles.reception : o.restaurant.ouvert ? 'Ouvert' : 'Fermé'}.${distance ? ' ' + distance + '.' : ''} Ouvrir ce plat.`;
  return <Pressable accessibilityRole="button" accessibilityLabel={etiquette} onPress={ouvrir} style={({ pressed }) => [s.carte, pressed && { opacity: 0.85 }]}>
    <View style={{ flex: 1, gap: 3 }}>
      {etiquettes.length > 0 && <View style={s.etiquettes}>{etiquettes.map(e => <Text key={e} style={[s.etiquette, e === 'Plat voisin' && s.etiquetteVoisin]}>{e}</Text>)}</View>}
      <Text style={s.nomPlat} numberOfLines={2}>{o.article.nom}</Text>
      <Text style={s.prix}>{gnf(o.article.prixGnf)}</Text>
      <Text style={s.resto} numberOfLines={1}>{o.restaurant.nom}{o.restaurant.lieu ? ` · ${o.restaurant.lieu}` : ''}</Text>
      <Text style={[s.etat, { color: ouvert ? c.succes : c.avertissement }]}>{COMMANDE_EN_LIGNE_DANS_APPLI ? o.libelles.commandes : o.restaurant.ouvert ? 'Ouvert' : 'Fermé'}</Text>
      <Text style={s.secondaire}>{o.libelles.plat}{COMMANDE_EN_LIGNE_DANS_APPLI ? ' · ' + o.libelles.reception : ''}</Text>
      {distance && <Text style={s.secondaire}>{distance}</Text>}
      {alerte?.alertes.map(t => <Text key={t} accessibilityRole={alerte.grave ? 'alert' : undefined} style={alerte.grave ? s.alerteGrave : s.alerte}>{t}</Text>)}
    </View>
    {o.article.photo ? <VignettePlat url={o.article.photo} nom={o.article.nom} taille={84} illustrative={o.article.illustratif === true} repereInteractif={false} /> : null}
  </Pressable>;
}

const useSTheme = feuille(c => ({
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  teteResultats: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  titre: { flex: 1, color: c.encre, fontFamily: polices.titre, fontSize: 21 },
  sousTitre: { color: c.encre, fontFamily: polices.texte, fontSize: 16, fontWeight: '700', marginTop: 6 },
  carte: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', padding: 14, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.bordure },
  nomPlat: { color: c.encre, fontFamily: polices.texte, fontSize: 16, fontWeight: '700', lineHeight: 21 },
  prix: { color: c.encre, fontFamily: polices.texte, fontSize: 15, fontWeight: '700' },
  resto: { color: c.encre, fontFamily: polices.texte, fontSize: 14 },
  etat: { fontFamily: polices.texte, fontSize: 13, fontWeight: '700' },
  secondaire: { color: c.secondaire, fontFamily: polices.texte, fontSize: 12.5, lineHeight: 18 },
  alerte: { color: c.avertissement, fontFamily: polices.texte, fontSize: 12, lineHeight: 18 },
  alerteGrave: { color: c.danger, fontFamily: polices.texte, fontSize: 12, lineHeight: 18, fontWeight: '700' },
  puce: { minHeight: 40, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: c.contour, backgroundColor: c.surface },
  puceChoisie: { backgroundColor: c.encre, borderColor: c.encre },
  puceTexte: { color: c.encre, fontFamily: polices.texte, fontSize: 14 },
  puceTexteChoisi: { color: c.surAction, fontWeight: '700' },
  vide: { gap: 8, padding: 14, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.bordure },
  videTitre: { color: c.encre, fontFamily: polices.texte, fontSize: 15, fontWeight: '700' },
  absent: { color: c.encre, fontFamily: polices.texte, fontSize: 14, fontWeight: '600', lineHeight: 20, padding: 12, borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.bordure },
  etiquettes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  etiquette: { color: c.encre, fontFamily: polices.texte, fontSize: 11.5, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: c.actionTeinte, overflow: 'hidden' },
  etiquetteVoisin: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.contour },
}));
