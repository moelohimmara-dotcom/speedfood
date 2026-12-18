import type { AnchorHTMLAttributes, ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { useId } from "react";
import type { LucideIcon } from "lucide-react";
import Search from "lucide-react/icons/search";
import BadgeCheck from "lucide-react/icons/badge-check";
import MapPin from "lucide-react/icons/map-pin";
import MessageCircle from "lucide-react/icons/message-circle";
import Star from "lucide-react/icons/star";
import ShieldCheck from "lucide-react/icons/shield-check";
import House from "lucide-react/icons/house";
import LayoutGrid from "lucide-react/icons/layout-grid";
import User from "lucide-react/icons/user";
import ChevronRight from "lucide-react/icons/chevron-right";
import Check from "lucide-react/icons/check";
import Info from "lucide-react/icons/info";
import TriangleAlert from "lucide-react/icons/triangle-alert";
import CircleCheck from "lucide-react/icons/circle-check";
import ImageIcon from "lucide-react/icons/image";
import Clock from "lucide-react/icons/clock";
import X from "lucide-react/icons/x";
import Lock from "lucide-react/icons/lock";
import Menu from "lucide-react/icons/menu";
import ChevronLeft from "lucide-react/icons/chevron-left";
import ChevronDown from "lucide-react/icons/chevron-down";
import TrendingUp from "lucide-react/icons/trending-up";
import TrendingDown from "lucide-react/icons/trending-down";
import ImagePlus from "lucide-react/icons/image-plus";
import Settings from "lucide-react/icons/settings";

// Un seul jeu d’icônes, comme l’application : Lucide (licence ISC), importé icône par icône, trait de 2.
import { Dessin } from "@/components/illustrations/Dessin";
import type { NomIllustration } from "@speedfood/shared/illustrations/catalogue";
const icones = {
  recherche: Search, verifie: BadgeCheck, position: MapPin, message: MessageCircle, etoile: Star, bouclier: ShieldCheck, accueil: House, categories: LayoutGrid, compte: User, chevron: ChevronRight, coche: Check, info: Info, alerte: TriangleAlert, ok: CircleCheck, image: ImageIcon,
  horloge: Clock, fermer: X, cadenas: Lock, menu: Menu, precedent: ChevronLeft, bas: ChevronDown, hausse: TrendingUp, baisse: TrendingDown, photo: ImagePlus, engrenage: Settings,
} as const satisfies Record<string, LucideIcon>;
export type NomIcone = keyof typeof icones;

// Composants de base Take It (lot 2). Purs et sans état : les écrans du lot 4 leur passent les données et l'état.

export function Icone({ nom, taille = 20, plein = false }: { nom: NomIcone; taille?: number; plein?: boolean }) {
  const Dessin = icones[nom];
  return <Dessin size={taille} strokeWidth={2} fill={plein ? "currentColor" : "none"} aria-hidden="true" />;
}

export function Logo({ hauteur = 32 }: { hauteur?: number }) {
  return (
    <span className="ti-logo" style={{ height: hauteur }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- images fixes du kit, sans optimisation nécessaire */}
      <img className="ti-logo--clair" src="/takeit/take-it-logo-couleur.png" alt="Take It" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="ti-logo--sombre" src="/takeit/take-it-logo-creme-fond-sombre.png" alt="Take It" />
    </span>
  );
}

type Variante = "principal" | "contacter" | "secondaire" | "contour" | "discret" | "danger";
type PropsBouton = { variante?: Variante; large?: boolean; grand?: boolean; compact?: boolean; enCours?: boolean; icone?: NomIcone };

export function Bouton({ variante = "principal", large, grand, compact, enCours, icone, children, className = "", disabled, ...reste }:
  PropsBouton & ButtonHTMLAttributes<HTMLButtonElement>) {
  const classes = ["ti-btn", `ti-btn--${variante}`, large && "ti-btn--large", grand && "ti-btn--grand", compact && "ti-btn--compact", className].filter(Boolean).join(" ");
  return (
    <button type="button" className={classes} disabled={disabled || enCours} aria-busy={enCours || undefined} {...reste}>
      {enCours ? <span className="ti-roue" aria-hidden="true" /> : icone && <Icone nom={icone} />}
      {children}
    </button>
  );
}

export function BoutonLien({ variante = "principal", large, icone, children, ...reste }: PropsBouton & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a className={["ti-btn", `ti-btn--${variante}`, large && "ti-btn--large"].filter(Boolean).join(" ")} {...reste}>
      {icone && <Icone nom={icone} />}
      {children}
    </a>
  );
}

