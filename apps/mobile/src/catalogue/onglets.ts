import type { NomIcone } from '../design/Icone.tsx';
import { COMMANDE_EN_LIGNE_DANS_APPLI } from './mode-reservation.ts';
/**
 * Barre d'onglets du client (parité Kotlin, écart G18) : Restaurants, Commandes, Panier, Compte. Logique pure, sans interface : l'onglet actif se déduit de l'état des écrans
 * (les écrans « Panier » et « Compte » sont rendus dans la page, sous la barre) et chaque appui donne l'état voulu. Les espaces professionnels gardent leur propre coque, sans cette barre.
 */
export type IdOnglet = 'restaurants' | 'reservations' | 'commandes' | 'panier' | 'compte';
type Onglet = { id: IdOnglet; libelle: string; icone: NomIcone };
const ANCIENS: ReadonlyArray<Onglet> = [
  { id: 'restaurants', libelle: 'Restaurants', icone: 'plat' },
  { id: 'commandes', libelle: 'Commandes', icone: 'document' },
  { id: 'panier', libelle: 'Panier', icone: 'panier' },
  { id: 'compte', libelle: 'Compte', icone: 'compte' },
];
const RESERVATION: ReadonlyArray<Onglet> = [
  { id: 'restaurants', libelle: 'Restaurants', icone: 'plat' },
  { id: 'reservations', libelle: 'Réservations', icone: 'horloge' },
  { id: 'compte', libelle: 'Compte', icone: 'compte' },
];
/** Onglets de la barre : « Restaurants, Réservations, Compte » (SF-PIVOT-003) ; avec la commande en ligne, l'ancienne barre « Restaurants, Commandes, Panier, Compte ». */
export const ongletsVisibles = (commandeEnLigne: boolean): ReadonlyArray<Onglet> => (commandeEnLigne ? ANCIENS : RESERVATION);
export const ONGLETS = ongletsVisibles(COMMANDE_EN_LIGNE_DANS_APPLI);
/** Onglet marqué dans la barre : les écrans « Commandes » et « Panier » restent atteignables (commande déjà passée, notification) mais n'ont plus d'onglet, « Compte » les porte. */
export function ongletMisEnAvant(id: IdOnglet, commandeEnLigne: boolean = COMMANDE_EN_LIGNE_DANS_APPLI): IdOnglet {
  return !commandeEnLigne && (id === 'commandes' || id === 'panier') ? 'compte' : id;
}
export interface DemandeCompte { reference: string | null; espaceRestaurateur?: boolean; /** Liste « Mes réservations » (onglet Réservations). */ reservations?: boolean }
export interface EtatOnglets { panierOuvert: boolean; compteOuvert: boolean; demandeCompte: DemandeCompte | null }
/** Le panier garde la priorité ; un compte ouvert avec une demande de commandes (notification, commande envoyée, onglet Commandes) est l'onglet Commandes. */
export function ongletActif(e: EtatOnglets): IdOnglet {
  if (e.panierOuvert) return 'panier';
  if (e.compteOuvert) return e.demandeCompte?.reservations ? 'reservations' : e.demandeCompte !== null && !e.demandeCompte.espaceRestaurateur ? 'commandes' : 'compte';
  return 'restaurants';
}
export function etatPourOnglet(id: IdOnglet): EtatOnglets {
  switch (id) {
    case 'restaurants': return { panierOuvert: false, compteOuvert: false, demandeCompte: null };
    case 'panier': return { panierOuvert: true, compteOuvert: false, demandeCompte: null };
    case 'compte': return { panierOuvert: false, compteOuvert: true, demandeCompte: null };
    case 'reservations': return { panierOuvert: false, compteOuvert: true, demandeCompte: { reference: null, reservations: true } };
    case 'commandes': return { panierOuvert: false, compteOuvert: true, demandeCompte: { reference: null } };
  }
}
export function libelleBadge(n: number): string | null { return n <= 0 ? null : n > 99 ? '99+' : String(n); }
export function libelleOnglet(id: IdOnglet, articles: number): string {
  const nom = [...ANCIENS, ...RESERVATION].find(o => o.id === id)!.libelle;
  if (id !== 'panier') return nom;
  return articles <= 0 ? `${nom}, vide` : `${nom}, ${articles} article${articles > 1 ? 's' : ''}`;
}
