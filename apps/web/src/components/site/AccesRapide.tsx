"use client";

/**
 * SF-12 (registre du 30/11/2026) : accès rapides en tête d'une page de questions. Toucher un raccourci ouvre la réponse (élément <details>)
 * et l'amène sous les yeux ; sans JavaScript, le lien d'ancre suffit à y descendre.
 */
export function AccesRapide({ libelle, liens }: { libelle: string; liens: readonly { ancre: string; texte: string }[] }) {
  return (
    <nav aria-label={libelle} className="acces-rapide">
      <p className="acces-rapide-titre">{libelle}</p>
      <ul>
        {liens.map((l) => (
          <li key={l.ancre}>
            <a
              href={`#${l.ancre}`}
              className="chip"
              onClick={() => {
                const cible = document.getElementById(l.ancre);
                if (cible instanceof HTMLDetailsElement) cible.open = true;
              }}
            >
              {l.texte}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
