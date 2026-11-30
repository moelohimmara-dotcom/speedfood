/**
 * Structure des Paramètres (29/11/2026) : logique PURE, sans React.
 *
 * - « Paramètres de l'application » : communs à tous, visiteur compris (apparence, confort, notifications, autorisations, aide, version).
 * - « Paramètres client / restaurant / livreur / équipe » : selon l'ESPACE ACTIF, toujours « Général » puis « Avancé ».
 * Les espaces proposés viennent des rôles que le SERVEUR reconnaît au compte (`/api/v1/moi`) ; l'espace équipe n'apparaît que pour un compte
 * habilité, et chaque action d'équipe est revérifiée par le serveur (route par route), y compris quand l'écran est ouvert directement.
 * Chaque ligne mène à une action réelle et dit sa PORTÉE, qui correspond à l'endroit où le réglage est réellement gardé.
 */
export type EspaceParametres = 'client' | 'restaurant' | 'livreur' | 'equipe';
export type Portee = 'appareil' | 'compte' | 'restaurant' | 'equipe';
/** Ce que la ligne déclenche ; l'écran relie chaque action à un vrai geste (ouvrir un espace, basculer un réglage, ouvrir une page). */
export type ActionParametre =
  | 'profil' | 'preferences' | 'alertes' | 'oublier-commandes' | 'confidentialite' | 'supprimer-compte'
  | 'son-commandes' | 'poste-fixe-restaurant' | 'espace-restaurant'
  | 'poste-fixe-livreur' | 'espace-livreur' | 'autorisations'
  | 'espace-equipe';
export interface LigneParametre { cle: ActionParametre; titre: string; sousTitre: string; portee: Portee; interrupteur?: boolean }
export interface RolesParametres { connectee: boolean; restaurant: string | null; livreur: boolean; equipe: string | null }
/** Fonction d'équipe en français (essai émulateur 3.1.28 : « super_admin » s'affichait tel quel). Inconnue : mise en forme lisible, jamais vide. */
const ROLES_EQUIPE: Record<string, string> = { super_admin: 'Administration générale', admin: 'Administration', support: 'Support', operations: 'Opérations', contenu: 'Contenus', finance: 'Finances', finances: 'Finances' };
export function libelleRoleEquipe(role: string): string {
  const r = role.trim();
  if (ROLES_EQUIPE[r]) return ROLES_EQUIPE[r];
  const lisible = r.replace(/_/g, ' ');
  return lisible ? lisible.charAt(0).toUpperCase() + lisible.slice(1) : 'Membre';
}
export interface EspaceDisponible { id: EspaceParametres; titre: string; perimetre: string }

export const TITRES_ESPACES: Record<EspaceParametres, string> = {
  client: 'Paramètres client', restaurant: 'Paramètres restaurant', livreur: 'Paramètres livreur', equipe: 'Paramètres équipe',
};
const NOMS_COURTS: Record<EspaceParametres, string> = { client: 'Client', restaurant: 'Restaurant', livreur: 'Livreur', equipe: 'Équipe Speedfood' };
export const nomCourtEspace = (e: EspaceParametres) => NOMS_COURTS[e];

/** Espaces du compte, dans un ordre fixe. Un visiteur n'en a aucun : il ne voit que les paramètres de l'application. */
export function espacesDisponibles(r: RolesParametres): EspaceDisponible[] {
  if (!r.connectee) return [];
  const l: EspaceDisponible[] = [{ id: 'client', titre: TITRES_ESPACES.client, perimetre: 'Votre compte' }];
  if (r.restaurant !== null) l.push({ id: 'restaurant', titre: TITRES_ESPACES.restaurant, perimetre: r.restaurant ? `Restaurant ${r.restaurant}` : 'Votre restaurant' });
  if (r.livreur) l.push({ id: 'livreur', titre: TITRES_ESPACES.livreur, perimetre: 'Votre activité de livreur' });
  if (r.equipe !== null) l.push({ id: 'equipe', titre: TITRES_ESPACES.equipe, perimetre: r.equipe ? `Fonction : ${libelleRoleEquipe(r.equipe)}` : 'Votre fonction dans l’équipe' });
  return l;
}
/** Espace actif : celui gardé sur l'appareil s'il est encore permis par le serveur, sinon le premier. Un espace retiré par le serveur n'est jamais repris. */
export function espaceActif(garde: string | null, dispo: readonly EspaceDisponible[]): EspaceParametres | null {
  if (dispo.length === 0) return null;
  return dispo.find(d => d.id === garde)?.id ?? dispo[0].id;
}

