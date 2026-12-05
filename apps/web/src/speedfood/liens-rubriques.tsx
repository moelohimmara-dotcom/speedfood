"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import House from "lucide-react/icons/house";
import Search from "lucide-react/icons/search";
import Receipt from "lucide-react/icons/receipt";
import Heart from "lucide-react/icons/heart";
import User from "lucide-react/icons/user";

export type Rubrique = "accueil" | "recherche" | "commandes" | "favoris" | "compte";

const RUBRIQUES: { cle: Rubrique; libelle: string; href: string; Icone: typeof House }[] = [
  { cle: "accueil", libelle: "Accueil", href: "/", Icone: House },
  { cle: "recherche", libelle: "Rechercher", href: "/recherche", Icone: Search },
  { cle: "commandes", libelle: "Commandes", href: "/compte/commandes", Icone: Receipt },
  { cle: "favoris", libelle: "Favoris", href: "/compte/favoris", Icone: Heart },
  { cle: "compte", libelle: "Compte", href: "/compte", Icone: User },
];

// Sans rubrique donnée par la page, la rubrique active est celle dont l'adresse est le plus long début de l'adresse courante.
// Les réservations vivent dans l'onglet « Réservations » de Mes commandes : elles allument « Commandes » (recette C6).
function rubriqueDe(chemin: string): Rubrique | undefined {
  if (chemin === "/compte/reservations" || chemin.startsWith("/compte/reservations/")) return "commandes";
  let trouvee: (typeof RUBRIQUES)[number] | undefined;
  for (const r of RUBRIQUES) {
    const correspond = r.href === "/" ? chemin === "/" : chemin === r.href || chemin.startsWith(r.href + "/");
    if (correspond && (!trouvee || r.href.length > trouvee.href.length)) trouvee = r;
  }
  return trouvee?.cle;
}

export function LiensRubriques({ actif, barreBas }: { actif?: Rubrique; barreBas?: boolean }) {
  const chemin = usePathname();
  const cleActive = actif ?? rubriqueDe(chemin);
  const courant = (cle: Rubrique) => (cle === cleActive ? ("page" as const) : undefined);
  if (!barreBas) return <>{RUBRIQUES.map((r) => <Link key={r.cle} href={r.href} aria-current={courant(r.cle)}>{r.libelle}</Link>)}</>;
  return (
    <>
      {RUBRIQUES.map(({ cle, libelle, href, Icone }) => (
        <Link key={cle} href={href} aria-current={courant(cle)}>
          <span><Icone size={24} strokeWidth={2} aria-hidden="true" /></span>
          {libelle}
        </Link>
      ))}
    </>
  );
}
