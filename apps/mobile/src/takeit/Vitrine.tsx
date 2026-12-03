import { useState, type ReactNode } from 'react';
import { Platform, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useFonts } from 'expo-font';
import { contraste, themes, type NomTheme } from '../../../../packages/shared/src/takeit/design.ts';
import {
  Alerte, Badge, BarreBas, Bouton, Case, CarteAnnonce, CarteArticle, CarteChargement, CarteEtablissement, CartePrestation,
  Champ, EtatVide, Liste, Logo, Onglets, Prix, Puce, Recherche, type Onglet,
} from './Composants';
import {
  BarreConsole, CarteChiffre, ChampDate, ChargerPlus, Dialogue, EntetePage, EnvoiPhoto, Filtres, ListeDonnees, MenuConsole, SectionFormulaire, Selecteur, Statut, Toast,
  type LigneDonnees,
} from './Console';
import { POLICES_TAKEIT, ThemeTakeItForce, police, textes, useTakeIt } from './theme';

/**
 * Vitrine du design système Take It dans l'application (lot 2). Montée par _layout seulement en développement (__DEV__) à l'adresse
 * /takeit-design : aucune version publiée n'y donne accès.
 * Mobile d'abord : une colonne, cartes par deux dès 360 px de large. Exemples fictifs.
 */
export function VitrineTakeIt() {
  const [polices] = useFonts(Platform.OS === 'android' ? {} : POLICES_TAKEIT);
  const systeme = useTakeIt() === themes.sombre ? 'sombre' : 'clair';
  const [nom, setNom] = useState<NomTheme | null>(null);
  if (!polices) return null;
  return (
    <ThemeTakeItForce.Provider value={themes[nom ?? systeme]}>
      <Contenu theme={nom ?? systeme} changer={setNom} />
    </ThemeTakeItForce.Provider>
  );
}

const demandes: LigneDonnees[] = [
  { id: '1', titre: 'Pharmacie de l’Avenue', statut: 'attente', champs: [['Catégorie', 'Pharmacie'], ['Quartier', 'Ratoma'], ['Déposée le', '02/12']] },
  { id: '2', titre: 'Quincaillerie du Marché', statut: 'verifie', champs: [['Catégorie', 'Maison et travaux'], ['Quartier', 'Madina'], ['Déposée le', '01/12']] },
  { id: '3', titre: 'Agence Kipé Immo', statut: 'refuse', champs: [['Catégorie', 'Immobilier'], ['Quartier', 'Kipé'], ['Déposée le', '30/11']] },
];

function Bloc({ titre, children }: { titre: string; children: ReactNode }) {
  const t = useTakeIt();
  return <View style={{ gap: 16 }}><Text accessibilityRole="header" style={{ ...textes.titre2, color: t.page.texte }}>{titre}</Text>{children}</View>;
}

