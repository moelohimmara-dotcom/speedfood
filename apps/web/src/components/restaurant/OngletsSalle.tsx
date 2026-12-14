"use client";
import { useCommandeOuverte } from "@/components/commande/ouverture";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ONGLETS = [
  { href: "/restaurant/salle", libelle: "Salle", exact: true },
  { href: "/restaurant/salle/saisie", libelle: "Prendre une commande", exact: true },
  { href: "/restaurant/tables", libelle: "Service et QR", exact: false },
  { href: "/restaurant/reservations", libelle: "Réservations", exact: false },
] as const;

/** Onglets du service sur place : la salle, la prise de commande par le serveur, puis le réglage du service et les QR à imprimer, et les réservations de table. */
export function OngletsSalle() {
  const commandeOuverte = useCommandeOuverte();
  const chemin = usePathname() ?? "";
  if (!commandeOuverte) return null;
  return (
    <nav className="ssp-onglets" aria-label="Service sur place">
      {ONGLETS.map((o) => {
        const actif = o.exact ? chemin === o.href : chemin === o.href || chemin.startsWith(`${o.href}/`);
        return (
          <Link key={o.href} href={o.href} aria-current={actif ? "page" : undefined} className={`ssp-onglet${actif ? " actif" : ""}`}>
            {o.libelle}
          </Link>
        );
      })}
    </nav>
  );
}
