import { useEffect, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * Mouvement réduit — charte animations de la refonte 2026-11-09, complétée le 29/11/2026 par le réglage « Réduire les animations »
 * (Paramètres de l'application, sur cet appareil). Les animations sont réduites si ANDROID le demande OU si la personne l'a choisi dans Speedfood :
 * le réglage de l'appli ne peut qu'ajouter de la sobriété, jamais rallumer ce qu'Android a coupé.
 * Tant que la réponse d'Android n'est pas connue, aucune animation n'est supposée : les écrans utilisent `dureeMouvement` avec cette valeur,
 * et un écran animé doit aussi poser son état final sans animation si elle est activée. Effet : lancement (logo), transitions, visite guidée.
 */
export const CLE_ANIMATIONS_REDUITES = 'animations_reduites';
const ecouteurs = new Set<() => void>();
function lire(): boolean {
  if (Platform.OS === 'web') return false;
  try { return SecureStore.getItem(CLE_ANIMATIONS_REDUITES) === 'oui'; } catch { return false; }
}
let choixAppli = lire();
export const preferenceAnimations = {
  lire: () => choixAppli,
  abonner(e: () => void) { ecouteurs.add(e); return () => { ecouteurs.delete(e); }; },
  /** `false` si le stockage a refusé : le choix vaut jusqu'à la fermeture de l'appli. */
  changer(v: boolean): boolean {
    choixAppli = v; for (const e of ecouteurs) e();
    if (Platform.OS === 'web') return true;
    try { SecureStore.setItem(CLE_ANIMATIONS_REDUITES, v ? 'oui' : 'non'); return true; } catch { return false; }
  },
};
/** Réglage d'Android seul (« Supprimer les animations »), pour l'afficher dans les Paramètres. */
export function useMouvementReduitAndroid(): boolean {
  const [reduit, setReduit] = useState(false);
  useEffect(() => {
    let vivant = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => { if (vivant) setReduit(v); })
      .catch(() => undefined);
    const abonnement = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduit);
    return () => { vivant = false; abonnement.remove(); };
  }, []);
  return reduit;
}
export function usePreferenceAnimations(): boolean {
  return useSyncExternalStore(preferenceAnimations.abonner, preferenceAnimations.lire, preferenceAnimations.lire);
}
export function useMouvementReduit(): boolean {
  const android = useMouvementReduitAndroid();
  const appli = usePreferenceAnimations();
  return android || appli;
}
