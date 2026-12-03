import type { CSSProperties, ReactNode } from "react";
import { contraste, themes } from "@speedfood/shared/takeit/design";
import {
  Alerte, Badge, BarreBas, Bouton, Case, CarteAnnonce, CarteArticle, CarteChargement, CarteEtablissement, CartePrestation,
  Champ, EtatVide, Liste, Logo, Onglets, Prix, Puce, Recherche,
} from "@/takeit/composants";
import {
  BarreOutils, CarteChiffre, EntetePage, EnvoiPhoto, Pagination, SectionFormulaire, Selecteur, Statut, Tableau, Toast, type TypeStatut,
} from "@/takeit/console";
import { CadreConsole } from "@/takeit/console-client";
import { BasculeTheme } from "./BasculeTheme";
import { DemoDialogue } from "./DemoDialogue";

// Vitrine du design système Take It (lot 2) : chaque composant dans ses états, en clair et en sombre. Exemples fictifs.
export const metadata = { title: "Design système" };

const paires = [
  ["Page", "page"], ["Surface", "surface"], ["Action", "action"], ["Action douce", "actionDouce"],
  ["Mise en avant (or)", "miseEnAvant"], ["Flamme (grands textes)", "flamme"], ["Succès, contacter", "succes"],
  ["Danger", "danger"], ["Désactivé", "desactive"],
] as const;

