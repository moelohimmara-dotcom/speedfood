"use client";
import { useCommandeOuverte } from "@/components/commande/ouverture";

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
function rubriqueDe(chemin: string): Rubrique | undefined {
  let trouvee: (typeof RUBRIQUES)[number] | undefined;
  for (const r of RUBRIQUES) {
    const correspond = r.href === "/" ? chemin === "/" : chemin === r.href || chemin.startsWith(r.href + "/");
    if (correspond && (!trouvee || r.href.length > trouvee.href.length)) trouvee = r;
  }
  return trouvee?.cle;
}

export function LiensRubriques({ actif, barreBas }: { actif?: Rubrique; barreBas?: boolean }) {
  const chemin = usePathname();
  const commandeOuverte = useCommandeOuverte();
  const cleActive = actif ?? rubriqueDe(chemin);
  const courant = (cle: Rubrique) => (cle === cleActive ? ("page" as const) : undefined);
  if (!barreBas) return <>{RUBRIQUES.map((r) => (!commandeOuverte && r.cle === "commandes" ? { ...r, libelle: "Réservations", href: "/compte/reservations" } : r)).map((r) => <Link key={r.cle} href={r.href} prefetch={false} aria-current={courant(r.cle)}>{r.libelle}</Link>)}</>;
  return (
    <>
      {RUBRIQUES.map((r) => (!commandeOuverte && r.cle === "commandes" ? { ...r, libelle: "Réservations", href: "/compte/reservations" } : r)).map(({ cle, libelle, href, Icone }) => (
        <Link key={cle} href={href} prefetch={false} aria-current={courant(cle)}>
          <span><Icone size={24} strokeWidth={2} aria-hidden="true" /></span>
          {libelle}
        </Link>
      ))}
    </>
  );
}
