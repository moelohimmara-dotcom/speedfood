import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { themes } from "@speedfood/shared/takeit/design";
import { nouveauDesignActif } from "@/lib/fonctionnalites/design";
import { CadreDesign } from "@/takeit/cadre";
import { LogoSpeedfood } from "@/takeit/logo-speedfood";
import { Alerte, Badge, Bouton, EtatVide, Icone, Prix, Puce, Recherche } from "@/takeit/composants";
import { ChargementSpeedfood } from "@/speedfood/etats";
import "@/speedfood/speedfood.css";
import { BasculeTheme } from "../takeit/design/BasculeTheme";

// Démonstration des fondations du nouveau design Speedfood (lot L0) : logo, couleurs de la variante D, typographie. Visible seulement avec le
// nouveau design (interrupteur allumé, ou aperçu d'un super administrateur).
export const metadata = { title: "Nouveau design Speedfood", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const nouvelles = [
  ["Texte vert « ouvert »", "succesTexte", "--ti-succes-texte"],
  ["Action en texte seul", "actionTexte", "--ti-action-texte"],
  ["Fond en creux", "creux", "--ti-creux"],
] as const;

function Bloc({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section style={{ display: "grid", gap: 12 }}>
      <h2 className="ti-t2">{titre}</h2>
      {children}
    </section>
  );
}

export default async function PageDesignSpeedfood() {
  if (!(await nouveauDesignActif())) notFound();
  return (
    <CadreDesign>
      <main style={{ maxWidth: 720, margin: "0 auto", padding: 24, display: "grid", gap: 32 }}>
        <header style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <LogoSpeedfood hauteur={32} />
          <span style={{ marginLeft: "auto" }}><BasculeTheme /></span>
        </header>

        <Bloc titre="Couleurs ajoutées par la variante D">
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
            {nouvelles.map(([libelle, cle, variable]) => (
              <li key={cle} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span aria-hidden style={{ width: 40, height: 40, borderRadius: 8, background: `var(${variable})`, border: "1px solid var(--ti-bordure)" }} />
                <span className="ti-petit">{libelle} · clair {themes.clair[cle]} · sombre {themes.sombre[cle]}</span>
              </li>
            ))}
          </ul>
        </Bloc>

        <Bloc titre="Typographie">
          <p className="ti-affiche">Riz sauce arachide</p>
          <p className="ti-t1">Titres en Unbounded</p>
          <p className="ti-corps">Texte courant en Figtree. Chiffres, heures, statuts et prix aussi, à chiffres de largeur fixe.</p>
          <p className="ti-corps">
            <Prix montant={35000} /> · n° 37 · 12:45 · <span style={{ color: "var(--ti-succes-texte)", fontWeight: 600 }}>Ouvert</span>
          </p>
          <p className="ti-corps" style={{ fontWeight: 700 }}>5 000 GNF de moins</p>
        </Bloc>

        <Bloc titre="Composants">
          <div style={{ background: "var(--ti-creux)", borderRadius: 12, padding: 12 }}>
            <Recherche libelle="Rechercher un plat ou un établissement" indication="Plat, établissement…" />
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Bouton>Commander</Bouton>
            <Bouton variante="secondaire">Voir le menu</Bouton>
            <Bouton variante="contour">Plus tard</Bouton>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Puce actif>Cuisine guinéenne</Puce>
            <Puce>Grillades et braisés</Puce>
            <Badge type="ouvert" />
            <Badge type="ferme" />
          </div>
          <a href="#" className="ti-corps" style={{ color: "var(--ti-action-texte)", fontWeight: 600 }}>Lien d&apos;action</a>
          <Alerte type="info" titre="Aperçu">Fondations du nouveau design. Les écrans arrivent aux lots suivants.</Alerte>
        </Bloc>
        <Bloc titre="États (lot L7)">
          <h3 className="ti-t3">Chargement</h3>
          <ChargementSpeedfood texte="Exemple de chargement" />
          <h3 className="ti-t3">Vide</h3>
          <EtatVide titre="Rien d&apos;ouvert pour l&apos;instant" texte="Retirez le filtre pour voir toutes les adresses." />
          <h3 className="ti-t3">Erreur</h3>
          <EtatVide icone="alerte" titre="Le service ne répond pas" texte="La page n&apos;a pas pu s&apos;afficher. Vérifiez votre connexion puis réessayez." action={<a href="/design-speedfood" className="ti-btn ti-btn--principal">Réessayer</a>} />
          <h3 className="ti-t3">Établissement fermé</h3>
          <Alerte type="info" titre="Cet établissement est fermé.">Vous pouvez consulter le menu ou choisir une adresse ouverte.</Alerte>
          <p className="ti-petit ti-doux">Sur la fiche, la liste « Ouvert maintenant » suit : trois adresses ouvertes de la même catégorie de plats.</p>
          <h3 className="ti-t3">Hors ligne</h3>
          <a href="/hors-ligne" className="sf-lien">Ouvrir la page hors ligne</a>
          <h3 className="ti-t3">Message court</h3>
          <div className="ti-toast"><Icone nom="ok" /><span className="ti-toast__texte">Mafé poulet ajouté au panier.</span><button type="button" className="ti-btn ti-btn--discret">Annuler</button></div>
        </Bloc>
      </main>
    </CadreDesign>
  );
}
