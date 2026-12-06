import type { ReactNode } from "react";
import Link from "next/link";
import { LienPanier } from "./panier-speedfood";
import { MessageCourt } from "./message-court";
import { LiensRubriques, type Rubrique } from "./liens-rubriques";
import { CadreDesign } from "@/takeit/cadre";
import { LogoSpeedfood } from "@/takeit/logo-speedfood";
import "./speedfood.css";

export type { Rubrique };

// Cadre des écrans client du nouveau design : en-tête (logo, panier, compte), contenu, barre du bas sur téléphone, liens dans l'en-tête sur ordinateur.
// Sans `actif`, la rubrique active se déduit de l'adresse (pages de compte).
/** Cadre sans accès serveur (utilisable aussi par les erreurs, composants client) : le pied de page arrive par `pied`. `sansMain` : la page fournit déjà sa propre balise <main> (pages de compte) ; le contenu est alors dans une <div>, pour ne pas imbriquer deux <main>. */
export function CadreSpeedfoodBase({ actif, sansMain, pied, children }: { actif?: Rubrique; sansMain?: boolean; pied?: ReactNode; children: ReactNode }) {
  return (
    <CadreDesign>
      <div className="sf-page">
        <a href="#sf-contenu" className="sf-evitement">Aller au contenu</a>
        <header className="sf-entete">
          <div className="sf-entete__ligne">
            <Link href="/" className="sf-entete__logo" aria-label="Speedfood, accueil"><LogoSpeedfood hauteur={28} /></Link>
            <nav className="sf-entete__liens" aria-label="Rubriques"><LiensRubriques actif={actif} /></nav>
            <LienPanier />
          </div>
        </header>
        {sansMain ? <div className="sf-contenu" id="sf-contenu" tabIndex={-1}>{children}</div> : <main className="sf-contenu" id="sf-contenu" tabIndex={-1}>{children}</main>}
        {pied}
        <MessageCourt />
        <nav className="sf-barre-bas" aria-label="Navigation principale"><LiensRubriques actif={actif} barreBas /></nav>
      </div>
    </CadreDesign>
  );
}