export function Champ({ libelle, aide, erreur, multiligne, ...reste }:
  { libelle: string; aide?: string; erreur?: string; multiligne?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const decrit = erreur ? `${id}-e` : aide ? `${id}-a` : undefined;
  const commun = { id, className: "ti-saisie", "aria-invalid": erreur ? true : undefined, "aria-describedby": decrit };
  return (
    <div className="ti-champ">
      <label htmlFor={id}>{libelle}</label>
      {multiligne ? <textarea {...commun} placeholder={reste.placeholder} /> : <input {...commun} {...reste} />}
      {erreur ? <span id={`${id}-e`} className="ti-erreur">{erreur}</span> : aide && <span id={`${id}-a`} className="ti-aide">{aide}</span>}
    </div>
  );
}

export function Recherche({ libelle = "Rechercher un article, un commerce, un service", indication = "Article, commerce, service…", ...reste }:
  { libelle?: string; indication?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="ti-recherche" role="search">
      <Icone nom="recherche" />
      <input type="search" className="ti-saisie" aria-label={libelle} placeholder={indication} {...reste} />
    </div>
  );
}

export function Case({ libelle, ...reste }: { libelle: string } & InputHTMLAttributes<HTMLInputElement>) {
  return <label className="ti-case"><input type="checkbox" {...reste} />{libelle}</label>;
}

export function Puce({ actif, children, ...reste }: { actif?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className="ti-puce" aria-pressed={!!actif} {...reste}>{children}</button>;
}

type TypeBadge = "verifie" | "ouvert" | "ferme" | "garde" | "protege";
const texteBadge: Record<TypeBadge, [string, NomIcone?]> = {
  verifie: ["Vérifié", "verifie"], ouvert: ["Ouvert"], ferme: ["Fermé"], garde: ["De garde"], protege: ["Paiement protégé", "bouclier"],
};
export function Badge({ type, children }: { type: TypeBadge; children?: ReactNode }) {
  const [texte, icone] = texteBadge[type];
  return <span className={`ti-badge ti-badge--${type}`}>{icone && <Icone nom={icone} taille={16} />}{children ?? texte}</span>;
}

export function Note({ valeur, avis }: { valeur: number; avis: number }) {
  return (
    <span className="ti-note" aria-label={`Note ${valeur.toLocaleString("fr-FR")} sur 5, ${avis} avis`}>
      <Icone nom="etoile" taille={16} plein />{valeur.toLocaleString("fr-FR", { minimumFractionDigits: 1 })}
      <span className="ti-note__avis">({avis})</span>
    </span>
  );
}

/** Montant en francs guinéens, espaces fines et chiffres à largeur fixe. */
export function Prix({ montant }: { montant: number }) {
  return <span className="ti-prix">{montant.toLocaleString("fr-FR")} GNF</span>;
}

function Vignette({ image, alt, badge }: { image?: string; alt: string; badge?: ReactNode }) {
  return (
    <div className="ti-carte__image">
      {/* eslint-disable-next-line @next/next/no-img-element -- les écrans du lot 4 passeront next/image */}
      {image ? <img src={image} alt={alt} /> : <Icone nom="image" taille={32} />}
      {badge}
    </div>
  );
}

/** Carte d'un article vendu par un commerce. */
export function CarteArticle({ nom, prix, commerce, quartier, distance, image, protege, href = "#" }:
  { nom: string; prix: number; commerce: string; quartier: string; distance?: string; image?: string; protege?: boolean; href?: string }) {
  return (
    <a className="ti-carte" href={href}>
      <Vignette image={image} alt={nom} badge={protege && <Badge type="protege" />} />
      <div className="ti-carte__corps">
        <span className="ti-petit ti-fort ti-2-lignes">{nom}</span>
        <Prix montant={prix} />
        <span className="ti-carte__ligne">{commerce}</span>
        <span className="ti-carte__ligne"><Icone nom="position" taille={16} />{quartier}{distance && ` · ${distance}`}</span>
      </div>
    </a>
  );
}

/** Carte d'un établissement (commerce, restaurant, pharmacie). */
export function CarteEtablissement({ nom, categorie, quartier, ouvert, verifie, garde, note, image, href = "#" }:
  { nom: string; categorie: string; quartier: string; ouvert: boolean; verifie?: boolean; garde?: boolean; note?: { valeur: number; avis: number }; image?: string; href?: string }) {
  return (
    <a className="ti-carte" href={href}>
      <Vignette image={image} alt={nom} badge={garde && <Badge type="garde" />} />
      <div className="ti-carte__corps">
        <span className="ti-t3 ti-2-lignes">{nom}</span>
        <span className="ti-carte__ligne">{categorie} · {quartier}</span>
        {note && <span className="ti-carte__ligne"><Note {...note} /></span>}
        <span className="ti-carte__badges"><Badge type={ouvert ? "ouvert" : "ferme"} />{verifie && <Badge type="verifie" />}</span>
      </div>
    </a>
  );
}

/** Carte d'une annonce de particulier (immobilier, véhicule, objet), avec sa durée de vie. */
export function CarteAnnonce({ titre, prix, quartier, publiee, image, href = "#" }:
  { titre: string; prix: number; quartier: string; publiee: string; image?: string; href?: string }) {
  return (
    <a className="ti-carte ti-carte--horizontale" href={href}>
      <Vignette image={image} alt={titre} />
      <div className="ti-carte__corps">
        <span className="ti-petit ti-fort ti-2-lignes">{titre}</span>
        <Prix montant={prix} />
        <span className="ti-carte__ligne"><Icone nom="position" taille={16} />{quartier}</span>
        <span className="ti-legende ti-doux">{publiee}</span>
      </div>
    </a>
  );
}

/** Carte d'un prestataire de service : zone d'intervention et tarif indicatif. */
export function CartePrestation({ metier, nom, zone, tarif, verifie, note, href = "#" }:
  { metier: string; nom: string; zone: string; tarif: string; verifie?: boolean; note?: { valeur: number; avis: number }; href?: string }) {
  return (
    <a className="ti-carte" href={href}>
      <div className="ti-carte__corps">
        <span className="ti-surtitre">{metier}</span>
        <span className="ti-t3">{nom}</span>
        <span className="ti-carte__ligne"><Icone nom="position" taille={16} />Intervient : {zone}</span>
        <span className="ti-carte__badges">{verifie && <Badge type="verifie" />}{note && <Note {...note} />}</span>
        <span className="ti-petit" style={{ marginTop: 4 }}>À partir de <strong>{tarif}</strong></span>
      </div>
    </a>
  );
}

export function Liste({ lignes }: { lignes: { libelle: string; detail?: string; icone?: NomIcone; href: string }[] }) {
  return (
    <ul className="ti-liste">
      {lignes.map((l) => (
        <li key={l.libelle}>
          <a className="ti-liste__ligne" href={l.href}>
            {l.icone && <Icone nom={l.icone} taille={24} />}
            <span className="ti-liste__texte"><span className="ti-fort">{l.libelle}</span>{l.detail && <span className="ti-petit ti-doux">{l.detail}</span>}</span>
            <Icone nom="chevron" />
          </a>
        </li>
      ))}
    </ul>
  );
}

export function Onglets({ onglets, actif }: { onglets: string[]; actif: string }) {
  return (
    <div className="ti-onglets" role="tablist">
      {onglets.map((o) => <button key={o} type="button" role="tab" className="ti-onglet" aria-selected={o === actif}>{o}</button>)}
    </div>
  );
}

type TypeAlerte = "info" | "succes" | "danger" | "attention";
const iconeAlerte: Record<TypeAlerte, NomIcone> = { info: "info", succes: "ok", danger: "alerte", attention: "alerte" };
export function Alerte({ type = "info", titre, children }: { type?: TypeAlerte; titre: string; children?: ReactNode }) {
  return (
    <div className={`ti-alerte ti-alerte--${type}`} role={type === "danger" ? "alert" : "status"}>
      <Icone nom={iconeAlerte[type]} />
      <div><strong>{titre}</strong>{children}</div>
    </div>
  );
}

const DESSINS_VIDES: Partial<Record<string, NomIllustration>> = { recherche: "aucunResultat", alerte: "erreurServeur", panier: "panierVide" };

export function EtatVide({ icone = "recherche", titre, texte, action }: { icone?: NomIcone; titre: string; texte: string; action?: ReactNode }) {
  const dessin = DESSINS_VIDES[icone];
  return (
    <div className="ti-vide">
      {dessin ? <Dessin nom={dessin} taille="petite" /> : <span className="ti-vide__icone"><Icone nom={icone} taille={32} /></span>}
      <p className="ti-t3">{titre}</p>
      <p className="ti-petit ti-doux ti-vide__texte">{texte}</p>
      {action && <div className="ti-vide__action">{action}</div>}
    </div>
  );
}

/** Carte en cours de chargement (squelette), annoncée une seule fois aux lecteurs d'écran. */
export function CarteChargement() {
  return (
    <div className="ti-carte" aria-hidden="true">
      <div className="ti-carte__image ti-squelette" style={{ borderRadius: 0 }} />
      <div className="ti-carte__corps" style={{ gap: 8 }}>
        <div className="ti-squelette" style={{ height: 16, width: "80%" }} />
        <div className="ti-squelette" style={{ height: 16, width: "48%" }} />
        <div className="ti-squelette" style={{ height: 12, width: "64%" }} />
      </div>
    </div>
  );
}

export function BarreBas({ actif }: { actif: "accueil" | "recherche" | "categories" | "messages" | "compte" }) {
  const liens: [typeof actif, string, NomIcone][] = [
    ["accueil", "Accueil", "accueil"], ["recherche", "Rechercher", "recherche"], ["categories", "Catégories", "categories"],
    ["messages", "Messages", "message"], ["compte", "Compte", "compte"],
  ];
  return (
    <nav className="ti-barre-bas" aria-label="Navigation principale">
      {liens.map(([cle, libelle, icone]) => (
        <a key={cle} href="#" aria-current={cle === actif ? "page" : undefined}><Icone nom={icone} taille={24} />{libelle}</a>
      ))}
    </nav>
  );
}
