// Pur, sans dépendance : testable seul (npm run test:unit).
import { FAMILLES_PLATS, famillesDuMoment, momentDeLaJournee, normaliserPourFamille } from "./equivalences-plats";

/** Plat minimal pour choisir la photo d'une famille : un vrai plat du catalogue, disponible, avec sa photo. */
export interface PlatPourFamille {
  nom: string;
  photo: string | null;
  disponible: boolean;
  /** Prix du plat, pour le « dès » : facultatif (l'accueil ne l'affiche pas). */
  prixGnf?: number;
}

/** Famille sans photo à elle : on prend la photo d'un plat voisin (09/12/2026, « Bouillie » sans photo : un potage). */
const REPLI_PHOTO: Record<string, RegExp> = { bouillie: /\b(potage|soupe)\b/ };

/**
 * Photo de chaque famille : celle d'un plat RÉEL du catalogue qui en fait partie (disponible et photographié), jamais une image inventée.
 * Une même photo ne sert jamais à deux familles ; un plat qui n'appartient qu'à une famille (« Fonio sauce gombo ») passe avant un plat partagé
 * (« Bouillie de fonio »). Une famille sans plat dans le catalogue n'est pas proposée (elle mènerait à une recherche vide).
 */
export function famillesAvecPhotos(plats: Iterable<PlatPourFamille>): { cle: string; libelle: string; q: string; photo: string | null; miniGnf: number | null; duMoment: boolean }[] {
  const propres = new Map<string, string[]>();
  const partagees = new Map<string, string[]>();
  const repli = new Map<string, string[]>();
  const minis = new Map<string, number>();
  const ajouter = (m: Map<string, string[]>, cle: string, url: string) => {
    const liste = m.get(cle) ?? [];
    if (liste.length < 6 && !liste.includes(url)) liste.push(url);
    m.set(cle, liste);
  };
  for (const p of plats) {
    const n = normaliserPourFamille(p.nom);
    const familles = FAMILLES_PLATS.filter((f) => f.motif.test(n));
    for (const f of familles) {
      if (!propres.has(f.cle)) { propres.set(f.cle, []); partagees.set(f.cle, []); }
      if (p.disponible && p.photo) ajouter(familles.length === 1 ? propres : partagees, f.cle, p.photo);
      if (p.disponible && p.prixGnf && p.prixGnf > 0) minis.set(f.cle, Math.min(minis.get(f.cle) ?? Infinity, p.prixGnf));
    }
    if (p.disponible && p.photo) for (const [cle, motif] of Object.entries(REPLI_PHOTO)) if (motif.test(n)) ajouter(repli, cle, p.photo);
  }
  const prises = new Set<string>();
  const photos = new Map<string, string | null>();
  for (const f of FAMILLES_PLATS) {
    if (!propres.has(f.cle)) continue;
    const liste = [...(propres.get(f.cle) ?? []), ...(partagees.get(f.cle) ?? []), ...(repli.get(f.cle) ?? [])];
    const photo = liste.find((u) => !prises.has(u)) ?? null;
    if (photo) prises.add(photo);
    photos.set(f.cle, photo);
  }
  // Lot 2 : les familles du moment d'abord (bouillie le matin, riz sauce à midi, braisés le soir), pour tous.
  return famillesDuMoment(FAMILLES_PLATS, new Date()).filter((f) => photos.has(f.cle)).map((f) => ({ cle: f.cle, libelle: f.libelle, q: f.q, photo: photos.get(f.cle) ?? null, miniGnf: minis.get(f.cle) ?? null, duMoment: f.moments.includes(momentDeLaJournee(new Date())) }));
}
