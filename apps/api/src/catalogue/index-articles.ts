import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../../web/src/lib/db/database.types';
import { etatDisponibilite } from '@speedfood/shared/disponibilite/etat';
import type { ArticleIndexPublic, IndexArticlesPublic, RestaurantIndexPublic } from '@speedfood/shared/contracts/catalogue';
import { estImageIllustrative } from '@speedfood/shared/menu/image-illustrative';
import { adresseVignette } from '@speedfood/shared/menu/vignette-photo';
import { cotation } from '@speedfood/shared/notation/cotation';
import { confirmationPublique, notesPubliques } from '../../../web/src/lib/demonstration/affichage';

/**
 * Index de recherche d'articles pour l'appli : tous les articles publiés, en lecture publique, par pages de 1000 (la base plafonne chaque réponse).
 * Mêmes exclusions que le catalogue : restaurant publié et non suspendu, article non archivé. Rien de privé n'en sort (ni coût, ni stock, ni compte).
 */
const PAGE = 1000;
const PLAFOND_PAGES = 30;
type LigneRestaurant = { horaires?: string | null; latitude?: number | null; longitude?: number | null; id: string; nom: string; donnees_demo?: boolean; ouvert: boolean; accepte_commandes: boolean; avis_somme?: number | null; avis_total?: number | null; menu_categories: { nom: string } | null; neighborhoods: { id?: string; nom: string; generique: boolean; communes: { id?: string; nom: string } | null } | null };
type LigneArticle = { id: string; nom: string; description: string | null; prix: number; prix_promo: number | null; disponible: boolean; disponibilite_confirmee_le: string | null; photo_url: string | null; restaurant_id: string; allergenes?: string[] | null };

/** Même formule que la liste des restaurants : note au dixième, `null` sans avis ou si la donnée est incohérente. */
function noteMoyenne(somme: unknown, total: unknown): number | null {
  if (!Number.isSafeInteger(somme) || !Number.isSafeInteger(total) || (total as number) <= 0 || (somme as number) < 0) return null;
  const note = Math.floor(((somme as number) * 10) / (total as number)) / 10;
  return note <= 5 ? note : null;
}
function urlImage(v: unknown): string | null { return typeof v === 'string' && v.length <= 2000 && /^https:\/\/[^\s\x00-\x1f]+$/.test(v) ? v : null; }