export function libellePortee(p: Portee, r: RolesParametres): string {
  if (p === 'appareil') return 'Sur cet appareil';
  if (p === 'compte') return 'Pour votre compte';
  if (p === 'restaurant') return r.restaurant ? `Pour le restaurant ${r.restaurant}` : 'Pour votre restaurant';
  return 'Pour l’équipe Speedfood';
}

/** Réglages de chaque espace, « Général » puis « Avancé ». Seulement ce que le produit et le serveur prennent réellement en charge. */
export function rubriques(e: EspaceParametres): { general: LigneParametre[]; avance: LigneParametre[] } {
  switch (e) {
    case 'client': return {
      general: [
        { cle: 'profil', titre: 'Coordonnées et adresses', sousTitre: 'Pseudo, adresses de livraison et points de repère enregistrés', portee: 'compte' },
        { cle: 'preferences', titre: 'Préférences et allergies', sousTitre: 'Goûts, régime, budget : ils classent les restaurants qui proposent le plat cherché', portee: 'compte' },
        { cle: 'alertes', titre: 'Alertes de commande', sousTitre: 'Autorisation Android et essai d’une notification', portee: 'appareil' },
      ],
      avance: [
        { cle: 'confidentialite', titre: 'Confidentialité et données', sousTitre: 'Ce que Speedfood garde, et pourquoi', portee: 'compte' },
        { cle: 'oublier-commandes', titre: 'Commandes gardées sur ce téléphone', sousTitre: 'Les oublier efface aussi leur clé de suivi', portee: 'appareil' },
        { cle: 'supprimer-compte', titre: 'Supprimer mon compte', sousTitre: 'Définitif : vos données personnelles sont effacées', portee: 'compte' },
      ],
    };
    case 'restaurant': return {
      general: [
        { cle: 'son-commandes', titre: 'Son des nouvelles commandes', sousTitre: 'Le téléphone sonne à chaque commande à traiter', portee: 'appareil', interrupteur: true },
        { cle: 'alertes', titre: 'Alertes de nouvelles commandes', sousTitre: 'Autorisation Android et essai d’une notification', portee: 'appareil' },
        { cle: 'espace-restaurant', titre: 'Service, menu et disponibilité des plats', sousTitre: 'Ouvrir ou fermer le service, rendre un plat indisponible', portee: 'restaurant' },
      ],
      avance: [
        { cle: 'poste-fixe-restaurant', titre: 'Poste fixe', sousTitre: 'L’écran de la console reste allumé tant que le restaurant est ouvert', portee: 'appareil', interrupteur: true },
        { cle: 'espace-restaurant', titre: 'Historique et activité', sousTitre: 'Commandes passées et journal du restaurant', portee: 'restaurant' },
      ],
    };
    case 'livreur': return {
      general: [
        { cle: 'espace-livreur', titre: 'Disponibilité et courses', sousTitre: 'Passer en ligne ou hors ligne, voir les offres', portee: 'compte' },
        { cle: 'alertes', titre: 'Alertes de nouvelles courses', sousTitre: 'Autorisation Android et essai d’une notification', portee: 'appareil' },
      ],
      avance: [
        { cle: 'poste-fixe-livreur', titre: 'Mode poste fixe', sousTitre: 'L’écran reste allumé pendant toute la livraison', portee: 'appareil', interrupteur: true },
        { cle: 'autorisations', titre: 'Position et suivi', sousTitre: 'Sans la position, le client ne voit pas où en est sa course en cours', portee: 'appareil' },
      ],
    };
    case 'equipe': return {
      general: [
        { cle: 'espace-equipe', titre: 'Espace de travail', sousTitre: 'Commandes, catalogue, contenus : selon votre fonction', portee: 'equipe' },
        { cle: 'alertes', titre: 'Alertes de l’équipe', sousTitre: 'Autorisation Android et essai d’une notification', portee: 'appareil' },
      ],
      avance: [
        { cle: 'espace-equipe', titre: 'Accès et règles opérationnelles', sousTitre: 'Chaque modification collective est contrôlée par le serveur selon vos droits', portee: 'equipe' },
      ],
    };
  }
}
/** Clé de l'espace actif, gardée sur l'appareil. */
export const CLE_ESPACE_PARAMETRES = 'parametres_espace_actif';
/** Sélecteur d'apparence ouvert au pilote seulement, tant que tous les écrans ne sont pas migrés au thème (décision du 29/11/2026). */
export const CLE_PILOTE_APPARENCE = 'apparence_pilote';
export const APPUIS_POUR_PILOTE = 7;
