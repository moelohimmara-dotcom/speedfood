/**
 * Registre des illustrations Speedfood (« Smart Food Discovery ») : une seule source pour l'application et le site.
 * `usage` : `integree` = affichée dans un écran ; `prete` = disponible pour une fonction existante ; `prospective` = réservée à une idée
 * pas encore dans le produit (aucune fonctionnalité n'est annoncée par sa présence ici).
 * Les illustrations sont décoratives : le titre et le texte de l'écran portent l'information. Aucun texte n'est dessiné dans le SVG.
 */
import {
  a, assiette, barres, bol, c, calendrier, carte, chaise, cloche, cloche2, coche, coeur, couteau, e, eclat, etiquette, etoile, facade, fin, fourchette,
  halo, horloge, libre, loupe, marmite, mets, p, personne, piece, r, recu, repere, sans, sol, table, tasse, telephone, toque, vapeur, verre,
} from './elements.ts';

export const PALETTES = {
  clair: {
    trait: '#3D1F07', ligne: '#3D1F07', surface: '#FFFDF7', fond: '#EFE5CC', ombre: '#E6D9B8', action: '#9B1315', orange: '#DB5716', mangue: '#E4A518',
    vert: '#136B4B', vertClair: '#4E9A62', brun: '#7A3F14', riz: '#FBF0CF', bois: '#B9782F', peau1: '#C68642', peau2: '#8D5524', peau3: '#5C3317', cheveux: '#23120A',
  },
  sombre: {
    trait: '#160A02', ligne: '#F3E9C4', surface: '#EFE2C3', fond: '#3B200D', ombre: '#C9B184', action: '#C43A32', orange: '#EA7434', mangue: '#F0B734',
    vert: '#2F8F68', vertClair: '#63B27A', brun: '#8E4D1C', riz: '#F0DFAE', bois: '#B07430', peau1: '#CE9050', peau2: '#99602F', peau3: '#6E421F', cheveux: '#160A02',
  },
};
export type RoleCouleur = keyof typeof PALETTES.clair;
export type PaletteIllustration = Record<RoleCouleur, string>;

export type Famille = 'decouverte' | 'categories' | 'comparaison' | 'reservations' | 'etats' | 'compte' | 'campagnes' | 'professionnel';
export const LIBELLES_FAMILLES: Record<Famille, string> = {
  decouverte: 'Accueil et découverte', categories: 'Catégories culinaires', comparaison: 'Comparaison et économies', reservations: 'Restaurants et réservations',
  etats: 'États vides et erreurs', compte: 'Accueil du nouvel utilisateur et compte', campagnes: 'Campagnes', professionnel: 'Espace professionnel',
};
export type Usage = 'integree' | 'prete' | 'prospective';
export interface Illustration { titre: string; famille: Famille; usage: Usage; viewBox: string; corps: string }

const SCENE = '0 0 240 180';
const VIGNETTE = '0 0 96 96';
const s = (famille: Famille, usage: Usage, titre: string, corps: string): Illustration => ({ famille, usage, titre, viewBox: SCENE, corps: halo() + corps });
/** Vignette de catégorie : pastille ronde, lisible dès 48 px. */
const v = (usage: Usage, titre: string, corps: string): Illustration => ({ famille: 'categories', usage, titre, viewBox: VIGNETTE, corps: c(48, 48, 46, '$fond', sans) + corps });
const d = (famille: Famille) => (usage: Usage, titre: string, corps: string) => s(famille, usage, titre, corps);
const D = d('decouverte'), K = d('comparaison'), R = d('reservations'), E = d('etats'), U = d('compte'), M = d('campagnes'), P = d('professionnel');

