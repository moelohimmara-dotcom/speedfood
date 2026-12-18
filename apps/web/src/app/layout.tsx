import { PROMESSE_PAR_DEFAUT } from "@/lib/parametres/promesse-defauts";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { FournisseurCommande } from "@/components/commande/ouverture";
import { commandeEnLigneOuverte } from "@/lib/commande/ouverture-serveur";
import { ConsoleProviders } from "@/components/console/ConsoleProviders";
// Feuille de base du design système (tout est sous .ti) : importée ici, sinon la page 404 du nouveau design (rendue par app/not-found) ne la reçoit pas.
import "@/takeit/takeit.css";
import { figtree, unbounded } from "@/takeit/polices";
import "./utilitaires.css";
import "./globals.css";
import "./theme.css";
import "./components.css";
import "./dessins.css";
import "./questions.css";
import "./landing.css";
import "./catalogue.css";
import "./notation.css";
import "./aide-choix.css";
import "./sur-place.css";
import "./installer.css";
import "./marche.css";
import "./cadre.css";
import "./public.css";
import "./public-pages.css";
import "./public-info.css";
import "./public-mouvement.css";
import "./fiche-refonte.css";
import "./polices.css";
import "./controles.css";
import "./paiement.css";
import "./affiche.css";
import "./documents.css";
import "./public-segments.css";
import "./admin.css";
import "./console-resto.css";
import "./console.css";
import "./console-b.css";
import "./fantaisie.css";
import "./console-sx.css";
import "./boucles.css";
import "./vecteurs.css";
import "./decouverte-b.css";
import "./envie-b.css";
import "./cms-public.css";
import "./studio-blocs.css";
import "./studio-editeur.css";
import "./partenariat.css";
import "./reservation.css";
import "./recherche-offres.css";
import { EnregistrementServiceWorker } from "@/components/EnregistrementServiceWorker";
import { FichiersAnimes } from "@/components/FichiersAnimes";
import { cssJetonsSite } from "@/lib/studio/jetons-lecture";

// next/font auto-héberge les polices au build (aucune requête vers Google Fonts au runtime) :
// répond à la note performance de DESIGN-SYSTEM.md sur le coût des données mobiles à Conakry.
// Direction typographique du 29/11/2026, la même que l'appli Android : Bricolage Grotesque 700 pour les titres, DM Sans pour le reste
// (700 : plats, prix, boutons ; 600 : navigation, filtres, libellés ; 400 : descriptions). Manrope et Barlow Condensed sont retirées ;
// leurs anciens noms de variables restent des alias (globals.css) pour les jetons déjà enregistrés dans le studio.

// Titres du site public (direction B, décision du 4 octobre 2026). Pas de préchargement : le fichier n'est téléchargé que
// par les pages dont le CSS l'utilise (site public), jamais par la console.
// Police auto-hébergée (fichier variable officiel, graisses 700 à 800) : Google Fonts sert désormais Bricolage
// par des adresses sans extension que le chargeur de Next 16 ne sait pas lire — la construction échouait en amont.
const bricolage = localFont({
  src: "./fonts/bricolage-grotesque.woff2",
  variable: "--font-bricolage",
  weight: "700",
  display: "swap",
  preload: false,
});

