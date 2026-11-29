import { createContext, useContext, useEffect, useSyncExternalStore, type PropsWithChildren } from 'react';
import { AppState, Appearance, Platform, StyleSheet, TurboModuleRegistry } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as SystemUI from 'expo-system-ui';
import { CLE_APPARENCE, PREFERENCE_PAR_DEFAUT, ecrirePreference, lirePreference, paletteDe, type Palette, type PreferenceApparence } from './apparence';

/**
 * Thème à chaud (29/11/2026) : un seul magasin, abonné par `useSyncExternalStore`. Changer d'apparence redessine les composants
 * abonnés SANS les démonter : même racine, mêmes clés, l'état des écrans (saisie, défilement, modale ouverte) est conservé.
 *
 * - La préférence est lue de façon SYNCHRONE au chargement (SecureStore) : pas d'éclair clair au lancement en mode sombre.
 * - « Système » suit `Appearance` (app.json `userInterfaceStyle: automatic`) ; les autres modes imposent la base à Android
 *   (`Appearance.setColorScheme`) pour que les contrôles natifs (interrupteurs, clavier, sélecteurs) suivent aussi.
 * - Portée : « Sur cet appareil ». Hors connexion, tout fonctionne : rien ne passe par le serveur.
 */
type Ecouteur = () => void;
const ecouteurs = new Set<Ecouteur>();

function lireStockage(): PreferenceApparence {
  if (Platform.OS === 'web') return PREFERENCE_PAR_DEFAUT;
  try { return lirePreference(SecureStore.getItem(CLE_APPARENCE)); } catch { return PREFERENCE_PAR_DEFAUT; }
}
let preference = lireStockage();
let systemeSombre: boolean | null = null;
let courante: Palette = paletteDe(preference, systemeSombre);

function imposerAAndroid(p: PreferenceApparence) {
  try {
    if (p.mode === 'systeme') Appearance.setColorScheme('unspecified');
    else Appearance.setColorScheme(paletteDe(p, null).sombre ? 'dark' : 'light');
  } catch { /* ancienne version de React Native : seul le dessin de l'appli suit */ }
}
/**
 * Ce qu'Android applique VRAIMENT à l'appli, lu au module natif à chaque fois. Essai émulateur 3.1.28 : l'évènement d'Appearance
 * arrive en retard ou se perd (première bascule manquée, bascule faite en arrière-plan jamais reçue), et `Appearance.getColorScheme()`
 * renvoie alors une valeur en cache. En mode Système, l'appli relit donc l'état natif au retour au premier plan et régulièrement tant qu'elle est ouverte.
 */
function lireAndroidSombre(): boolean {
  try {
    const natif = TurboModuleRegistry.get<{ getColorScheme(): string | null } & import('react-native').TurboModule>('Appearance');
    const v = natif?.getColorScheme();
    if (v === 'dark' || v === 'light') return v === 'dark';
  } catch { /* module absent : on retombe sur l'API publique */ }
  return Appearance.getColorScheme() === 'dark';
}
function relireSysteme() {
  if (preference.mode !== 'systeme') return;
  systemeSombre = lireAndroidSombre();
  recalculer();
}
function recalculer() {
  const suivante = paletteDe(preference, systemeSombre);
  if (suivante.id === courante.id) return;
  courante = suivante;
  for (const e of ecouteurs) e();
}

let demarre = false;
/** Branché une fois, par la racine : écoute Android et pose le schéma natif. */
function demarrer() {
  if (demarre) return; demarre = true;
  imposerAAndroid(preference);
  systemeSombre = preference.mode === 'systeme' ? lireAndroidSombre() : null;
  recalculer();
  Appearance.addChangeListener(() => { relireSysteme(); setTimeout(relireSysteme, 300); });
  AppState.addEventListener('change', etat => { if (etat === 'active') { relireSysteme(); setTimeout(relireSysteme, 500); } });
  // Filet : une lecture native par seconde et demie, seulement en mode Système et appli au premier plan (un appel synchrone, sans rendu si rien ne change).
  setInterval(() => { if (AppState.currentState === 'active') relireSysteme(); }, 1500);
}

export const magasinTheme = {
  palette: () => courante,
  preference: () => preference,
  /** Ce qu'Android annonce, connu seulement quand Speedfood suit le système (sinon l'appli l'a imposé) : `null` = inconnu. */
  systemeSombre: () => systemeSombre,
  abonner(e: Ecouteur) { ecouteurs.add(e); return () => { ecouteurs.delete(e); }; },
  /** Applique ET enregistre. `false` si le stockage a refusé : le thème reste appliqué jusqu'à la fermeture de l'appli. */
  appliquer(p: PreferenceApparence): boolean {
    preference = p;
    imposerAAndroid(p);
    systemeSombre = p.mode === 'systeme' ? lireAndroidSombre() : null;
    recalculer();
    for (const e of ecouteurs) e();
    // Le passage en « suivre le système » est appliqué par Android un instant plus tard : on relit une fois installé.
    if (p.mode === 'systeme') { setTimeout(relireSysteme, 300); setTimeout(relireSysteme, 1000); }
    if (Platform.OS === 'web') return true;
    try { SecureStore.setItem(CLE_APPARENCE, ecrirePreference(p)); return true; } catch { return false; }
  },
};

/** Racine : démarre l'écoute d'Android. À monter une seule fois, au-dessus de tout l'arbre. */
export function RacineTheme({ children }: PropsWithChildren) {
  useEffect(() => { demarrer(); }, []);
  // Fond de la fenêtre Android (derrière le clavier, pendant les transitions) : il suit la palette.
  const c = useCouleurs();
  useEffect(() => { void SystemUI.setBackgroundColorAsync(c.fond).catch(() => undefined); }, [c.fond]);
  return children;
}

/** Aperçu de l'éditeur : force une palette pour un sous-arbre, sans rien appliquer au reste de l'appli. */
const PaletteForcee = createContext<Palette | null>(null);
export function ApercuPalette({ palette, children }: PropsWithChildren<{ palette: Palette }>) {
  return <PaletteForcee.Provider value={palette}>{children}</PaletteForcee.Provider>;
}

/** Palette appliquée (ou celle de l'aperçu englobant). Le composant se redessine à chaque changement d'apparence. */
export function useCouleurs(): Palette {
  const globale = useSyncExternalStore(magasinTheme.abonner, magasinTheme.palette, magasinTheme.palette);
  return useContext(PaletteForcee) ?? globale;
}
export function usePreferenceApparence(): PreferenceApparence {
  return useSyncExternalStore(magasinTheme.abonner, magasinTheme.preference, magasinTheme.preference);
}

/**
 * Feuille de style thémable : `const useS = feuille(c => ({ ... }))` puis `const s = useS()` dans le composant.
 * Le corps est le même qu'un `StyleSheet.create` (le paramètre `c` remplace l'import des couleurs) ; une feuille par palette, calculée une fois.
 */
export function feuille<T extends StyleSheet.NamedStyles<T>>(fabrique: (c: Palette) => T): () => T {
  const cache = new Map<string, T>();
  return function useFeuille(): T {
    const c = useCouleurs();
    let s = cache.get(c.id);
    if (!s) { s = StyleSheet.create(fabrique(c)); cache.set(c.id, s); }
    return s;
  };
}