export async function lireIndexArticles(db: SupabaseClient<Database>, parametres: () => Promise<{ disponibiliteFraicheurHeures: number }>, illustrative: boolean): Promise<IndexArticlesPublic> {
  const restaurants: RestaurantIndexPublic[] = [];
  const rang = new Map<string, number>();
  const bruts: { somme: number; total: number }[] = [];
  for (let p = 0; p < PLAFOND_PAGES; p++) {
    const { data, error } = await db.from('restaurants').select('id, nom, donnees_demo, ouvert, accepte_commandes, horaires, latitude, longitude, avis_somme, avis_total, menu_categories(nom), neighborhoods(id, nom, generique, communes(id, nom))' as string).eq('publie', true).is('suspendu_le', null).order('id').range(p * PAGE, (p + 1) * PAGE - 1);
    if (error || !data) throw new Error('catalogue_indisponible');
    for (const ligne of data as unknown as LigneRestaurant[]) {
      const demo = ligne.donnees_demo === true;
      const notes = notesPubliques(demo, Number(ligne.avis_somme ?? 0), Number(ligne.avis_total ?? 0));
      const r = { ...ligne, avis_somme: notes.somme, avis_total: notes.total, accepte_commandes: ligne.accepte_commandes && !demo };
      rang.set(r.id, restaurants.length);
      bruts.push({ somme: Number(r.avis_somme ?? 0), total: Number(r.avis_total ?? 0) });
      restaurants.push({ id: r.id, nom: r.nom, lieu: (r.neighborhoods?.generique ? r.neighborhoods.communes?.nom : r.neighborhoods?.nom) ?? '', categorie: r.menu_categories?.nom ?? '', ouvert: r.ouvert, accepteCommandes: r.accepte_commandes, ...(demo ? { demonstration: true as const } : {}), ...(r.neighborhoods?.id ? { quartierId: r.neighborhoods.id } : {}), ...(r.neighborhoods?.communes?.id ? { communeId: r.neighborhoods.communes.id } : {}), ...(typeof r.horaires === 'string' && r.horaires.trim() !== '' && r.horaires.length <= 300 ? { horaires: r.horaires.trim() } : {}), ...(Number.isFinite(r.latitude) && Number.isFinite(r.longitude) ? { latitude: r.latitude as number, longitude: r.longitude as number } : {}), note: noteMoyenne(r.avis_somme, r.avis_total), avisTotal: Number.isSafeInteger(r.avis_total) && (r.avis_total as number) > 0 ? (r.avis_total as number) : 0 });
    }
    if (data.length < PAGE) break;
    if (p === PLAFOND_PAGES - 1) throw new Error('catalogue_trop_volumineux');
  }
  // Zones de livraison déclarées (lecture publique, RLS : restaurants publiés). Échec de lecture : aucune zone, donc « Livraison à confirmer » (jamais une affirmation fausse).
  const zonesLues = await db.from('restaurant_zones_desservies').select('restaurant_id, commune_id, neighborhood_id' as string).limit(5000);
  if (!zonesLues.error && Array.isArray(zonesLues.data)) {
    for (const z of zonesLues.data as unknown as { restaurant_id: string; commune_id: string | null; neighborhood_id: string | null }[]) {
      const i = rang.get(z.restaurant_id); if (i === undefined) continue;
      const zone: { c?: string; q?: string } = {};
      if (z.commune_id) zone.c = z.commune_id; if (z.neighborhood_id) zone.q = z.neighborhood_id;
      (restaurants[i].zones ??= []).push(zone);
    }
  }
  const { disponibiliteFraicheurHeures } = await parametres();
  const maintenant = new Date();
  const lignes: LigneArticle[] = [];
  // Allergènes déclarés : lus quand la colonne existe ; sinon (base pas encore migrée) l'index se lit sans eux, tous « non renseignés » : jamais une panne de la recherche.
  let colonnes = 'id, nom, description, prix, prix_promo, disponible, disponibilite_confirmee_le, photo_url, restaurant_id, allergenes';
  for (let p = 0; p < PLAFOND_PAGES; p++) {
    let reponse = await db.from('menu_items').select(colonnes as string).is('archive_le', null).order('id').range(p * PAGE, (p + 1) * PAGE - 1);
    if (reponse.error && /allergenes/.test(String(reponse.error.message ?? '')) && colonnes.includes('allergenes')) {
      colonnes = colonnes.replace(', allergenes', '');
      reponse = await db.from('menu_items').select(colonnes as string).is('archive_le', null).order('id').range(p * PAGE, (p + 1) * PAGE - 1);
    }
    const { data, error } = reponse as unknown as { data: unknown[] | null; error: unknown };
    if (error || !data) throw new Error('catalogue_indisponible');
    for (const a of data as unknown as LigneArticle[]) if (rang.has(a.restaurant_id)) lignes.push(a);
    if (data.length < PAGE) break;
    if (p === PLAFOND_PAGES - 1) throw new Error('catalogue_trop_volumineux');
  }
  // Base commune des adresses d'images (tout ce qui précède « /medias/ ») : chaque photo n'en garde que la fin.
  const modele = lignes.map(a => urlImage(a.photo_url)).find((u): u is string => u !== null);
  const coupe = modele ? modele.indexOf('/medias/') : -1;
  const baseImages = modele && coupe >= 0 ? modele.slice(0, coupe + '/medias/'.length) : '';
  const articles: ArticleIndexPublic[] = lignes.map(a => {
    const confirmeLe = confirmationPublique(restaurants[rang.get(a.restaurant_id)!].demonstration === true, a.disponibilite_confirmee_le);
    const prix = a.prix_promo !== null && a.prix_promo < a.prix ? a.prix_promo : a.prix;
    if (!Number.isSafeInteger(prix) || prix < 0) throw new Error('prix_catalogue_invalide');
    const photo = urlImage(a.photo_url);
    const lu: ArticleIndexPublic = { id: a.id, r: rang.get(a.restaurant_id)!, nom: a.nom, prixGnf: prix, disponibilite: etatDisponibilite({ disponible: a.disponible, confirmeLe }, disponibiliteFraicheurHeures, maintenant).type };
    if (confirmeLe && !Number.isNaN(Date.parse(confirmeLe))) lu.confirmeLe = new Date(confirmeLe).toISOString();
    const description = (a.description ?? '').trim();
    if (description !== '') lu.description = description.slice(0, 200);
    if (Array.isArray(a.allergenes)) lu.allergenes = a.allergenes.filter((x): x is string => typeof x === 'string');
    if (photo) { const servie = adresseVignette(photo); lu.photo = baseImages && servie.startsWith(baseImages) ? servie.slice(baseImages.length) : servie; }
    if (illustrative && estImageIllustrative(photo)) lu.illustrative = true;
    return lu;
  });
  // Cote Speedfood : cote lissée, badges de confiance et « Menu frais » (part des plats disponibles dont la confirmation date de moins de 6 h, la promesse de fraîcheur de la marque).
  const parRestaurant = new Map<number, { dispo: number; frais: number; total: number }>();
  for (const a of articles) {
    const x = parRestaurant.get(a.r) ?? { dispo: 0, frais: 0, total: 0 };
    x.total++;
    if (a.disponibilite !== 'epuise') { x.dispo++; if (a.disponibilite === 'disponible') x.frais++; }
    parRestaurant.set(a.r, x);
  }
  restaurants.forEach((r, i) => {
    if (r.demonstration) { r.cote = null; r.badges = []; return; }
    const x = parRestaurant.get(i);
    const brut = bruts[i];
    const c = cotation({ somme: brut.somme, total: brut.total, fraicheur: x && x.dispo > 0 ? x.frais / x.dispo : null, nombrePlats: x?.dispo ?? 0 });
    r.cote = c.cote; r.badges = c.badges;
  });
  return { restaurants, articles, baseImages, luLe: maintenant.toISOString() };
}
