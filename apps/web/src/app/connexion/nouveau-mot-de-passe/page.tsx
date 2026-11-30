import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { FormulaireNouveauMotDePasse } from "./FormulaireNouveauMotDePasse";
import { Card } from "@/components/ui";
import { PageCompte } from "@/components/PageCompte";
import { creerClientServeur } from "@/lib/db/server";
import { NOM_COOKIE_RECUPERATION, adresseMasquee, recuperationAutorisee } from "@/lib/auth/marque-recuperation";
import type { Metadata } from "next";

/** Atteinte uniquement après un lien de l'e-mail RÉUSSI, et pour le compte de ce lien ; sinon retour à la demande (incident du 30/11/2026). */
export const metadata: Metadata = { title: "Nouveau mot de passe" };

export default async function NouveauMotDePassePage() {
  const supabase = await creerClientServeur();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const marque = (await cookies()).get(NOM_COOKIE_RECUPERATION)?.value;
  if (!user || !recuperationAutorisee(marque, user.id)) {
    redirect("/connexion/oubli?lien=invalide");
  }

  return (
    <PageCompte
      titre="Nouveau mot de passe"
      sousTitre="Choisissez un mot de passe que vous n'utilisez nulle part ailleurs."
    >
      <Card>
        <p className="u-mb-s4">
          Compte concerné : <strong>{adresseMasquee(user.email)}</strong>
        </p>
        <FormulaireNouveauMotDePasse />
      </Card>
    </PageCompte>
  );
}
