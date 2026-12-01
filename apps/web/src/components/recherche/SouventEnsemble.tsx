import { pairesDuRestaurant, type Paire } from "@/lib/menu/apprentissage";
import { ZoneMesuree } from "./ZoneMesuree";

/**
 * « Souvent commandés ensemble » (lot 3 de la recherche, 01/12/2026) : les paires de plats de ce restaurant que de VRAIS clients ont commandées
 * ensemble au moins 5 fois (commandes réelles, calcul nocturne). Rien n'est affiché sous ce seuil : jamais d'association inventée.
 * Seuls les plats encore disponibles à la carte sont proposés.
 */
export function SouventEnsemble({ paires, plats }: { paires: readonly Paire[]; plats: readonly { id: string; nom: string; disponible: boolean }[] }) {
  const parId = new Map(plats.filter((p) => p.disponible).map((p) => [p.id, p.nom] as const));
  const lignes = pairesDuRestaurant(paires).filter((p) => parId.has(p.articleA) && parId.has(p.articleB));
  if (lignes.length === 0) return null;
  return (
    <ZoneMesuree rubrique="souvent_ensemble">
      <section className="souvent-ensemble" aria-labelledby="souvent-ensemble-titre">
        <h2 id="souvent-ensemble-titre" className="souvent-ensemble-titre">Souvent commandés ensemble</h2>
        <ul>
          {lignes.map((p) => (
            <li key={`${p.articleA}-${p.articleB}`}>
              <a href={`#plat-${p.articleA}`} data-bras="paire">{parId.get(p.articleA)}</a>
              {" + "}
              <a href={`#plat-${p.articleB}`} data-bras="paire">{parId.get(p.articleB)}</a>
              <span className="souvent-ensemble-nombre"> · {p.nombre} commandes</span>
            </li>
          ))}
        </ul>
      </section>
    </ZoneMesuree>
  );
}
