import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import type { RubriqueMesuree, StatBras } from '../../../../packages/shared/src/menu/apprentissage.ts';
import { fileMesures, lignesAffiche, lireStatsExploration } from './mesure-appli';

const VIDE = new Map<string, StatBras>();

/** Compte une fois l'affichage d'une rubrique ; recompté quand la liste de bras change (nouvelle recherche, retour à l'accueil). */
export function useAffichageMesure(rubrique: RubriqueMesuree, bras: readonly string[]): void {
  const cle = bras.join('|');
  useEffect(() => {
    if (cle) fileMesures.noter(lignesAffiche(rubrique, cle.split('|')));
  }, [rubrique, cle]);
}

/** Même chose sous forme de composant, pour un écran qui calcule ses bras après ses retours anticipés. N'affiche rien. */
export function MesureAffichage({ rubrique, bras }: { rubrique: RubriqueMesuree; bras: readonly string[] }): null {
  useAffichageMesure(rubrique, bras);
  return null;
}

/** Statistiques d'une rubrique explorée (vides tant qu'elles ne sont pas lues : ordre d'origine). */
export function useStatsExploration(rubrique: RubriqueMesuree): ReadonlyMap<string, StatBras> {
  const [stats, setStats] = useState<ReadonlyMap<string, StatBras>>(VIDE);
  useEffect(() => {
    let actif = true;
    void lireStatsExploration().then(m => { if (actif) setStats(m.get(rubrique) ?? VIDE); });
    return () => { actif = false; };
  }, [rubrique]);
  return stats;
}

/** Envoie ce qui attend quand l'appli passe en arrière-plan (sinon le lot partirait au retour, ou jamais). */
export function useViderMesuresEnArrierePlan(): void {
  useEffect(() => {
    const abonnement = AppState.addEventListener('change', etat => { if (etat !== 'active') fileMesures.vider(); });
    return () => abonnement.remove();
  }, []);
}
