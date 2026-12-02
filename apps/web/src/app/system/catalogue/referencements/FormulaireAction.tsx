"use client";

import { useActionState, type ReactNode } from "react";
import { Alert } from "@/components/ui";
import type { EtatActionReferencement } from "@/lib/system-admin/referencements";

const etatInitial: EtatActionReferencement = {};

/**
 * Formulaire d'une action de la page des demandes de référencement : le résultat est toujours dit (erreur en rouge, confirmation sinon),
 * au lieu d'un « Enregistrer » sans effet visible quand le serveur échoue.
 */
export function FormulaireAction({
  action,
  className,
  children,
}: {
  action: (etat: EtatActionReferencement, formData: FormData) => Promise<EtatActionReferencement>;
  className?: string;
  children: ReactNode;
}) {
  const [etat, soumettre, enCours] = useActionState(action, etatInitial);
  return (
    <form action={soumettre} className={className} aria-busy={enCours}>
      {children}
      {etat.erreur ? (
        <Alert ton="danger" role="alert">
          {etat.erreur}
        </Alert>
      ) : etat.message ? (
        <p className="ad-aide-champ" role="status">
          {etat.message}
        </p>
      ) : null}
    </form>
  );
}
