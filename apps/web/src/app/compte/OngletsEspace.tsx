import Link from "next/link";

/** Onglets de l'espace (Commandes, Réservations) : de vrais liens entre deux pages, l'onglet courant annoncé par aria-current. */
export function OngletsEspace({ actif, nbReservations }: { actif: "commandes" | "reservations"; nbReservations: number }) {
  return (
    <nav className="ti-onglets sf-onglets" aria-label="Mon espace">
      <Link href="/compte/commandes" className="ti-onglet" aria-current={actif === "commandes" ? "page" : undefined}>Commandes</Link>
      <Link href="/compte/reservations" className="ti-onglet" aria-current={actif === "reservations" ? "page" : undefined}>
        Réservations{nbReservations > 0 ? <>, {nbReservations}<span className="ti-masque"> à venir</span></> : null}
      </Link>
    </nav>
  );
}
