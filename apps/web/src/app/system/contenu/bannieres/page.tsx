import Link from "next/link";
import { exigerPermissionPage } from "@/lib/system-admin/contexte";
import { sousSectionsAccessibles } from "@/lib/system-admin/permissions";
import { listerBannieres } from "@/lib/system-admin/contenus";
import { exigerPalier } from "@/lib/system-admin/paliers-serveur";
import { MINIMUMS_STUDIO, explicationPalier } from "@/lib/system-admin/paliers";
import { Card } from "@/components/ui";
import { PageHeader, Panneau } from "@/components/admin/blocs";
import { SousNav } from "../../SousNav";
import { FormulaireNouvelleBanniere } from "./FormulaireNouvelleBanniere";
import { BanniereItem } from "./BanniereItem";

export const metadata = { title: "Bannières (administration)" };

interface Recherche {
  statut?: string;
}

/**
 * Ajustement léger post-tableau de bord : le filtre `statut` permet aux
 * compteurs du centre de commandement (`/system/contenu/bannieres?statut=…`)
 * d'ouvrir directement la liste correspondante. Le reste de l'écran (bloc 8c)
 * est inchangé.
 */
export default async function BannieresSystemePage({
  searchParams,
}: {
  searchParams: Promise<Recherche>;
}) {
  const contexte = await exigerPermissionPage("contenu.editer");
  // Palier sur les bannières : il adapte seulement l'interface ; chaque action revérifie côté serveur.
  const { palier } = await exigerPalier("contenu:bannieres", MINIMUMS_STUDIO.lire, { contexte });
  const limitePublication = palier >= MINIMUMS_STUDIO.publier ? undefined : explicationPalier(palier, MINIMUMS_STUDIO.publier);
  const { statut: statutBrut } = await searchParams;
  const statut = statutBrut === "publie" || statutBrut === "brouillon" ? statutBrut : "tous";
  const bannieres = (await listerBannieres()).filter((b) => statut === "tous" || b.statut === statut);

  return (
    <div>
      <PageHeader groupe="Contenu" titre="Bannières" description="Bannières diffusées sur les écrans publics." />
      <SousNav entrees={sousSectionsAccessibles("Contenu", contexte.role)} />

      <div className="ad-filtres u-mb-s4" role="group" aria-label="Filtrer par statut">
        {(["tous", "publie", "brouillon"] as const).map((valeur) => (
          <Link
            key={valeur}
            href={
              valeur === "tous"
                ? "/system/contenu/bannieres"
                : `/system/contenu/bannieres?statut=${valeur}`
            }
            className={`chip ${statut === valeur ? "actif" : ""}`}
          >
            {valeur === "tous" ? "Toutes" : valeur === "publie" ? "Publiées" : "Brouillons"}
          </Link>
        ))}
      </div>

      <div className="u-mb-s5">
        <Panneau titre="Nouvelle bannière">
          {palier >= MINIMUMS_STUDIO.brouillon ? (
            <FormulaireNouvelleBanniere />
          ) : (
            <p className="ad-palier-note">{explicationPalier(palier, MINIMUMS_STUDIO.brouillon)}</p>
          )}
        </Panneau>
      </div>

      {bannieres.length === 0 ? (
        <Card>
          <p className="u-m-0-c-secondaire">Aucune bannière pour l&apos;instant.</p>
        </Card>
      ) : (
        <div className="u-d-flex-fdir-column-g-8px">
          {bannieres.map((b) => (
            <BanniereItem key={b.id} banniere={b} indisponible={limitePublication} />
          ))}
        </div>
      )}
    </div>
  );
}