// DM Sans des auteurs (googlefonts/dm-fonts, licence OFL jointe) : contrairement aux fichiers servis par Google Fonts, ils contiennent
// les chiffres à largeur fixe (tnum), que les montants du panier, de la commande et du paiement demandent par `font-variant-numeric`.
// Recette C6 (5/12/2026) : fichiers convertis en woff2 et réduits aux caractères latins et français, toutes fonctions typographiques
// gardées (tnum compris) : environ 40 Ko transférés par graisse en ttf, 22 Ko en woff2. Pas de préchargement : le navigateur ne les télécharge
// que pour les pages dont le CSS s'en sert (connexion, inscription, consoles ; pas la fiche ni l'accueil). Lettre absente du sous-ensemble (ŋ) : police de secours.
const dmSans = localFont({
  src: [
    { path: "./fonts/dm-sans-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/dm-sans-600.woff2", weight: "600", style: "normal" },
    { path: "./fonts/dm-sans-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-dm-sans",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: { default: "Speedfood", template: "%s · Speedfood" },
  description: PROMESSE_PAR_DEFAUT.partage,
  icons: { apple: "/icons/apple-touch-icon.png" },
};

// Sans ceci, les navigateurs mobiles utilisent un viewport de mise en page ~980px
// par défaut et affichent le site dézoomé plutôt qu'à sa taille réelle (bug repéré
// en testant le bloc 6 sur mobile, mais qui touchait déjà toutes les pages).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#b82a20",
};

/**
 * Balise `<style>` des jetons de design (palier 4). Vient APRÈS les feuilles compilées, donc une
 * variable redefine ici l'emporte sur `globals.css` — c'est ce qui rend l'override possible.
 *
 * `dangerouslySetInnerHTML` est délibéré, et borné : la chaîne vient de `cssDepuisJetons`, qui
 * n'émet rien contenant `;`, `{`, `}`, `<` ou `>`, et n'émet qu'une règle `:root`. La CSP du site
 * autorise les styles en ligne (`style-src 'self' 'unsafe-inline'`). Aucune valeur fournie par un
 * éditeur ne peut en sortir, parce que `validerValeurJeton` refuse `url()` et que les longueurs
 * sont contrôlées. Si cette confiance devenait un jour un problème, la bascule est ici, et nulle
 * part ailleurs.
 */
function StyleJetons({ css }: { css: string }) {
  return <style id="jetons-design" dangerouslySetInnerHTML={{ __html: css }} />;
}

/**
 * Asynchrone à cause des jetons de design (palier 4) : une seule lecture par requête, partagée
 * par toutes les pages. `lireJetons` échoue en silence vers les valeurs de `globals.css`, donc
 * une base lente ou absente ne fait jamais échouer le rendu — elle ne fait que retarder l'arrivée
 * des jetons personnalisés, le site restant intégralement lisible.
 */
export default async function RootLayout({ children }: { children: ReactNode }) {
  const css = await cssJetonsSite();
  const commandeOuverte = await commandeEnLigneOuverte();
  return (
    <html lang="fr" className={`${dmSans.variable} ${bricolage.variable} ${unbounded.variable} ${figtree.variable}`} suppressHydrationWarning>
      <head>
        {/* Thème gardé sur l'appareil, appliqué avant le premier rendu : aucun éclair de thème, aucun remontage. Un changement de l'appareil pendant la visite est suivi sur toutes les pages (SF-DM-010). */}
        <script dangerouslySetInnerHTML={{ __html: "var q=window.matchMedia('(prefers-color-scheme: dark)'),p=function(){try{var m=localStorage.getItem('speedfood-theme');if(['clair','sombre','systeme','personnalise'].indexOf(m)<0)m='systeme';var a=localStorage.getItem('speedfood-theme-accent')||'';if(['','brique','ocean','foret','prune'].indexOf(a)<0)a='';var s=q.matches;document.documentElement.dataset.theme=(m==='sombre'||(m==='systeme'&&s))?'sombre':'clair';if(m==='personnalise'&&a)document.documentElement.dataset.accent=a;}catch(e){}};p();try{q.addEventListener('change',p)}catch(e){}" }} />
      </head>
      <body>
        <StyleJetons css={css} />
        {/* Confirmation et notifications communes : consoles ET site public (panier, suivi), un seul fournisseur. */}
        <FournisseurCommande ouverte={commandeOuverte}><ConsoleProviders>{children}</ConsoleProviders></FournisseurCommande>
        <FichiersAnimes />
        <EnregistrementServiceWorker />
      </body>
    </html>
  );
}
