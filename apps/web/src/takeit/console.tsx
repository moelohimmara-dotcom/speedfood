import type { ReactNode, SelectHTMLAttributes } from "react";
import { useId } from "react";
import { Icone, type NomIcone } from "./composants";

// Composants de console Take It (espace vendeur, console équipe, espace livreur). Purs et sans état.
// Mobile d'abord : les tableaux deviennent des cartes sous 720 px de large, les sections de formulaire passent sur deux colonnes dès 720 px.

export function EntetePage({ titre, description, ariane, actions }:
  { titre: string; description?: string; ariane?: { libelle: string; href: string }[]; actions?: ReactNode }) {
  return (
    <div className="ti-page-entete">
      {ariane && (
        <nav aria-label="Fil d’Ariane">
          <ol className="ti-ariane">{ariane.map((a) => <li key={a.href}><a href={a.href}>{a.libelle}</a></li>)}</ol>
        </nav>
      )}
      <div className="ti-page-entete__ligne">
        <div className="ti-page-entete__texte">
          <h1 className="ti-t1">{titre}</h1>
          {description && <p className="ti-petit ti-doux">{description}</p>}
        </div>
        {actions && <div className="ti-page-entete__actions">{actions}</div>}
      </div>
    </div>
  );
}

/** Rangée de recherche et de filtres au-dessus d'un tableau. */
export function BarreOutils({ children }: { children: ReactNode }) {
  return <div className="ti-outils">{children}</div>;
}

export function Selecteur({ libelle, options, aide, erreur, libelleMasque, ...reste }:
  { libelle: string; options: string[]; aide?: string; erreur?: string; libelleMasque?: boolean } & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  const decrit = erreur ? `${id}-e` : aide ? `${id}-a` : undefined;
  return (
    <div className="ti-champ">
      <label htmlFor={id} className={libelleMasque ? "ti-masque" : undefined}>{libelle}</label>
      <div className="ti-select">
        <select id={id} className="ti-saisie" aria-invalid={erreur ? true : undefined} aria-describedby={decrit} {...reste}>
          {options.map((o) => <option key={o}>{o}</option>)}
        </select>
        <Icone nom="bas" />
      </div>
      {erreur ? <span id={`${id}-e`} className="ti-erreur">{erreur}</span> : aide && <span id={`${id}-a`} className="ti-aide">{aide}</span>}
    </div>
  );
}

export type TypeStatut = "attente" | "verifie" | "refuse" | "signale" | "suspendu";
const statuts: Record<TypeStatut, [string, NomIcone]> = {
  attente: ["En attente", "horloge"], verifie: ["Vérifié", "ok"], refuse: ["Refusé", "fermer"], signale: ["Signalé", "alerte"], suspendu: ["Suspendu", "cadenas"],
};
/** Statut de traitement : couleur et icône, jamais la couleur seule. */
export function Statut({ type }: { type: TypeStatut }) {
  const [texte, icone] = statuts[type];
  return <span className={`ti-badge ti-statut--${type}`}><Icone nom={icone} taille={16} />{texte}</span>;
}

/** Chiffre clé ; « favorable » dit si la variation est une bonne nouvelle (une hausse des litiges ne l'est pas). */
export function CarteChiffre({ libelle, valeur, evolution, periode = "sur 7 jours", favorable }:
  { libelle: string; valeur: string; evolution?: number; periode?: string; favorable?: boolean }) {
  const bon = favorable ?? (evolution ?? 0) >= 0;
  const signe = evolution && evolution > 0 ? "+" : evolution && evolution < 0 ? "−" : "";
  return (
    <div className="ti-chiffre">
      <span className="ti-petit ti-doux">{libelle}</span>
      <span className="ti-chiffre__valeur">{valeur}</span>
      {evolution !== undefined && (
        <span className={`ti-chiffre__evolution ti-chiffre__evolution--${bon ? "bon" : "mauvais"}`}>
          <Icone nom={evolution < 0 ? "baisse" : "hausse"} taille={16} />
          {signe}{Math.abs(evolution).toLocaleString("fr-FR")} %<span className="ti-doux">{periode}</span>
        </span>
      )}
    </div>
  );
}

type Colonne<T> = { titre: string; rendu: (l: T) => ReactNode; nombre?: boolean };
/**
 * Tableau de données. La première colonne nomme la ligne (titre de la carte sur téléphone).
 * Les rôles ARIA sont posés à la main : l'affichage en cartes ne doit pas effacer la structure de tableau.
 */
