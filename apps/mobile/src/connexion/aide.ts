import { ORIGINE_CATALOGUE } from '../catalogue/client.ts';

/**
 * Aide et contact (parité Kotlin, lot 1, ligne A11) : numéro WhatsApp de l'assistance renseigné par l'administration, centre d'aide du site, questions fréquentes, liens légaux.
 * Route PUBLIQUE du Worker API (`GET /api/v1/aide`) : aucun jeton, aucun cookie, un seul essai. Toute anomalie donne « pas de numéro » : l'aide est un confort, jamais une erreur affichée.
 */
export const SITE_WEB = 'https://speedfood-app.moelohimmara.workers.dev';

/** Pages du site ouvertes dans le navigateur (mêmes adresses que l'appli Kotlin). */
export const LIENS_AIDE = {
  centre: SITE_WEB + '/aide',
  apropos: SITE_WEB + '/a-propos',
  conditions: SITE_WEB + '/conditions',
  confidentialite: SITE_WEB + '/confidentialite',
  credits: SITE_WEB + '/credits-photos',
} as const;

/** Chiffres seuls, indicatif inclus, de 8 à 15 chiffres (comme l'appli Kotlin) ; sinon `null`. */
export function lireNumeroAide(corps: unknown): string | null {
  if (!corps || typeof corps !== 'object' || Array.isArray(corps)) return null;
  const r = corps as { ok?: unknown; whatsapp?: unknown };
  if (r.ok !== true || typeof r.whatsapp !== 'string') return null;
  const chiffres = r.whatsapp.replace(/\D/g, '');
  return chiffres.length >= 8 && chiffres.length <= 15 ? chiffres : null;
}

const NUMERO_VALIDE = /^\d{8,15}$/;
/** Jamais un texte libre dans une adresse : seul un numéro de 8 à 15 chiffres en construit une. */
export function adresseWhatsApp(numero: string | null): string | null { return numero !== null && NUMERO_VALIDE.test(numero) ? 'https://wa.me/' + numero : null; }
export function adresseAppel(numero: string | null): string | null { return numero !== null && NUMERO_VALIDE.test(numero) ? 'tel:+' + numero : null; }

/** Numéro d'assistance, ou `null` (réseau coupé, statut d'erreur, réponse illisible). Un seul essai, 8 secondes au plus. */
export async function lireAide(fetcher: typeof fetch = fetch): Promise<string | null> {
  const controle = new AbortController(); const minuterie = setTimeout(() => controle.abort(), 8000);
  try {
    const r = await fetcher(ORIGINE_CATALOGUE + '/api/v1/aide', { method: 'GET', credentials: 'omit', signal: controle.signal, headers: { Accept: 'application/json' } });
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('application/json')) return null;
    const texte = await r.text(); if (texte.length > 8192) return null;
    return lireNumeroAide(JSON.parse(texte));
  } catch { return null; } finally { clearTimeout(minuterie); }
}

export interface QuestionAide { question: string; reponse: string }

/**
 * Questions fréquentes, fidèles à CETTE application (onglets Restaurants, Commandes, Panier, Compte ; connexion Google ; parcours refondu le 29/11/2026). Chaque réponse décrit seulement ce qui existe : une entrée est ajoutée quand la
 * fonction qu'elle explique est livrée (suppression de compte, réponse à une proposition de prix, test des notifications).
 */
export const QUESTIONS_AIDE: QuestionAide[] = [
  { question: 'Comment passer une commande ?', reponse: 'Choisissez un restaurant, touchez « + » sur vos plats, puis la barre rouge « Voir le panier ». Sur « Votre commande », vérifiez vos plats, choisissez à emporter ou livraison, puis touchez « Envoyer ma commande ». Il faut être connecté (Google ou e-mail). Le restaurant confirme ensuite votre commande : elle n’est ferme qu’à ce moment-là.' },
  { question: 'Comment payer ?', reponse: 'Vous réglez directement le restaurant, selon les moyens qu’il accepte. Une fois votre commande acceptée, vous pouvez déclarer votre règlement dans l’onglet « Commandes ». Le paiement en ligne n’est pas encore disponible dans l’application.' },
  { question: 'Où suivre ma commande ?', reponse: 'Dans l’onglet « Commandes », touchez « Suivre » sur la commande voulue : une frise montre où elle en est (envoyée, acceptée, prête, terminée). Actualisez le suivi pour lire son état courant ; une notification vous prévient aussi à chaque étape si vous les avez autorisées.' },
  { question: 'Le restaurant me propose un autre prix. Que faire ?', reponse: 'Dans l’onglet « Commandes », suivez la commande : la proposition s’affiche avec le nouveau total et ses conditions. Si vous l’acceptez, le restaurant doit encore confirmer votre commande. Si vous la refusez, la commande est annulée. Une proposition expire à l’heure indiquée.' },
  { question: 'Où gérer mon profil, mes adresses et mes favoris ?', reponse: 'Dans « Mon compte », touchez « Mon profil, mes adresses et mes favoris » : vous y changez votre pseudo, votre avatar et vos préférences, vous enregistrez jusqu’à 5 adresses de livraison et vous retrouvez vos restaurants favoris. Le cœur d’un favori se trouve sur la fiche du restaurant, une fois connecté.' },
  { question: 'J’ai oublié mon mot de passe.', reponse: 'Dans « Mon compte », touchez « Mot de passe oublié ? », indiquez votre adresse e-mail et ouvrez le lien reçu : il s’ouvre dans le navigateur, sur la page où vous choisissez un nouveau mot de passe de 12 caractères au moins. Regardez aussi vos courriers indésirables.' },
  { question: 'Comment supprimer mon compte et mes données ?', reponse: 'Dans « Mon compte », touchez « Supprimer mon compte », écrivez le mot SUPPRIMER puis confirmez. C’est définitif. Un compte professionnel (restaurant, livreur, équipe) ne peut pas être supprimé depuis l’application : écrivez-nous depuis cette page pour le fermer en toute sécurité.' },
  { question: 'Je ne reçois pas les notifications.', reponse: 'Vérifiez dans les réglages du téléphone que les notifications de Speedfood sont autorisées, et que vous êtes connecté. Elles nécessitent les services Google du téléphone. Sinon, actualisez le suivi dans « Mon compte ».' },
];

/** Questions du restaurateur (espace restaurateur de l'application). */
export const QUESTIONS_AIDE_RESTAURATEUR: QuestionAide[] = [
  { question: 'Où voir les commandes de mon restaurant ?', reponse: 'Dans « Mon compte », touchez « Espace restaurateur ». Les commandes à traiter s’y affichent ; vous pouvez les accepter, les refuser, les marquer prêtes ou terminées, ou proposer un autre prix.' },
  { question: 'Comment mettre à jour mon menu et mes horaires ?', reponse: 'Dans l’espace restaurateur, ouvrez le service et le menu : vous pouvez changer la disponibilité d’un plat, ses photos, vos horaires et le délai de préparation.' },
];