function Bloc({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section style={{ display: "grid", gap: 16 }}>
      <h2 className="ti-t2">{titre}</h2>
      {children}
    </section>
  );
}
const grille = (min: number) => ({ display: "grid", gap: 12, gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${min}px), 1fr))` });
const ligne = { display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" } as const;

type Demande = { id: string; nom: string; categorie: string; quartier: string; deposee: string; pieces: number; statut: TypeStatut };
const demandes: Demande[] = [
  { id: "1", nom: "Pharmacie de l’Avenue", categorie: "Pharmacie", quartier: "Ratoma", deposee: "02/12", pieces: 4, statut: "attente" },
  { id: "2", nom: "Quincaillerie du Marché", categorie: "Maison et travaux", quartier: "Madina", deposee: "01/12", pieces: 3, statut: "verifie" },
  { id: "3", nom: "Agence Kipé Immo", categorie: "Immobilier", quartier: "Kipé", deposee: "30/11", pieces: 1, statut: "refuse" },
  { id: "4", nom: "Boutique Mode Fatou", categorie: "Mode", quartier: "Dixinn", deposee: "29/11", pieces: 2, statut: "signale" },
];
const liensEquipe = [
  { libelle: "Tableau de bord", icone: "accueil", href: "#bord" },
  { libelle: "Vérification", icone: "verifie", href: "#verification", actif: true, compteur: 12 },
  { libelle: "Modération", icone: "alerte", href: "#moderation", compteur: 3 },
  { libelle: "Litiges", icone: "bouclier", href: "#litiges" },
  { libelle: "Catalogue et rayons", icone: "categories", href: "#catalogue" },
  { libelle: "Ouverture des zones", icone: "position", href: "#zones" },
  { libelle: "Paramètres", icone: "engrenage", href: "#parametres" },
] as const;

export default function VitrineDesign() {
  return (
    <>
      <header className="ti-entete">
        <div className="ti-entete__ligne">
          <Logo />
          <Recherche />
          <div className="ti-entete__actions"><BasculeTheme /></div>
        </div>
      </header>

      <main style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 16px 64px", display: "grid", gap: 48 }}>
        <div style={{ display: "grid", gap: 8 }}>
          <p className="ti-surtitre">Lot 2 · page interne</p>
          <h1 className="ti-affiche">Design système Take It</h1>
          <p className="ti-corps ti-doux" style={{ maxWidth: "60ch" }}>
            Jetons et composants partagés par le site et l’application. Palette Deep Flame, Unbounded pour les titres, Figtree pour le texte.
          </p>
        </div>

        <Bloc titre="Couleurs par paires">
          <div style={grille(220)}>
            {paires.map(([libelle, cle]) => (
              <div key={cle} className="ti-carte">
                {(["clair", "sombre"] as const).map((n) => {
                  const p = themes[n][cle];
                  return (
                    <div key={n} style={{ background: p.fond, color: p.texte, padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                      <span style={{ fontWeight: 700 }}>{libelle}</span>
                      <span className="ti-petit" style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{n} {contraste(p.fond, p.texte).toFixed(1)}:1</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </Bloc>

        <Bloc titre="Typographie">
          <div className="ti-carte" style={{ padding: 24, gap: 12 }}>
            <p className="ti-affiche">Tout ce qui se vend</p>
            <p className="ti-t1">Quincaillerie du Marché</p>
            <p className="ti-t2">Articles près de chez vous</p>
            <p className="ti-t3">Disponible chez 4 commerces</p>
            <p className="ti-corps">Vérifié par une visite le 28/11. Répond en moyenne en 15 minutes.</p>
            <p className="ti-petit ti-doux">Madina, Matam · 1,2 km</p>
            <p className="ti-legende ti-doux">Publiée il y a 2 jours · expire dans 28 jours</p>
            <p className="ti-t2"><Prix montant={1410000} /></p>
          </div>
        </Bloc>

        <Bloc titre="Boutons">
          <div style={ligne}>
            <Bouton>Commander</Bouton>
            <Bouton variante="contacter" icone="message">Contacter</Bouton>
            <Bouton variante="secondaire">Voir les variantes</Bouton>
            <Bouton variante="contour">Comparer</Bouton>
            <Bouton variante="discret">Plus tard</Bouton>
            <Bouton variante="danger">Supprimer l’annonce</Bouton>
          </div>
          <div style={ligne}>
            <Bouton enCours>Envoi…</Bouton>
            <Bouton disabled>Indisponible</Bouton>
            <Bouton grand variante="contacter" icone="message">Contacter le commerce</Bouton>
          </div>
        </Bloc>

        <Bloc titre="Champs">
          <div style={grille(280)}>
            <Champ libelle="Nom de la boutique" placeholder="Ex. Quincaillerie du Marché" />
            <Champ libelle="Téléphone" type="tel" inputMode="tel" aide="Les acheteurs vous joignent sur ce numéro." placeholder="6XX XX XX XX" />
            <Champ libelle="Prix" inputMode="numeric" erreur="Le prix doit être un nombre en francs guinéens." defaultValue="25O 000" />
            <Champ libelle="Description" multiligne placeholder="État, dimensions, couleur…" />
          </div>
          <Recherche />
          <div style={ligne}><Case libelle="Ouvert maintenant" defaultChecked /><Case libelle="Commerces vérifiés" /></div>
        </Bloc>

        <Bloc titre="Puces, onglets, badges">
          <div className="ti-puces">
            <Puce actif>Tout</Puce><Puce>Alimentation</Puce><Puce>Pharmacie</Puce><Puce>Maison</Puce><Puce>Téléphones</Puce><Puce>Restauration</Puce>
          </div>
          <Onglets onglets={["Articles", "Commerces", "Annonces", "Services"]} actif="Articles" />
          <div style={ligne}>
            <Badge type="verifie" /><Badge type="ouvert" /><Badge type="ferme" /><Badge type="garde" /><Badge type="protege" />
          </div>
        </Bloc>

        <Bloc titre="Cartes">
          <div style={grille(180)}>
            <CarteArticle nom="Ciment 50 kg, sac" prix={95000} commerce="Quincaillerie du Marché" quartier="Madina" distance="1,2 km" protege />
            <CarteArticle nom="Riz parfumé, sac de 25 kg" prix={310000} commerce="Alimentation de la Corniche" quartier="Kaloum" />
            <CarteEtablissement nom="Pharmacie de l’Avenue" categorie="Pharmacie" quartier="Ratoma" ouvert garde verifie note={{ valeur: 4.6, avis: 38 }} />
            <CarteEtablissement nom="Atelier Couture Fatou" categorie="Mode" quartier="Dixinn" ouvert={false} note={{ valeur: 4.2, avis: 12 }} />
            <CarteChargement />
          </div>
          <div style={grille(320)}>
            <CarteAnnonce titre="Appartement 3 pièces, 2e étage, eau et courant" prix={3500000} quartier="Kipé" publiee="Publiée il y a 2 jours · expire dans 28 jours" />
            <CartePrestation metier="Électricien" nom="Mamadou, installations et dépannage" zone="Ratoma, Dixinn" tarif="150 000 GNF" verifie note={{ valeur: 4.8, avis: 21 }} />
          </div>
        </Bloc>

        <Bloc titre="Liste">
          <Liste lignes={[
            { libelle: "Ma boutique", detail: "Vérifiée le 28/11", icone: "verifie", href: "#" },
            { libelle: "Messages", detail: "3 non lus", icone: "message", href: "#" },
            { libelle: "Mon compte", icone: "compte", href: "#" },
          ]} />
        </Bloc>

        <Bloc titre="Alertes">
          <div style={{ display: "grid", gap: 12 }}>
            <Alerte titre="Paiement protégé">L’argent est gardé jusqu’à ce que vous confirmiez la remise.</Alerte>
            <Alerte type="succes" titre="Message envoyé">Le commerce répond en moyenne en 15 minutes.</Alerte>
            <Alerte type="attention" titre="Annonce bientôt expirée">Elle sera retirée dans 2 jours si vous ne la renouvelez pas.</Alerte>
            <Alerte type="danger" titre="Envoi impossible">Vérifiez votre connexion puis réessayez.</Alerte>
          </div>
        </Bloc>

        <Bloc titre="État vide">
          <div className="ti-carte">
            <EtatVide titre="Aucun résultat pour « clim split »" texte="Essayez un mot plus court ou élargissez la zone." action={<Bouton variante="secondaire">Élargir à toute la Guinée</Bouton>} />
          </div>
        </Bloc>

        <Bloc titre="Barre du bas (application)">
          <div className="ti-carte" style={{ maxWidth: 420 }}><BarreBas actif="accueil" /></div>
        </Bloc>
        <Bloc titre="Console : cadre, en-tête, chiffres, tableau">
          <p className="ti-petit ti-doux">Le même cadre sert l’espace vendeur, la console équipe et l’espace livreur. Sous 900 px, le menu se replie ; sous 720 px, le tableau passe en cartes.</p>
          <div style={{ border: "1px solid var(--ti-bordure)", borderRadius: 20, overflow: "hidden", "--ti-console-min": "0" } as CSSProperties}>
            <CadreConsole espace="Console équipe" liens={[...liensEquipe]}>
              <EntetePage titre="Vérification" description="12 établissements attendent une décision."
                ariane={[{ libelle: "Console équipe", href: "#bord" }, { libelle: "Établissements", href: "#etablissements" }]}
                actions={<><Bouton variante="contour" compact>Exporter</Bouton><Bouton compact icone="verifie">Vérifier la sélection</Bouton></>} />
              <div className="ti-chiffres">
                <CarteChiffre libelle="En attente" valeur="12" evolution={-8} />
                <CarteChiffre libelle="Vérifiés ce mois" valeur="148" evolution={12} />
                <CarteChiffre libelle="Litiges ouverts" valeur="5" evolution={25} favorable={false} />
                <CarteChiffre libelle="Délai moyen" valeur="1,4 j" />
              </div>
              <BarreOutils>
                <Recherche libelle="Rechercher un établissement" indication="Nom, quartier, téléphone…" />
                <Selecteur libelle="Statut" libelleMasque options={["Tous les statuts", "En attente", "Vérifié", "Refusé", "Signalé"]} />
                <Selecteur libelle="Catégorie" libelleMasque options={["Toutes les catégories", "Pharmacie", "Immobilier", "Mode"]} />
              </BarreOutils>
              <Tableau legende="Demandes de vérification" selection lignes={demandes}
                colonnes={[
                  { titre: "Établissement", rendu: (d) => d.nom },
                  { titre: "Catégorie", rendu: (d) => d.categorie },
                  { titre: "Déposée le", rendu: (d) => d.deposee, nombre: true },
                  { titre: "Pièces", rendu: (d) => d.pieces, nombre: true },
                  { titre: "Statut", rendu: (d) => <Statut type={d.statut} /> },
                ]}
                actions={() => <Bouton variante="secondaire" compact>Examiner</Bouton>} />
              <Pagination page={2} total={12} lien={(n) => `#page-${n}`} />
            </CadreConsole>
          </div>
        </Bloc>

        <Bloc titre="Statuts de traitement">
          <div style={ligne}>{(["attente", "verifie", "refuse", "signale", "suspendu"] as const).map((s) => <Statut key={s} type={s} />)}</div>
        </Bloc>

        <Bloc titre="Formulaire long en sections">
          <form className="ti-carte" style={{ padding: 24 }}>
            <div className="ti-formulaire">
              <SectionFormulaire titre="L’article" description="Ce que l’acheteur voit en premier dans les résultats.">
                <Champ libelle="Nom de l’article" placeholder="Ex. Ciment 50 kg, sac" />
                <Selecteur libelle="Famille" options={["Choisir une famille", "Ciment et liants", "Fers à béton", "Tôles"]} aide="Elle détermine les caractéristiques à remplir." />
                <div className="ti-champs-ligne">
                  <Champ libelle="Prix (GNF)" inputMode="numeric" placeholder="95 000" />
                  <Champ libelle="Disponible à partir du" type="date" />
                </div>
              </SectionFormulaire>
              <SectionFormulaire titre="Photos" description="Une photo nette sur fond clair suffit. La première sert de vignette.">
                <EnvoiPhoto libelle="Photos de l’article" photos={["/takeit/take-it-icone.svg"]} />
              </SectionFormulaire>
              <SectionFormulaire titre="Publication">
                <Case libelle="Proposer le paiement protégé" />
                <div style={ligne}><Bouton>Publier l’article</Bouton><Bouton variante="discret">Enregistrer le brouillon</Bouton></div>
              </SectionFormulaire>
            </div>
          </form>
        </Bloc>

        <Bloc titre="Confirmation et message bref">
          <DemoDialogue />
          <div style={{ display: "grid", gap: 12 }}>
            <Toast>Article publié.</Toast>
            <Toast type="danger" action={<Bouton variante="discret" compact>Réessayer</Bouton>}>Envoi impossible, vérifiez votre connexion.</Toast>
          </div>
        </Bloc>
      </main>
    </>
  );
}