export function Tableau<T extends { id: string; nom: string }>({ legende, colonnes, lignes, selection, actions }:
  { legende: string; colonnes: Colonne<T>[]; lignes: T[]; selection?: boolean; actions?: (l: T) => ReactNode }) {
  return (
    <div className="ti-tableau-cadre">
      <table className="ti-tableau" role="table">
        <caption className="ti-masque">{legende}</caption>
        <thead role="rowgroup">
          <tr role="row">
            {selection && <th role="columnheader" scope="col" className="ti-tableau__case"><label className="ti-coche"><input type="checkbox" aria-label="Tout sélectionner" /></label></th>}
            {colonnes.map((c) => <th key={c.titre} role="columnheader" scope="col" className={c.nombre ? "ti-num" : undefined}>{c.titre}</th>)}
            {actions && <th role="columnheader" scope="col"><span className="ti-masque">Actions</span></th>}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {lignes.map((l) => (
            <tr key={l.id} role="row">
              {selection && <td role="cell" className="ti-tableau__case"><label className="ti-coche"><input type="checkbox" aria-label={`Sélectionner ${l.nom}`} /></label></td>}
              {colonnes.map((c, i) => (
                <td key={c.titre} role="cell" data-libelle={c.titre} className={[i === 0 && "ti-tableau__titre", c.nombre && "ti-num"].filter(Boolean).join(" ") || undefined}>{c.rendu(l)}</td>
              ))}
              {actions && <td role="cell" className="ti-tableau__actions">{actions(l)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Pages à montrer : la première, la dernière, la courante et ses voisines ; « … » entre les trous. */
function pagesVisibles(page: number, total: number): (number | "…")[] {
  const garder = new Set([1, total, page - 1, page, page + 1].filter((n) => n >= 1 && n <= total));
  const triees = [...garder].sort((a, b) => a - b);
  return triees.flatMap((n, i) => (i && n - triees[i - 1] > 1 ? ["…" as const, n] : [n]));
}
export function Pagination({ page, total, lien }: { page: number; total: number; lien: (n: number) => string }) {
  const pas = (n: number, texte: string, icone: NomIcone, apres?: boolean) => {
    const actif = n >= 1 && n <= total;
    return (
      <a className="ti-pagination__pas" href={actif ? lien(n) : undefined} aria-disabled={actif ? undefined : true}>
        {!apres && <Icone nom={icone} />}<span className="ti-pagination__texte">{texte}</span>{apres && <Icone nom={icone} />}
      </a>
    );
  };
  return (
    <nav className="ti-pagination" aria-label="Pagination">
      {pas(page - 1, "Précédent", "precedent")}
      <span className="ti-pagination__resume ti-petit">Page {page} sur {total}</span>
      <ol className="ti-pagination__pages">
        {pagesVisibles(page, total).map((n, i) => (
          <li key={i}>{n === "…" ? <span aria-hidden="true">…</span>
            : <a href={lien(n)} aria-current={n === page ? "page" : undefined} aria-label={`Page ${n}`}>{n}</a>}</li>
        ))}
      </ol>
      {pas(page + 1, "Suivant", "chevron", true)}
    </nav>
  );
}

/** Section d'un long formulaire : titre et explication à gauche dès 720 px, champs à droite. */
export function SectionFormulaire({ titre, description, children }: { titre: string; description?: string; children: ReactNode }) {
  return (
    <section className="ti-section-form">
      <div className="ti-section-form__grille">
        <div className="ti-section-form__entete">
          <h2 className="ti-t3">{titre}</h2>
          {description && <p className="ti-petit ti-doux">{description}</p>}
        </div>
        <div className="ti-section-form__champs">{children}</div>
      </div>
    </section>
  );
}

/** Ajout de photos : tuiles de 96 px, l'aperçu des photos déjà choisies avant la tuile d'ajout. */
export function EnvoiPhoto({ libelle, aide = "JPG ou PNG, 5 Mo au plus par photo.", photos = [] }: { libelle: string; aide?: string; photos?: string[] }) {
  const id = useId();
  return (
    <div className="ti-champ">
      <label htmlFor={id}>{libelle}</label>
      <input id={id} type="file" accept="image/*" multiple className="ti-masque" aria-describedby={`${id}-a`} />
      <div className="ti-photos">
        {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local avant envoi */}
        {photos.map((src, i) => <img key={src} src={src} alt={`Photo ${i + 1}`} />)}
        <label htmlFor={id} className="ti-envoi" aria-hidden="true"><Icone nom="photo" taille={24} />Ajouter</label>
      </div>
      <span id={`${id}-a`} className="ti-aide">{aide}</span>
    </div>
  );
}

/** Message bref après une action ; la page le place (en bas, au-dessus de la barre du bas) et le retire. */
export function Toast({ type = "succes", children, action }: { type?: "succes" | "danger" | "info"; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="ti-toast" role={type === "danger" ? "alert" : "status"}>
      <Icone nom={type === "succes" ? "ok" : type === "danger" ? "alerte" : "info"} />
      <span className="ti-toast__texte">{children}</span>
      {action}
    </div>
  );
}