function Contenu({ theme, changer }: { theme: NomTheme; changer: (n: NomTheme) => void }) {
  const t = useTakeIt();
  const { width } = useWindowDimensions();
  const colonne = (Math.min(width, 600) - 32 - 12) / 2;
  const [filtre, setFiltre] = useState('Tout');
  const [onglet, setOnglet] = useState('Articles');
  const [ouvert, setOuvert] = useState(true);
  const [verifies, setVerifies] = useState(false);
  const [barre, setBarre] = useState<Onglet>('accueil');
  const [menu, setMenu] = useState(false);
  const [statut, setStatut] = useState('En attente');
  const [choisis, setChoisis] = useState<string[]>([]);
  const [affiches, setAffiches] = useState(3);
  const [famille, setFamille] = useState<string>();
  const [date, setDate] = useState('');
  const [dialogue, setDialogue] = useState(false);
  const [suspendu, setSuspendu] = useState(false);
  const paires = [['Page', 'page'], ['Surface', 'surface'], ['Action', 'action'], ['Action douce', 'actionDouce'], ['Or', 'miseEnAvant'],
    ['Flamme', 'flamme'], ['Succès', 'succes'], ['Danger', 'danger'], ['Désactivé', 'desactive']] as const;

  return (
    <View style={{ flex: 1, backgroundColor: t.page.fond }}>
      <View style={{ backgroundColor: t.surface.fond, borderBottomWidth: 1, borderBottomColor: t.bordure, paddingHorizontal: 16, paddingVertical: 8, gap: 8 }}>
        <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Logo hauteur={28} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Puce actif={theme === 'clair'} onPress={() => changer('clair')}>Clair</Puce>
            <Puce actif={theme === 'sombre'} onPress={() => changer('sombre')}>Sombre</Puce>
          </View>
        </View>
        <Recherche />
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 64, gap: 40, width: '100%', maxWidth: 600, alignSelf: 'center' }}>
        <View style={{ gap: 8 }}>
          <Text style={{ ...textes.legende, ...police('texte', 700), letterSpacing: 1, color: t.texteDoux }}>LOT 2 · ÉCRAN INTERNE</Text>
          <Text accessibilityRole="header" style={{ ...textes.affiche, color: t.page.texte }}>Design système Take It</Text>
          <Text style={{ ...textes.corps, color: t.texteDoux }}>Les mêmes jetons que le site, pensés d’abord pour le téléphone.</Text>
        </View>

        <Bloc titre="Couleurs par paires">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {paires.map(([libelle, cle]) => (
              <View key={cle} style={{ width: colonne, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: t.bordure }}>
                {(['clair', 'sombre'] as const).map((n) => {
                  const p = themes[n][cle];
                  return (
                    <View key={n} style={{ backgroundColor: p.fond, paddingHorizontal: 12, paddingVertical: 8 }}>
                      <Text style={{ ...textes.petit, ...police('texte', 700), color: p.texte }}>{libelle}</Text>
                      <Text style={{ ...textes.legende, color: p.texte }}>{n} {contraste(p.fond, p.texte).toFixed(1)}:1</Text>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        </Bloc>

        <Bloc titre="Typographie">
          <View style={{ backgroundColor: t.surface.fond, borderRadius: 20, borderWidth: 1, borderColor: t.bordure, padding: 16, gap: 8 }}>
            <Text style={{ ...textes.affiche, color: t.surface.texte }}>Tout se vend ici</Text>
            <Text style={{ ...textes.titre1, color: t.surface.texte }}>Quincaillerie</Text>
            <Text style={{ ...textes.titre2, color: t.surface.texte }}>Près de chez vous</Text>
            <Text style={{ ...textes.titre3, color: t.surface.texte }}>Disponible chez 4 commerces</Text>
            <Text style={{ ...textes.corps, color: t.surface.texte }}>Vérifié par une visite le 28/11. Répond en moyenne en 15 minutes.</Text>
            <Text style={{ ...textes.petit, color: t.texteDoux }}>Madina, Matam · 1,2 km</Text>
            <Text style={{ ...textes.legende, color: t.texteDoux }}>Publiée il y a 2 jours · expire dans 28 jours</Text>
            <Prix montant={1410000} grand />
          </View>
        </Bloc>

        <Bloc titre="Boutons">
          <Bouton large grand variante="contacter" icone="message">Contacter le commerce</Bouton>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <Bouton>Commander</Bouton>
            <Bouton variante="secondaire">Variantes</Bouton>
            <Bouton variante="contour">Comparer</Bouton>
            <Bouton variante="discret">Plus tard</Bouton>
            <Bouton variante="danger">Supprimer</Bouton>
            <Bouton enCours>Envoi…</Bouton>
            <Bouton desactive>Indisponible</Bouton>
            <Bouton compact variante="secondaire">Compact</Bouton>
          </View>
        </Bloc>

        <Bloc titre="Champs">
          <Champ libelle="Nom de la boutique" placeholder="Ex. Quincaillerie du Marché" />
          <Champ libelle="Téléphone" keyboardType="phone-pad" aide="Les acheteurs vous joignent sur ce numéro." placeholder="6XX XX XX XX" />
          <Champ libelle="Prix" keyboardType="number-pad" erreur="Le prix doit être un nombre en francs guinéens." defaultValue="25O 000" />
          <Champ libelle="Description" multiligne placeholder="État, dimensions, couleur…" />
          <View><Case libelle="Ouvert maintenant" coche={ouvert} onChange={setOuvert} /><Case libelle="Commerces vérifiés" coche={verifies} onChange={setVerifies} /></View>
        </Bloc>

        <Bloc titre="Puces, onglets, badges">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -16 }}>
            <View style={{ width: 8 }} />
            {['Tout', 'Alimentation', 'Pharmacie', 'Maison', 'Téléphones', 'Restauration'].map((f) => <Puce key={f} actif={f === filtre} onPress={() => setFiltre(f)}>{f}</Puce>)}
            <View style={{ width: 8 }} />
          </ScrollView>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{(['verifie', 'ouvert', 'ferme', 'garde', 'protege'] as const).map((b) => <Badge key={b} type={b} />)}</View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}><Onglets onglets={['Articles', 'Commerces', 'Annonces', 'Services']} actif={onglet} onChange={setOnglet} /></ScrollView>
        </Bloc>

        <Bloc titre="Cartes">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <View style={{ width: colonne }}><CarteArticle nom="Ciment 50 kg, sac" prix={95000} commerce="Quincaillerie du Marché" quartier="Madina" distance="1,2 km" protege onPress={() => undefined} /></View>
            <View style={{ width: colonne }}><CarteArticle nom="Riz parfumé, sac de 25 kg" prix={310000} commerce="Alimentation de la Corniche" quartier="Kaloum" onPress={() => undefined} /></View>
            <View style={{ width: colonne }}><CarteEtablissement nom="Pharmacie de l’Avenue" categorie="Pharmacie" quartier="Ratoma" ouvert garde verifie note={{ valeur: 4.6, avis: 38 }} onPress={() => undefined} /></View>
            <View style={{ width: colonne }}><CarteChargement /></View>
          </View>
          <CarteAnnonce titre="Appartement 3 pièces, 2e étage, eau et courant" prix={3500000} quartier="Kipé" publiee="Publiée il y a 2 jours · expire dans 28 jours" onPress={() => undefined} />
          <CartePrestation metier="Électricien" nom="Mamadou, installations et dépannage" zone="Ratoma, Dixinn" tarif="150 000 GNF" verifie note={{ valeur: 4.8, avis: 21 }} onPress={() => undefined} />
        </Bloc>

        <Bloc titre="Liste">
          <Liste lignes={[{ libelle: 'Ma boutique', detail: 'Vérifiée le 28/11', icone: 'verifie' }, { libelle: 'Messages', detail: '3 non lus', icone: 'message' }, { libelle: 'Mon compte', icone: 'compte' }]} />
        </Bloc>

        <Bloc titre="Alertes">
          <Alerte titre="Paiement protégé">L’argent est gardé jusqu’à ce que vous confirmiez la remise.</Alerte>
          <Alerte type="succes" titre="Message envoyé">Le commerce répond en moyenne en 15 minutes.</Alerte>
          <Alerte type="attention" titre="Annonce bientôt expirée">Elle sera retirée dans 2 jours si vous ne la renouvelez pas.</Alerte>
          <Alerte type="danger" titre="Envoi impossible">Vérifiez votre connexion puis réessayez.</Alerte>
        </Bloc>

        <Bloc titre="État vide">
          <View style={{ backgroundColor: t.surface.fond, borderRadius: 20, borderWidth: 1, borderColor: t.bordure }}>
            <EtatVide titre="Aucun résultat pour « clim split »" texte="Essayez un mot plus court ou élargissez la zone." action={<Bouton variante="secondaire">Élargir à toute la Guinée</Bouton>} />
          </View>
        </Bloc>

        <Bloc titre="Barre du bas">
          <View style={{ borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: t.bordure }}><BarreBas actif={barre} onChange={setBarre} /></View>
        </Bloc>
        <Bloc titre="Console : barre, en-tête, chiffres, liste">
          <Text style={{ ...textes.petit, color: t.texteDoux }}>Le même cadre sert l’espace vendeur, la console équipe et l’espace livreur. Le menu s’ouvre en feuille ; les tableaux du site deviennent des cartes.</Text>
          <View style={{ borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: t.bordure }}>
            <BarreConsole espace="Console équipe" menuOuvert={menu} onMenu={() => setMenu(true)} />
          </View>
          <MenuConsole visible={menu} espace="Console équipe" onFermer={() => setMenu(false)} liens={[
            { libelle: 'Tableau de bord', icone: 'accueil' }, { libelle: 'Vérification', icone: 'verifie', actif: true, compteur: 12 },
            { libelle: 'Modération', icone: 'alerte', compteur: 3 }, { libelle: 'Litiges', icone: 'bouclier' },
            { libelle: 'Catalogue et rayons', icone: 'categories' }, { libelle: 'Ouverture des zones', icone: 'position' }, { libelle: 'Paramètres', icone: 'engrenage' },
          ]} />
          <EntetePage titre="Vérification" description="12 établissements attendent une décision." retour={{ libelle: 'Établissements', onPress: () => undefined }}
            actions={<><Bouton compact icone="verifie">Vérifier la sélection</Bouton><Bouton compact variante="contour">Exporter</Bouton></>} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <View style={{ width: colonne }}><CarteChiffre libelle="En attente" valeur="12" evolution={-8} /></View>
            <View style={{ width: colonne }}><CarteChiffre libelle="Vérifiés ce mois" valeur="148" evolution={12} /></View>
            <View style={{ width: colonne }}><CarteChiffre libelle="Litiges ouverts" valeur="5" evolution={25} favorable={false} /></View>
            <View style={{ width: colonne }}><CarteChiffre libelle="Délai moyen" valeur="1,4 j" /></View>
          </View>
          <Recherche libelle="Rechercher un établissement" indication="Nom, quartier, téléphone…" />
          <Filtres options={['Tous', 'En attente', 'Vérifié', 'Refusé', 'Signalé']} actif={statut} onChange={setStatut} />
          <ListeDonnees lignes={demandes.slice(0, affiches).map((d) => ({ ...d, action: { libelle: 'Examiner', onPress: () => undefined } }))}
            selection={choisis} onSelection={(id) => setChoisis(choisis.includes(id) ? choisis.filter((c) => c !== id) : [...choisis, id])} />
          <ChargerPlus affiches={affiches} total={12} onPress={() => setAffiches(affiches + 3)} />
        </Bloc>

        <Bloc titre="Statuts de traitement">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{(['attente', 'verifie', 'refuse', 'signale', 'suspendu'] as const).map((s) => <Statut key={s} type={s} />)}</View>
        </Bloc>

        <Bloc titre="Formulaire long en sections">
          <View style={{ backgroundColor: t.surface.fond, borderRadius: 20, borderWidth: 1, borderColor: t.bordure, paddingHorizontal: 16, paddingTop: 24 }}>
            <SectionFormulaire premiere titre="L’article" description="Ce que l’acheteur voit en premier dans les résultats.">
              <Champ libelle="Nom de l’article" placeholder="Ex. Ciment 50 kg, sac" />
              <Selecteur libelle="Famille" options={['Ciment et liants', 'Fers à béton', 'Tôles']} valeur={famille} onChange={setFamille} aide="Elle détermine les caractéristiques à remplir." />
              <Champ libelle="Prix (GNF)" keyboardType="number-pad" placeholder="95 000" />
              <ChampDate libelle="Disponible à partir du" valeur={date} onChange={setDate} />
            </SectionFormulaire>
            <SectionFormulaire titre="Photos" description="Une photo nette sur fond clair suffit. La première sert de vignette.">
              <EnvoiPhoto libelle="Photos de l’article" photos={[]} onAjouter={() => undefined} />
            </SectionFormulaire>
            <SectionFormulaire titre="Publication">
              <Bouton large>Publier l’article</Bouton>
              <Bouton large variante="discret">Enregistrer le brouillon</Bouton>
            </SectionFormulaire>
          </View>
        </Bloc>

        <Bloc titre="Confirmation et message bref">
          <Bouton variante="danger" icone="cadenas" onPress={() => { setSuspendu(false); setDialogue(true); }}>Suspendre l’établissement</Bouton>
          <Dialogue visible={dialogue} titre="Suspendre la Pharmacie de l’Avenue ?" confirmer="Suspendre" variante="danger"
            texte="Ses articles ne seront plus visibles. Le commerçant est prévenu par message et peut faire appel."
            onFermer={() => setDialogue(false)} onConfirmer={() => { setDialogue(false); setSuspendu(true); }} />
          {suspendu && <Toast action={{ libelle: 'Annuler', onPress: () => setSuspendu(false) }}>Établissement suspendu.</Toast>}
          <Toast>Article publié.</Toast>
          <Toast type="danger" action={{ libelle: 'Réessayer', onPress: () => undefined }}>Envoi impossible, vérifiez votre connexion.</Toast>
        </Bloc>
      </ScrollView>
    </View>
  );
}