export const ILLUSTRATIONS = {
  /* A. Accueil et découverte */
  autourDeSoi: D('prete', 'Restaurants autour de soi', sol() + p('M120 158c-10-18-50-46-50-84a50 50 0 0 1 100 0c0 38-40 66-50 84z', '$action') + assiette(120, 74, 36, 'rizGras') + eclat(188, 40) + eclat(52, 120, '$orange')),
  cuisinesDuMonde: D('prete', 'Explorer les cuisines du monde',sol() + c(120, 90, 60, '$vertClair') + p('M82 62q18-16 36-6t2 24-28 6-10-24zM140 104q22-8 24 8t-16 28-16-6 8-30z', '$mangue', fin) + assiette(172, 52, 22, 'arachide') + assiette(66, 128, 22, 'poisson')),
  ideeRepas: D('prete', 'Trouver une idée de repas', sol() + c(120, 90, 62, '$surface') + c(120, 90, 50, '$fond', fin) + p('M120 46v8M120 126v8M76 90h8M156 90h8', 'none') + a(120, 90, `<g transform="rotate(38)">${p('M0 40V-14M-10-40v16c0 14 20 14 20 0v-16M0-40v16', 'none', ' stroke="$action" stroke-width="6"')}</g>`) + c(120, 90, 6, '$mangue') + eclat(196, 46)),
  adressesDuMoment: D('prete', 'Les adresses du moment', sol() + a(40, 74, facade(0, 0, '$orange'), 0.9) + a(128, 62, facade(0, 0), 1.05) + etoile(166, 34, 1.2) + eclat(54, 48)),
  nouveautes: D('prete', 'Les nouveautés', sol() + facade(86, 82) + p('M58 60l18 10M182 60l-18 10M120 36v22', 'none', libre) + eclat(56, 100, '$orange') + eclat(188, 104) + etoile(120, 24, 0.8)),
  selonBudget: D('prete', 'Manger selon son budget', sol() + assiette(72, 66, 30, 'arachide') + assiette(124, 46, 30, 'poulet') + assiette(176, 70, 30, 'attieke') + r(58, 90, 124, 66, 14, '$action') + p('M58 108h124', 'none', fin) + r(144, 112, 46, 24, 10, '$brun') + c(158, 124, 6, '$mangue')),
  recommandations: D('prete', 'Recommandations pour vous', sol() + personne(78, 92, 2, 'tresses', '$vert') + assiette(166, 82, 40, 'poisson') + coeur(132, 38, 0.8) + eclat(204, 36)),
  experiences: D('prete', 'Expériences gastronomiques', sol() + table(120, 112, 130) + cloche(120, 104) + verre(66, 112, '$orange') + verre(182, 112) + vapeur(108, 46)),
  offresDuJour: D('integree', 'Les offres du jour', sol() + assiette(100, 96, 56, 'rizGras') + etiquette(170, 58) + eclat(48, 44) + eclat(196, 118, '$orange')),
  aProximite: D('prete', 'Restaurants à proximité', sol() + carte(68, 70) + repere(102, 112) + repere(150, 96, '$mangue') + repere(176, 128, '$vert')),

  /* B. Catégories : les 9 du produit, puis les familles de plats */
  catGuineenne: v('integree', 'Cuisine guinéenne', bol(48, 80, '$riz') + p('M30 44q18-14 36 0-8 9-18 7t-18-7z', '$vert', fin) + c(56, 40, 4, '$action', fin)),
  catGrillades: v('integree', 'Grillades et braisés', a(48, 40, mets('brochettes'), 1.25) + p('M18 66h60l-8 12H26z', '$trait') + p('M30 84l4-7M66 84l-4-7', 'none', libre) + p('M36 66q2-8 8-9-1 6 4 9M54 66q0-6 6-9 0 6 3 9', '$orange', fin)),
  catFastFood: v('integree', 'Fast-food et sandwichs', p('M20 44c0-30 56-30 56 0z', '$bois') + p('M36 28h.5M50 24h.5M62 32h.5', 'none', ' stroke="$riz" stroke-width="4"') + p('M18 48q8 9 15 0t15 0 15 0 15 0', '$vert') + r(18, 54, 60, 10, 5, '$brun') + r(20, 66, 56, 12, 6, '$bois')),
  catPetitDejeuner: v('integree', 'Petit-déjeuner et cuisine de rue', tasse(40, 74) + c(68, 66, 13, '$mangue') + c(56, 76, 11, '$bois') + vapeur(30, 34)),
  catAfrique: v('integree', "Cuisines d'Afrique", marmite(48, 78) + p('M20 57l8 7 8-7 8 7 8-7 8 7 8-7 8 7', 'none', ' stroke="$mangue" stroke-width="3"')),
  catMonde: v('integree', 'Cuisines du monde', c(48, 48, 30, '$surface') + p('M18 48h60M48 18c-18 16-18 44 0 60M48 18c18 16 18 44 0 60M24 32h48M24 64h48', 'none', fin) + p('M78 20v22M72 20v8c0 9 12 9 12 0v-8', 'none', ' stroke="$action" stroke-width="3"')),
  catPatisseries: v('integree', 'Pains, pâtisseries et desserts', p('M22 72V46l52-10v36z', '$riz') + p('M22 46c6-20 40-24 52-10z', '$action') + p('M22 60l52-6', 'none', ' stroke="$orange" stroke-width="5"') + c(46, 24, 7, '$mangue') + r(16, 72, 64, 7, 3, '$surface')),
  catBoissons: v('integree', 'Boissons', verre(46, 80) + e(70, 70, 10, 10, '$mangue') + p('M70 60q6-8 12-4-4 8-12 4z', '$vert', fin)),
  catTraiteur: v('integree', 'Traiteur et événements', cloche(48, 68) + eclat(78, 28) + eclat(20, 34, '$orange')),
  catRiz: v('prete', 'Riz et accompagnements', assiette(48, 50, 36, 'rizGras')),
  catPoulet: v('prete', 'Poulet', assiette(48, 50, 36, 'poulet')),
  catPoisson: v('prete', 'Poissons et fruits de mer', assiette(48, 50, 36, 'poisson')),
  catAttieke: v('prete', 'Attiéké', assiette(48, 50, 36, 'attieke')),
  catAlloco: v('prete', 'Alloco', assiette(48, 50, 36, 'alloco')),
  catFonio: v('prete', 'Fonio', assiette(48, 50, 36, 'fonio')),
  catPizza: v('prete', 'Pizzas', p('M48 82L18 28q30-18 60 0z', '$mangue') + p('M18 28q30-18 60 0l-4 7q-26-14-52 0z', '$bois') + c(40, 42, 6, '$action', fin) + c(58, 44, 5, '$action', fin) + c(48, 60, 5, '$action', fin)),
  catSandwich: v('prete', 'Sandwichs', p('M14 62l34-36 34 36z', '$riz') + r(12, 62, 72, 8, 4, '$vert') + r(14, 70, 68, 9, 4, '$bois') + c(48, 50, 5, '$action', fin)),
  catDesserts: v('prete', 'Desserts', p('M26 46h44c-2 20-12 26-22 26S28 66 26 46z', '$surface') + c(38, 40, 11, '$action') + c(58, 40, 11, '$mangue') + c(48, 30, 11, '$riz') + p('M48 72v8M34 82h28', 'none', libre)),
  catCafes: v('prete', 'Cafés et thés', tasse(44, 72) + vapeur(34, 34) + e(44, 78, 30, 5, '$ombre', sans)),
  catVegetarien: v('prete', 'Cuisine végétarienne', assiette(48, 50, 36, 'crudites') + p('M60 30q8-22 26-18-2 20-26 18z', '$vertClair', fin)),
  catStreetFood: v('prete', 'Cuisine de rue', p('M20 30h56l-6 14H26z', '$orange') + p('M26 44v28M70 44v28', 'none', libre) + r(20, 56, 56, 18, 4, '$surface') + c(34, 52, 5, '$mangue', fin) + c(48, 52, 5, '$brun', fin) + c(62, 52, 5, '$mangue', fin) + c(34, 78, 6, '$trait', sans) + c(62, 78, 6, '$trait', sans)),
  catGlaces: v('prete', 'Glaces', p('M34 46l14 36 14-36z', '$bois') + c(40, 38, 13, '$action') + c(58, 38, 13, '$riz') + c(48, 24, 13, '$mangue')),

  /* C. Comparaison et économies */
  comparerOffres: K('prete', 'Comparer deux offres', sol() + p('M120 40v112M92 154h56', 'none', libre) + p('M56 62l128-18', 'none', ' stroke="$ligne" stroke-width="5"') + c(120, 53, 7, '$mangue') + p('M56 62l-24 46h48zM184 44l-24 46h48z', 'none', fin + libre) + e(56, 108, 30, 9, '$surface') + e(184, 90, 30, 9, '$surface') + a(56, 96, mets('arachide'), 0.62) + a(184, 78, mets('rizGras'), 0.62) + a(62, 134, etiquette(0, 0), 0.62) + a(186, 120, etiquette(0, 0, '$surface'), 0.62)),
  meilleurPrix: K('prete', 'Trouver le meilleur prix', sol() + p('M52 92l50-54h70a12 12 0 0 1 12 12v80a12 12 0 0 1-12 12h-70z', '$mangue') + c(76, 92, 8, '$surface') + assiette(136, 90, 38, 'poulet') + etoile(188, 40, 1.1, '$action')),
  comparerRestaurants: K('prete', 'Comparer plusieurs restaurants', sol() + a(24, 86, facade(0, 0, '$orange'), 0.82) + a(92, 66, facade(0, 0), 0.9) + a(166, 92, facade(0, 0, '$vert'), 0.76) + a(56, 62, etiquette(0, 0, '$surface'), 0.55) + a(124, 38, etiquette(0, 0), 0.6) + a(196, 70, etiquette(0, 0, '$surface'), 0.55)),
  respecterBudget: K('integree', 'Respecter son budget', sol() + assiette(152, 72, 44, 'attieke') + r(44, 86, 110, 68, 14, '$action') + p('M44 104h110', 'none', fin) + r(116, 108, 46, 26, 11, '$brun') + c(131, 121, 6, '$mangue') + piece(58, 56) + piece(82, 40, 12)),
  comprendreFrais: K('prete', 'Comprendre les frais', sol() + recu(66, 50) + loupe(158, 94) + piece(196, 46)),
  promotion: K('prete', 'Trouver une promotion', sol() + a(120, 90, etiquette(0, 0), 2.1) + eclat(48, 40, '$action') + eclat(202, 52, '$orange') + eclat(64, 140)),
  economie: K('prete', 'Identifier une économie', sol() + assiette(120, 100, 56) + piece(120, 100, 28) + piece(120, 34, 16) + p('M120 56v12M104 52l-6 8M136 52l6 8', 'none', libre)),
  comparerPortions: K('prete', 'Comparer les portions', sol() + a(70, 150, bol(0, 0), 0.78) + a(162, 150, bol(0, 0, '$mangue', '$vert'), 1.18) + p('M112 76h16M112 88h16', 'none', libre)),
  qualitePrix: K('prete', 'Rapport qualité-prix', sol() + assiette(120, 108, 48, 'poisson') + etoile(84, 42, 1) + etoile(120, 30, 1.3) + etoile(156, 42, 1) + piece(186, 126, 20)),
  suiviPrix: K('prospective', 'Suivre les prix', sol() + r(50, 40, 140, 104, 14, '$surface') + p('M68 118l28-22 24 10 26-38 26 14', 'none', ' stroke="$action" stroke-width="5"') + c(146, 68, 7, '$mangue') + cloche2(196, 56)),

  /* D. Restaurants et réservations */
  reserverTable: R('integree', 'Réserver une table', sol() + chaise(48, 128) + chaise(192, 128, -1) + table(120, 118, 96) + calendrier(83, 28) + p('M120 94v18', 'none', fin + libre)),
  choisirDate: R('integree', 'Choisir une date', sol() + a(56, 36, calendrier(0, 0), 1.7)),
  choisirHoraire: R('prete', 'Choisir un horaire', sol() + horloge(120, 90, 60) + fourchette(36, 66) + couteau(204, 66)),
  nombrePersonnes: R('prete', 'Nombre de personnes', sol() + personne(64, 70, 1, 'court', '$vert') + personne(176, 70, 3, 'foulard', '$orange') + personne(120, 58, 2, 'afro') + table(120, 116, 180)),
  reservationConfirmee: R('integree', 'Réservation confirmée', sol() + a(62, 46, calendrier(0, 0, 'coche'), 1.55) + eclat(46, 44) + eclat(196, 52, '$orange')),
  reservationAnnulee: R('integree', 'Réservation annulée', sol() + a(62, 46, calendrier(0, 0, 'croix'), 1.55)),
  restaurantComplet: R('prete', 'Restaurant complet', sol() + personne(68, 72, 2, 'court') + personne(172, 72, 1, 'tresses', '$mangue') + table(120, 118, 160) + assiette(94, 106, 16, 'riz') + assiette(148, 106, 16, 'poulet') + coche(120, 38, 17)),
  restaurantFerme: R('prete', 'Restaurant fermé', sol() + r(68, 56, 104, 100, 6, '$surface') + p('M62 60l14-30h88l14 30z', '$action') + r(82, 74, 76, 82, 4, '$ombre') + p('M82 88h76M82 102h76M82 116h76M82 130h76M82 144h76', 'none', fin) + p('M196 34a20 20 0 1 0 14 34 24 24 0 0 1-14-34z', '$mangue')),
  sortieCouple: R('prete', 'Sortie en couple', sol() + personne(76, 76, 3, 'court', '$vert') + personne(164, 76, 2, 'tresses') + coeur(120, 40, 0.8) + table(120, 122, 150) + verre(106, 122) + verre(140, 122, '$orange')),
  repasFamille: R('prete', 'Repas en famille', sol() + personne(52, 72, 2, 'foulard', '$vert') + personne(188, 72, 3, 'chauve', '$orange') + a(120, 84, personne(0, 0, 2, 'afro', '$mangue'), 0.78) + table(120, 120, 196) + assiette(120, 108, 24, 'rizGras')),
  sortieAmis: R('prete', 'Sortie entre amis', sol() + personne(56, 78, 1, 'afro') + personne(120, 66, 3, 'court', '$mangue') + personne(184, 78, 2, 'tresses', '$vert') + table(120, 122, 190) + a(100, 122, verre(0, 0, '$orange'), 0.7) + a(148, 122, verre(0, 0), 0.7)),
  dejeunerPro: R('prospective', 'Déjeuner professionnel', sol() + personne(70, 74, 2, 'chauve', '$brun') + personne(170, 74, 3, 'foulard', '$vert') + table(120, 118, 160) + r(100, 90, 40, 28, 3, '$surface') + p('M108 100h24M108 108h16', 'none', fin) + tasse(176, 118)),

  /* E. États vides et erreurs */
  aucunResultat: E('integree', 'Aucun résultat', sol() + assiette(112, 118, 46) + a(150, 68, `<g transform="rotate(30)">${cloche(0, 0)}</g>`, 0.8) + loupe(54, 72, 20)),
  aucunFavori: E('integree', 'Aucun favori', sol() + p('M120 136C54 96 66 46 96 46c14 0 22 10 24 18 2-8 10-18 24-18 30 0 42 50-24 90z', 'none', libre + ' stroke-dasharray="8 9"') + fourchette(80, 66) + couteau(160, 66) + coeur(120, 88, 0.75)),
  aucunHistorique: E('integree', 'Aucun historique', sol() + a(62, 46, recu(0, 0), 1.1) + horloge(166, 108, 32)),
  aucuneReservation: E('integree', 'Aucune réservation', sol() + chaise(52, 128) + chaise(188, 128, -1) + table(120, 118, 90) + assiette(120, 106, 18) + a(96, 34, calendrier(0, 0), 0.66)),
  aucunRestaurantProche: E('integree', 'Aucun restaurant à proximité', sol() + carte(68, 72) + repere(120, 100, '$surface') + p('M112 58l16 0', 'none')),
  horsLigne: E('prete', 'Connexion indisponible', sol() + telephone(91, 46) + p('M104 92q16-14 32 0M111 103q9-8 18 0', 'none') + c(120, 114, 3, '$trait') + p('M98 76l46 50', 'none', ' stroke="$action" stroke-width="6"') + eclat(58, 60, '$orange')),
  erreurServeur: E('integree', 'Le service ne répond pas', sol() + marmite(120, 156) + a(146, 70, `<g transform="rotate(34)">${r(-40, -4, 80, 9, 4, '$brun') + c(0, -10, 5, '$mangue')}</g>`) + vapeur(92, 84) + p('M178 114l14-5M180 132l16 2', 'none', libre)),
  pageIntrouvable: E('prete', 'Page introuvable', sol() + carte(68, 76) + loupe(120, 76, 34) + p('M108 68q2-14 14-12t8 14q-8 4-9 11M120 94h.5', 'none', ' stroke="$action" stroke-width="5"')),
  localisationIndisponible: E('prete', 'Position indisponible', sol() + repere(120, 142, '$ombre') + p('M78 54l84 84', 'none', ' stroke="$action" stroke-width="7"')),
  autoriserLocalisation: E('prete', 'Partager sa position', sol() + e(120, 146, 56, 15, 'none', libre + ' stroke-dasharray="7 8"') + repere(120, 142) + personne(58, 100, 2, 'court', '$vert') + eclat(178, 54)),
  aucuneComparaison: E('prete', 'Rien à comparer', sol() + assiette(76, 100, 40) + assiette(166, 100, 40) + a(76, 50, etiquette(0, 0, '$surface'), 0.6) + a(166, 50, etiquette(0, 0, '$surface'), 0.6) + p('M114 96h16M114 108h16', 'none', libre)),
  notificationsVides: E('prete', 'Aucune notification', sol() + a(120, 92, cloche2(0, 0), 1.6) + p('M166 44h14l-14 14h14M188 24h10l-10 10h10', 'none', libre)),
  panierVide: E('integree', 'Rien de choisi', sol() + p('M70 88h100l-12 62a8 8 0 0 1-8 7H90a8 8 0 0 1-8-7z', '$mangue') + p('M92 88c0-44 56-44 56 0', 'none', libre) + p('M96 102l6 42M120 102v42M144 102l-6 42', 'none', fin) + r(62, 80, 116, 12, 6, '$bois')),
  maintenance: E('prete', 'Maintenance en cours', sol() + toque(120, 82) + personne(120, 116, 2, 'chauve', '$surface') + p('M58 70l26 26M52 82a14 14 0 1 0 18-18', 'none', ' stroke="$action" stroke-width="7"') + etoile(188, 62)),
  donneesIndisponibles: E('integree', 'Informations momentanément indisponibles', sol() + r(84, 62, 72, 94, 16, '$surface') + r(90, 46, 60, 16, 5, '$action') + p('M98 96h44', 'none', libre + ' stroke-dasharray="6 8"') + horloge(178, 62, 24)),

  /* F. Nouvel utilisateur et compte */
  bienvenue: U('integree', 'Bienvenue sur Speedfood', sol() + facade(86, 82) + personne(48, 98, 2, 'tresses', '$vert') + personne(192, 98, 3, 'court', '$orange') + eclat(120, 46)),
  decouvrir: U('prete', 'Découvrir', sol() + a(30, 80, facade(0, 0, '$orange'), 0.9) + loupe(150, 82, 40) + assiette(150, 82, 30, 'arachide')),
  choisir: U('prete', 'Choisir', sol() + assiette(62, 104, 30, 'riz') + assiette(120, 90, 40, 'poisson') + assiette(184, 104, 30, 'alloco') + coche(120, 34, 17)),
  preferences: U('integree', 'Personnaliser ses préférences', sol() + r(52, 46, 136, 108, 14, '$surface') + p('M70 74h100M70 100h100M70 126h100', 'none', libre.replace('ligne', 'trait')) + c(98, 74, 10, '$action') + c(142, 100, 10, '$mangue') + c(112, 126, 10, '$vert')),
  creerCompte: U('integree', 'Créer un compte', sol() + personne(104, 82, 2, 'afro', '$vert') + c(160, 122, 22, '$action') + p('M160 111v22M149 122h22', 'none', ' stroke="$surface" stroke-width="5"')),
  connexion: U('integree', 'Se connecter', sol() + r(64, 40, 80, 116, 6, '$surface') + r(76, 52, 56, 104, 4, '$brun') + c(120, 106, 4, '$mangue') + c(176, 92, 18, '$mangue') + c(176, 92, 6, '$surface', fin) + p('M176 110v42M176 136h12M176 150h10', 'none', ' stroke="$ligne" stroke-width="5"')),
  motDePasseOublie: U('prete', 'Mot de passe oublié', sol() + r(78, 86, 84, 70, 14, '$mangue') + p('M94 86V68c0-34 52-34 52 0v18', 'none', ' stroke="$ligne" stroke-width="6"') + p('M110 114q0-12 11-11t9 11q-9 4-10 12M120 140h.5', 'none', ' stroke="$trait" stroke-width="5"')),
  compteCree: U('prete', 'Compte créé', sol() + personne(120, 84, 3, 'tresses', '$mangue') + coche(160, 120, 22) + eclat(56, 54) + eclat(190, 48, '$orange')),
  enregistrerAdresse: U('integree', 'Enregistrer une adresse', sol() + facade(58, 82, '$vert') + repere(172, 140) + p('M130 150h18', 'none', libre + ' stroke-dasharray="5 6"')),
  ajouterFavori: U('prete', 'Ajouter un favori', sol() + assiette(112, 104, 50, 'arachide') + coeur(170, 62, 1.3) + eclat(58, 48)),
  donnerAvis: U('integree', 'Donner un avis', sol() + r(52, 44, 136, 76, 18, '$surface') + p('M84 118l-8 28 34-28z', '$surface') + etoile(84, 82, 0.9) + etoile(120, 82, 0.9) + etoile(156, 82, 0.9)),
  activerNotifications: U('prete', 'Activer les notifications', sol() + telephone(91, 46) + a(120, 96, cloche2(0, 0), 0.75) + p('M72 66q-10 14 0 30M168 66q10 14 0 30', 'none', libre)),

  /* G. Campagnes (prospectif : aucune campagne n'existe encore dans le produit) */
  offreSpeciale: M('prospective', 'Offre spéciale', sol() + a(120, 92, etiquette(0, 0, '$action'), 1.9) + etoile(188, 40, 1.2) + eclat(52, 48)),
  offreLimitee: M('prospective', 'Offre limitée', sol() + horloge(146, 80, 44) + a(84, 122, etiquette(0, 0), 1.3) + p('M196 40l10-10M204 60h14', 'none', libre)),
  nouveauxRestaurants: M('prospective', 'Nouveaux restaurants', sol() + a(34, 84, facade(0, 0, '$vert'), 0.95) + a(132, 84, facade(0, 0, '$orange'), 0.95) + etoile(120, 44, 1.2) + eclat(58, 48) + eclat(186, 48)),
  selectionWeekend: M('prospective', 'Sélection du week-end', sol() + c(66, 58, 24, '$mangue') + p('M66 22v8M30 58h8M40 32l6 6M92 32l-6 6', 'none', libre) + assiette(130, 108, 46, 'poisson') + verre(196, 154, '$orange')),
  petitBudget: M('prospective', 'Petit budget', sol() + bol(108, 150, '$riz', '$vert') + piece(170, 84, 18) + piece(190, 122, 14)),
  repasAPartager: M('prospective', 'Repas à partager', sol() + assiette(120, 96, 64, 'rizGras') + [[46, 52], [194, 52], [46, 140], [194, 140]].map(([x, y]) => c(x, y, 14, '$peau2') + c(x, y, 6, '$surface', fin)).join('')),
  pauseDejeuner: M('prospective', 'Pause déjeuner', sol() + horloge(62, 62, 28) + assiette(140, 104, 48, 'attieke') + couteau(208, 82)),
  diner: M('prospective', 'Dîner', sol() + p('M58 34a26 26 0 1 0 20 44 30 30 0 0 1-20-44z', '$mangue') + table(130, 118, 140) + assiette(120, 106, 24, 'poulet') + r(172, 80, 12, 38, 3, '$surface') + p('M178 80q-8-9 0-18 8 9 0 18z', '$orange', fin)),
  ramadan: M('prospective', 'Ramadan et rupture du jeûne', sol() + p('M70 28a30 30 0 1 0 26 48 36 36 0 0 1-26-48z', '$mangue') + eclat(126, 36) + bol(130, 150, '$orange', '$vert') + [[66, 144], [82, 152], [190, 148]].map(([x, y]) => e(x, y, 10, 6, '$brun', fin)).join('') + verre(190, 138, '$riz')),
  fetes: M('prospective', 'Fêtes et célébrations', sol() + p('M38 34q82 40 164 0', 'none', libre) + [[62, 48, '$action'], [96, 56, '$mangue'], [144, 56, '$vert'], [178, 48, '$orange']].map(([x, y, k]) => p(`M${x} ${y}l-9 18h18z`, k as string, fin)).join('') + assiette(120, 116, 40, 'rizGras') + eclat(52, 112) + eclat(190, 112, '$action')),

  /* H. Espace professionnel */
  ajouterRestaurant: P('integree', 'Ajouter son restaurant', sol() + facade(72, 80) + c(166, 72, 22, '$vert') + p('M166 61v22M155 72h22', 'none', ' stroke="$surface" stroke-width="5"')),
  presenterMenu: P('integree', 'Présenter son menu', sol() + r(56, 36, 92, 122, 10, '$surface') + a(78, 66, mets('riz'), 0.6) + a(78, 104, mets('poulet'), 0.6) + p('M102 62h32M102 72h20M102 100h32M102 110h20M74 138h56', 'none', fin) + toque(184, 110)),
  attirerClients: P('prete', 'Attirer de nouveaux clients', sol() + facade(86, 82) + personne(44, 100, 1, 'afro', '$vert') + personne(196, 100, 2, 'foulard', '$orange') + repere(120, 70, '$mangue')),
  gererReservations: P('integree', 'Gérer ses réservations', sol() + calendrier(48, 28, 'coche') + r(136, 40, 58, 104, 10, '$surface') + [58, 84, 110].map(y => c(150, y, 6, '$mangue', fin) + p(`M162 ${y}h20`, 'none', fin)).join('') + toque(85, 132)),
  publierOffre: P('prete', 'Publier une offre', sol() + telephone(62, 46) + a(91, 96, etiquette(0, 0), 0.55) + a(168, 76, etiquette(0, 0, '$action'), 1.1) + p('M136 96l-10 6M140 112h-14', 'none', libre)),
  statistiques: P('prete', 'Consulter ses statistiques', sol() + r(48, 40, 144, 110, 14, '$surface') + barres(84, 132) + p('M70 132h100', 'none', fin)),
  recevoirAvis: P('prete', 'Recevoir des avis', sol() + toque(74, 104) + personne(74, 138, 2, 'chauve', '$surface') + r(118, 40, 90, 60, 16, '$surface') + p('M136 98l-12 22 34-22z', '$surface') + etoile(142, 70, 0.7) + etoile(164, 70, 0.7) + etoile(186, 70, 0.7)),
  developperActivite: P('prete', 'Développer son activité', sol() + a(28, 92, facade(0, 0), 0.86) + barres(124, 154) + p('M112 70l36-20 14 8 30-28M178 28l16 0 0 16', 'none', ' stroke="$ligne" stroke-width="5"')),
} satisfies Record<string, Illustration>;

export type NomIllustration = keyof typeof ILLUSTRATIONS;

const PAR_CATEGORIE: Record<string, NomIllustration> = {
  'cuisine-guineenne': 'catGuineenne', grillades: 'catGrillades', 'fast-food': 'catFastFood', 'petit-dejeuner': 'catPetitDejeuner', 'cuisines-afrique': 'catAfrique',
  'cuisines-monde': 'catMonde', patisseries: 'catPatisseries', boissons: 'catBoissons', traiteur: 'catTraiteur',
};
export const illustrationDeCategorie = (cle: string): NomIllustration => PAR_CATEGORIE[cle] ?? 'catGuineenne';

/** SVG complet, couleurs résolues. `couleur` permet au site de fournir des variables CSS à la place des valeurs. */
export function dessiner(nom: NomIllustration, palette: PaletteIllustration): string {
  const i = ILLUSTRATIONS[nom];
  const corps = `<g stroke="$trait" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${i.corps}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${i.viewBox}" width="100%" height="100%">${corps.replace(/\$([a-zA-Z0-9]+)/g, (_, role) => palette[role as RoleCouleur])}</svg>`;
}
