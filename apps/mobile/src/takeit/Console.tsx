import { useState, type ReactNode } from 'react';
import { Image, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cibleMin, controle, rayons } from '../../../../packages/shared/src/takeit/design.ts';
import type { NomIcone } from '../design/Icone';
import { Bouton, Champ, Icone, Logo, Puce } from './Composants';
import { formaterDate } from './date';
import { police, textes, useTakeIt } from './theme';

/**
 * Composants de console Take It pour l'application (espace vendeur, console équipe, espace livreur), mêmes règles que le site.
 * Mobile d'abord : les tableaux du site deviennent ici des cartes, la pagination un bouton « Afficher plus ».
 */

/** Barre de 56 px : logo, nom de l'espace, bouton de menu de 48 px. */
export function BarreConsole({ espace, menuOuvert, onMenu }: { espace: string; menuOuvert?: boolean; onMenu: () => void }) {
  const t = useTakeIt();
  return (
    <View style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16, paddingRight: 4, backgroundColor: t.surface.fond, borderBottomWidth: 1, borderBottomColor: t.bordure }}>
      <Logo hauteur={24} />
      <Text numberOfLines={1} style={{ ...textes.petit, ...police('texte', 600), color: t.texteDoux, flex: 1 }}>{espace}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Menu" accessibilityState={{ expanded: !!menuOuvert }} onPress={onMenu}
        style={{ width: controle, height: controle, alignItems: 'center', justifyContent: 'center' }}>
        <Icone nom="menu" taille={24} couleur={t.surface.texte} />
      </Pressable>
    </View>
  );
}

/** Feuille montante commune (menu, liste déroulante) : voile qui ferme au toucher, retour Android géré. */
function Feuille({ visible, titre, onFermer, children }: { visible: boolean; titre: string; onFermer: () => void; children: ReactNode }) {
  const t = useTakeIt();
  const bas = useSafeAreaInsets().bottom;
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onFermer}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={onFermer} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: t.voile }} />
        <View accessibilityViewIsModal style={{ maxHeight: '80%', backgroundColor: t.surface.fond, borderTopLeftRadius: rayons.l, borderTopRightRadius: rayons.l, paddingTop: 8, paddingBottom: 16 + bas }}>
          <View style={{ alignSelf: 'center', width: 32, height: 4, borderRadius: 2, backgroundColor: t.bordure }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 4, minHeight: 56 }}>
            <Text accessibilityRole="header" style={{ ...textes.titre3, color: t.surface.texte, flex: 1 }}>{titre}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={onFermer} style={{ width: controle, height: controle, alignItems: 'center', justifyContent: 'center' }}>
              <Icone nom="fermer" taille={24} couleur={t.surface.texte} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 8, gap: 4 }}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export type LienConsole = { libelle: string; icone: NomIcone; actif?: boolean; compteur?: number; onPress?: () => void };
