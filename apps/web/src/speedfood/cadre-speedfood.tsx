import type { ReactNode } from "react";
import Link from "next/link";
import House from "lucide-react/icons/house";
import Search from "lucide-react/icons/search";
import Receipt from "lucide-react/icons/receipt";
import Heart from "lucide-react/icons/heart";
import User from "lucide-react/icons/user";
import ShoppingBag from "lucide-react/icons/shopping-bag";
import { CadreDesign } from "@/takeit/cadre";
import { LogoSpeedfood } from "@/takeit/logo-speedfood";
import "./speedfood.css";

export type Rubrique = "accueil" | "recherche" | "commandes" | "favoris" | "compte";

const RUBRIQUES: { cle: Rubrique; libelle: string; href: string; Icone: typeof House }[] = [
  { cle: "accueil", libelle: "Accueil", href: "/", Icone: House },
  { cle: "recherche", libelle: "Rechercher", href: "/recherche", Icone: Search },
  { cle: "commandes", libelle: "Commandes", href: "/compte/commandes", Icone: Receipt },
  { cle: "favoris", libelle: "Favoris", href: "/compte/favoris", Icone: Heart },
  { cle: "compte", libelle: "Compte", href: "/compte", Icone: User },
];

// Cadre des écrans client du nouveau design : en-tête (logo, panier, compte), contenu, barre du bas sur téléphone, liens dans l'en-tête sur ordinateur.
export function CadreSpeedfood({ actif, children }: { actif: Rubrique; children: ReactNode }) {
  const courant = (cle: Rubrique) => (cle === actif ? ("page" as const) : undefined);
  return (
    <CadreDesign>
      <div className="sf-page">
        <header className="sf-entete">
          <div className="sf-entete__ligne">
            <Link href="/" className="sf-entete__logo" aria-label="Speedfood, accueil"><LogoSpeedfood hauteur={28} /></Link>
            <nav className="sf-entete__liens" aria-label="Rubriques">
              {RUBRIQUES.map((r) => <Link key={r.cle} href={r.href} aria-current={courant(r.cle)}>{r.libelle}</Link>)}
            </nav>
            <Link href="/panier" className="sf-icone-lien" aria-label="Panier"><ShoppingBag size={24} strokeWidth={2} aria-hidden="true" /></Link>
          </div>
        </header>
        <main className="sf-contenu">{children}</main>
        <nav className="sf-barre-bas" aria-label="Navigation principale">
          {RUBRIQUES.map(({ cle, libelle, href, Icone }) => (
            <Link key={cle} href={href} aria-current={courant(cle)}>
              <span><Icone size={24} strokeWidth={2} aria-hidden="true" /></span>
              {libelle}
            </Link>
          ))}
        </nav>
      </div>
    </CadreDesign>
  );
}
