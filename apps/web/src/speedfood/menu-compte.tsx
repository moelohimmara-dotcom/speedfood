"use client";
import { useCommandeOuverte } from "@/components/commande/ouverture";

import Link from "next/link";
import { usePathname } from "next/navigation";
import User from "lucide-react/icons/user";
import Receipt from "lucide-react/icons/receipt";
import CalendarDays from "lucide-react/icons/calendar-days";
import Heart from "lucide-react/icons/heart";
import MapPin from "lucide-react/icons/map-pin";
import Star from "lucide-react/icons/star";
import SlidersHorizontal from "lucide-react/icons/sliders-horizontal";
import ShieldCheck from "lucide-react/icons/shield-check";

const ENTREES = [
  { href: "/compte", libelle: "Mon compte", Icone: User, exact: true },
  { href: "/compte/commandes", libelle: "Commandes", Icone: Receipt },
  { href: "/compte/reservations", libelle: "Réservations", Icone: CalendarDays },
  { href: "/compte/favoris", libelle: "Favoris", Icone: Heart },
  { href: "/compte/adresses", libelle: "Adresses", Icone: MapPin },
  { href: "/compte/avis", libelle: "Avis", Icone: Star },
  { href: "/compte/preferences", libelle: "Préférences", Icone: SlidersHorizontal },
  { href: "/compte/securite", libelle: "Sécurité", Icone: ShieldCheck },
];

/** Menu de l'espace « Mon compte » : colonne à gauche sur ordinateur (masquée sur téléphone, où le lien « Mon compte » de chaque page reste). */
export function MenuCompte() {
  const chemin = usePathname();
  const commandeOuverte = useCommandeOuverte();
  return (
    <nav className="sf-compte__menu" aria-label="Mon compte">
      {ENTREES.map((e) => (!commandeOuverte && e.href === "/compte/commandes" ? { ...e, libelle: "Anciennes commandes" } : e)).map(({ href, libelle, Icone, exact }) => {
        const actif = exact ? chemin === href : chemin === href || chemin.startsWith(href + "/");
        return (
          <Link key={href} href={href} prefetch={false} aria-current={actif ? "page" : undefined}>
            <Icone size={20} strokeWidth={2} aria-hidden="true" />{libelle}
          </Link>
        );
      })}
    </nav>
  );
}