export function MenuConsole({ visible, espace, liens, onFermer }: { visible: boolean; espace: string; liens: LienConsole[]; onFermer: () => void }) {
  const t = useTakeIt();
  return (
    <Feuille visible={visible} titre={espace} onFermer={onFermer}>
      {liens.map((l) => {
        const c = l.actif ? t.actionDouce : t.surface;
        return (
          <Pressable key={l.libelle} accessibilityRole="link" accessibilityState={{ selected: !!l.actif }}
            accessibilityLabel={l.compteur ? `${l.libelle}, ${l.compteur} à traiter` : l.libelle} onPress={() => { l.onPress?.(); onFermer(); }}
            style={({ pressed }) => ({ minHeight: cibleMin, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, borderRadius: rayons.m,
              backgroundColor: pressed && !l.actif ? t.page.fond : c.fond })}>
            <Icone nom={l.icone} couleur={c.texte} />
            <Text style={{ ...textes.petit, ...police('texte', 600), color: c.texte, flex: 1 }}>{l.libelle}</Text>
            {!!l.compteur && (
              <View style={{ minWidth: 24, height: 24, paddingHorizontal: 8, borderRadius: 999, backgroundColor: t.action.fond, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ ...textes.legende, ...police('texte', 700), color: t.action.texte, fontVariant: ['tabular-nums'] }}>{l.compteur}</Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </Feuille>
  );
}

export function EntetePage({ titre, description, retour, actions }: { titre: string; description?: string; retour?: { libelle: string; onPress: () => void }; actions?: ReactNode }) {
  const t = useTakeIt();
  return (
    <View style={{ gap: 8 }}>
      {retour && (
        <Pressable accessibilityRole="link" onPress={retour.onPress} style={{ minHeight: cibleMin, flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }}>
          <Icone nom="precedent" couleur={t.texteDoux} />
          <Text style={{ ...textes.petit, ...police('texte', 600), color: t.texteDoux }}>{retour.libelle}</Text>
        </Pressable>
      )}
      <View style={{ gap: 4 }}>
        <Text accessibilityRole="header" style={{ ...textes.titre1, color: t.page.texte }}>{titre}</Text>
        {description && <Text style={{ ...textes.petit, color: t.texteDoux }}>{description}</Text>}
      </View>
      {actions && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>{actions}</View>}
    </View>
  );
}

/** Puces de filtre sur une ligne qui défile, collée aux bords de l'écran (marge de 16 compensée). */
export function Filtres({ options, actif, onChange }: { options: string[]; actif: string; onChange: (o: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
      {options.map((o) => <Puce key={o} actif={o === actif} onPress={() => onChange(o)}>{o}</Puce>)}
    </ScrollView>
  );
}

export type TypeStatut = 'attente' | 'verifie' | 'refuse' | 'signale' | 'suspendu';
const statuts: Record<TypeStatut, [string, NomIcone]> = {
  attente: ['En attente', 'horloge'], verifie: ['Vérifié', 'ok'], refuse: ['Refusé', 'fermer'], signale: ['Signalé', 'alerte'], suspendu: ['Suspendu', 'cadenas'],
};
/** Statut de traitement : couleur et icône, jamais la couleur seule. */
export function Statut({ type }: { type: TypeStatut }) {
  const t = useTakeIt();
  const p = { attente: t.miseEnAvant, verifie: t.succes, refuse: t.danger, signale: t.actionDouce, suspendu: t.desactive }[type];
  const [texte, icone] = statuts[type];
  return (
    <View style={{ height: 24, paddingHorizontal: 8, borderRadius: 999, backgroundColor: p.fond, flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }}>
      <Icone nom={icone} taille={16} couleur={p.texte} />
      <Text style={{ ...textes.legende, ...police('texte', 700), color: p.texte }}>{texte}</Text>
    </View>
  );
}

/** Chiffre clé ; « favorable » dit si la variation est une bonne nouvelle (une hausse des litiges ne l'est pas). */
export function CarteChiffre({ libelle, valeur, evolution, periode = 'sur 7 jours', favorable }:
  { libelle: string; valeur: string; evolution?: number; periode?: string; favorable?: boolean }) {
  const t = useTakeIt();
  const couleur = (favorable ?? (evolution ?? 0) >= 0) ? t.succes.fond : t.danger.fond;
  const signe = evolution && evolution > 0 ? '+' : evolution && evolution < 0 ? '−' : '';
  return (
    <View style={{ flexGrow: 1, gap: 4, padding: 16, backgroundColor: t.surface.fond, borderWidth: 1, borderColor: t.bordure, borderRadius: rayons.l }}>
      <Text style={{ ...textes.petit, color: t.texteDoux }}>{libelle}</Text>
      <Text style={{ ...police('texte', 700), fontSize: 24, lineHeight: 32, color: t.surface.texte, fontVariant: ['tabular-nums'], includeFontPadding: false }}>{valeur}</Text>
      {evolution !== undefined && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
          <Icone nom={evolution < 0 ? 'baisse' : 'hausse'} taille={16} couleur={couleur} />
          <Text style={{ ...textes.petit, ...police('texte', 600), color: couleur, fontVariant: ['tabular-nums'] }}>{signe}{Math.abs(evolution).toLocaleString('fr-FR')} %</Text>
          <Text style={{ ...textes.petit, color: t.texteDoux }}>{periode}</Text>
        </View>
      )}
    </View>
  );
}

function Coche({ coche, libelle, onPress }: { coche: boolean; libelle: string; onPress: () => void }) {
  const t = useTakeIt();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: coche }} accessibilityLabel={libelle} onPress={onPress}
      style={{ width: cibleMin, height: cibleMin, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 20, height: 20, borderRadius: 4, borderWidth: coche ? 0 : 1, borderColor: t.bordureChamp, backgroundColor: coche ? t.action.fond : t.surface.fond, alignItems: 'center', justifyContent: 'center' }}>
        {coche && <Icone nom="coche" taille={16} couleur={t.action.texte} />}
      </View>
    </Pressable>
  );
}

export type LigneDonnees = { id: string; titre: string; statut?: TypeStatut; champs: [string, string][]; action?: { libelle: string; onPress: () => void } };
/** Équivalent mobile du tableau du site : une carte par ligne, libellé à gauche et valeur à droite, rangées de 44 px. */
export function ListeDonnees({ lignes, selection, onSelection }: { lignes: LigneDonnees[]; selection?: string[]; onSelection?: (id: string) => void }) {
  const t = useTakeIt();
  const rangee = { minHeight: cibleMin, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, paddingVertical: 8, borderTopWidth: 1, borderTopColor: t.bordure } as const;
  return (
    <View style={{ gap: 12 }}>
      {lignes.map((l) => (
        <View key={l.id} style={{ backgroundColor: t.surface.fond, borderWidth: 1, borderColor: t.bordure, borderRadius: rayons.l, paddingHorizontal: 16, paddingVertical: 4 }}>
          <View style={{ minHeight: cibleMin, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ ...textes.corps, ...police('texte', 600), color: t.surface.texte, flex: 1, paddingVertical: 8 }}>{l.titre}</Text>
            {onSelection && <View style={{ marginRight: -12 }}><Coche coche={!!selection?.includes(l.id)} libelle={`Sélectionner ${l.titre}`} onPress={() => onSelection(l.id)} /></View>}
          </View>
          {l.champs.map(([libelle, valeur]) => (
            <View key={libelle} style={rangee}>
              <Text style={{ ...textes.petit, color: t.texteDoux }}>{libelle}</Text>
              <Text style={{ ...textes.petit, color: t.surface.texte, fontVariant: ['tabular-nums'], flexShrink: 1, textAlign: 'right' }}>{valeur}</Text>
            </View>
          ))}
          {l.statut && <View style={rangee}><Text style={{ ...textes.petit, color: t.texteDoux }}>Statut</Text><Statut type={l.statut} /></View>}
          {l.action && <View style={{ ...rangee, justifyContent: 'flex-end' }}><Bouton compact variante="secondaire" onPress={l.action.onPress}>{l.action.libelle}</Bouton></View>}
        </View>
      ))}
    </View>
  );
}

/** Pagination mobile : on ajoute la suite à la liste plutôt que de changer de page. */
export function ChargerPlus({ affiches, total, enCours, onPress }: { affiches: number; total: number; enCours?: boolean; onPress: () => void }) {
  const t = useTakeIt();
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <Text style={{ ...textes.petit, color: t.texteDoux, fontVariant: ['tabular-nums'] }}>{affiches < total ? `${affiches} sur ${total}` : 'Tout est affiché'}</Text>
      {affiches < total && <Bouton variante="contour" enCours={enCours} onPress={onPress}>Afficher plus</Bouton>}
    </View>
  );
}

/** Section d'un long formulaire ; les sections suivantes sont séparées par un filet et 24 px. */
export function SectionFormulaire({ titre, description, premiere, children }: { titre: string; description?: string; premiere?: boolean; children: ReactNode }) {
  const t = useTakeIt();
  return (
    <View style={{ gap: 16, paddingTop: premiere ? 0 : 24, paddingBottom: 24, borderTopWidth: premiere ? 0 : 1, borderTopColor: t.bordure }}>
      <View style={{ gap: 4 }}>
        <Text accessibilityRole="header" style={{ ...textes.titre3, color: t.surface.texte }}>{titre}</Text>
        {description && <Text style={{ ...textes.petit, color: t.texteDoux }}>{description}</Text>}
      </View>
      {children}
    </View>
  );
}

/** Liste déroulante : un faux champ de 48 px qui ouvre une feuille d'options. */
export function Selecteur({ libelle, options, valeur, onChange, aide }: { libelle: string; options: string[]; valeur?: string; onChange: (v: string) => void; aide?: string }) {
  const t = useTakeIt();
  const [ouvert, setOuvert] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ ...textes.petit, ...police('texte', 600), color: t.page.texte }}>{libelle}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${libelle}, ${valeur ?? 'aucun choix'}`} accessibilityHint={aide} onPress={() => setOuvert(true)}
        style={{ height: controle, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, borderWidth: 1, borderColor: t.bordureChamp, borderRadius: rayons.m, backgroundColor: t.surface.fond }}>
        <Text numberOfLines={1} style={{ ...textes.corps, flex: 1, color: valeur ? t.surface.texte : t.texteDoux }}>{valeur ?? 'Choisir'}</Text>
        <Icone nom="bas" couleur={t.texteDoux} />
      </Pressable>
      {aide && <Text style={{ ...textes.petit, color: t.texteDoux }}>{aide}</Text>}
      <Feuille visible={ouvert} titre={libelle} onFermer={() => setOuvert(false)}>
        {options.map((o) => {
          const choisi = o === valeur;
          return (
            <Pressable key={o} accessibilityRole="radio" accessibilityState={{ checked: choisi }} onPress={() => { onChange(o); setOuvert(false); }}
              style={({ pressed }) => ({ minHeight: controle, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, borderRadius: rayons.m, backgroundColor: pressed ? t.page.fond : 'transparent' })}>
              <Text style={{ ...textes.corps, ...police('texte', choisi ? 600 : 400), color: t.surface.texte, flex: 1 }}>{o}</Text>
              {choisi && <Icone nom="coche" couleur={t.action.fond} />}
            </Pressable>
          );
        })}
      </Feuille>
    </View>
  );
}

/** Date au clavier numérique, barres ajoutées pendant la frappe (aucune dépendance de calendrier). */
export function ChampDate({ libelle, valeur, onChange, aide }: { libelle: string; valeur: string; onChange: (v: string) => void; aide?: string }) {
  return <Champ libelle={libelle} aide={aide ?? 'Format JJ/MM/AAAA.'} keyboardType="number-pad" placeholder="JJ/MM/AAAA" maxLength={10} value={valeur} onChangeText={(v) => onChange(formaterDate(v))} />;
}

/** Ajout de photos : tuiles de 96 px ; la tuile d'ajout ouvre le sélecteur (fourni par l'écran, par exemple expo-image-picker). */
export function EnvoiPhoto({ libelle, photos, onAjouter, aide = 'JPG ou PNG, 5 Mo au plus par photo.' }: { libelle: string; photos: string[]; onAjouter: () => void; aide?: string }) {
  const t = useTakeIt();
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ ...textes.petit, ...police('texte', 600), color: t.page.texte }}>{libelle}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {photos.map((uri, i) => <Image key={uri} accessibilityLabel={`Photo ${i + 1}`} source={{ uri }} style={{ width: 96, height: 96, borderRadius: rayons.m }} />)}
        <Pressable accessibilityRole="button" accessibilityLabel={`${libelle} : ajouter`} accessibilityHint={aide} onPress={onAjouter}
          style={({ pressed }) => ({ width: 96, height: 96, borderRadius: rayons.m, borderWidth: 1, borderStyle: 'dashed', borderColor: t.bordureChamp,
            backgroundColor: pressed ? t.actionDouce.fond : t.surface.fond, alignItems: 'center', justifyContent: 'center', gap: 4 })}>
          <Icone nom="photo" taille={24} couleur={t.surface.texte} />
          <Text style={{ ...textes.legende, ...police('texte', 600), color: t.surface.texte }}>Ajouter</Text>
        </Pressable>
      </View>
      <Text style={{ ...textes.petit, color: t.texteDoux }}>{aide}</Text>
    </View>
  );
}

/** Confirmation d'une action sensible ; boutons empilés, action principale en haut. */
export function Dialogue({ visible, titre, texte, confirmer, variante = 'principal', onConfirmer, onFermer }:
  { visible: boolean; titre: string; texte: string; confirmer: string; variante?: 'principal' | 'danger'; onConfirmer: () => void; onFermer: () => void }) {
  const t = useTakeIt();
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onFermer}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 16, backgroundColor: t.voile }}>
        <View accessibilityViewIsModal style={{ width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: t.surface.fond, borderRadius: rayons.l, padding: 24, gap: 8 }}>
          <Text accessibilityRole="header" style={{ ...textes.titre2, color: t.surface.texte }}>{titre}</Text>
          <Text style={{ ...textes.corps, color: t.surface.texte }}>{texte}</Text>
          <View style={{ gap: 8, marginTop: 16 }}>
            <Bouton large variante={variante} onPress={onConfirmer}>{confirmer}</Bouton>
            <Bouton large variante="contour" onPress={onFermer}>Annuler</Bouton>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** Message bref après une action : couleurs inversées de la page, 48 px ; l'écran le place et le retire. */
export function Toast({ type = 'succes', children, action }: { type?: 'succes' | 'danger' | 'info'; children: string; action?: { libelle: string; onPress: () => void } }) {
  const t = useTakeIt();
  return (
    <View accessibilityRole={type === 'danger' ? 'alert' : 'summary'} accessibilityLiveRegion={type === 'danger' ? 'assertive' : 'polite'}
      style={{ minHeight: controle, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4, paddingLeft: 16, paddingRight: action ? 8 : 16, borderRadius: rayons.m, backgroundColor: t.page.texte }}>
      <Icone nom={type === 'succes' ? 'ok' : type === 'danger' ? 'alerte' : 'info'} couleur={t.page.fond} />
      <Text style={{ ...textes.petit, color: t.page.fond, flex: 1, paddingVertical: 8 }}>{children}</Text>
      {action && (
        <Pressable accessibilityRole="button" onPress={action.onPress} style={{ minHeight: cibleMin, paddingHorizontal: 8, justifyContent: 'center' }}>
          <Text style={{ ...textes.petit, ...police('texte', 700), color: t.page.fond, textDecorationLine: 'underline' }}>{action.libelle}</Text>
        </Pressable>
      )}
    </View>
  );
}
