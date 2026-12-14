import { commandeEnLigneOuverte } from "@/lib/commande/ouverture-serveur";
import { cache } from "react";
import { creerClientPublic } from "@/lib/db/public";
import { texteBandeauDemonstration } from "@/lib/demonstration/affichage";

/** Comptes publics (la RLS ne montre que les restaurants publiés et non suspendus). Deux comptages sans lignes, une fois par requête. */
const lireTexte = cache(async (): Promise<string | null> => {
  try {
    const base = creerClientPublic();
    const [publies, demonstrations] = await Promise.all([
      base.from("restaurants").select("id", { count: "exact", head: true }),
      base.from("restaurants").select("id", { count: "exact", head: true }).eq("donnees_demo", true),
    ]);
    if (publies.error || demonstrations.error) return null;
    return texteBandeauDemonstration(publies.count ?? 0, demonstrations.count ?? 0, await commandeEnLigneOuverte());
  } catch {
    return null;
  }
});

/** Annonce en haut de chaque écran client tant que des fiches de démonstration sont publiées ; disparaît d'elle-même ensuite. */
export async function BandeauDemonstration() {
  const texte = await lireTexte();
  return texte ? <p className="sf-demo-bandeau" role="note">{texte}</p> : null;
}
