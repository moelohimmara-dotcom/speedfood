import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { cibleMin, controle, rayons, themes, type Theme } from '../../../../packages/shared/src/takeit/design.ts';
import { Icone as IconeLucide, type NomIcone } from '../design/Icone';
import { police, textes, useTakeIt } from './theme';

/**
 * Composants de base Take It pour l'application (lot 2), mêmes règles que le site : grille de 4, champs et boutons à 48,
 * cibles de 44 au moins, icônes 16, 20, 24 ou 32, texte jamais sous 12. Mobile d'abord : tout est pensé pour 360 px de large.
 */

/** Icônes Lucide de l'application (un seul jeu), tailles limitées à la grille Take It. */
export function Icone({ nom, taille = 20, couleur, plein = false }: { nom: NomIcone; taille?: 16 | 20 | 24 | 32; couleur: string; plein?: boolean }) {
  return <IconeLucide nom={nom} taille={taille} couleur={couleur} rempli={plein} />;
}

export function Logo({ hauteur = 32 }: { hauteur?: number }) {
  const t = useTakeIt();
  const sombre = t === themes.sombre;
  // Images recadrées du kit final : 662 × 192.
  return <Image accessibilityLabel="Take It" source={sombre ? require('../../assets/takeit/logo-creme.png') : require('../../assets/takeit/logo-couleur.png')} style={{ height: hauteur, width: (hauteur * 662) / 192 }} />;
}

type Variante = 'principal' | 'contacter' | 'secondaire' | 'contour' | 'discret' | 'danger';
function couleursBouton(t: Theme, v: Variante): { fond: string; texte: string; bord: string } {
  switch (v) {
    case 'principal': return { fond: t.action.fond, texte: t.action.texte, bord: 'transparent' };
    case 'contacter': return { fond: t.succes.fond, texte: t.succes.texte, bord: 'transparent' };
    case 'secondaire': return { fond: t.actionDouce.fond, texte: t.actionDouce.texte, bord: 'transparent' };
    case 'contour': return { fond: 'transparent', texte: t.page.texte, bord: t.bordureChamp };
    case 'discret': return { fond: 'transparent', texte: t.page.texte, bord: 'transparent' };
    case 'danger': return { fond: t.danger.fond, texte: t.danger.texte, bord: 'transparent' };
  }
}

export function Bouton({ children, variante = 'principal', icone, onPress, desactive, enCours, compact, grand, large }:
  { children: string; variante?: Variante; icone?: NomIcone; onPress?: () => void; desactive?: boolean; enCours?: boolean; compact?: boolean; grand?: boolean; large?: boolean }) {
  const t = useTakeIt();
  const inactif = desactive && !enCours;
  const c = inactif ? { fond: t.desactive.fond, texte: t.desactive.texte, bord: 'transparent' } : couleursBouton(t, variante);
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ disabled: !!(desactive || enCours), busy: !!enCours }} accessibilityLabel={children}
      disabled={desactive || enCours} onPress={onPress}
      style={({ pressed }) => ({
        minHeight: compact ? cibleMin : grand ? 56 : controle, paddingHorizontal: variante === 'discret' ? 12 : compact ? 16 : grand ? 24 : 20,
        borderRadius: rayons.m, borderWidth: 1, borderColor: c.bord, backgroundColor: c.fond,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
        alignSelf: large ? 'stretch' : 'flex-start', opacity: enCours ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }],
      })}>
      {enCours ? <ActivityIndicator size="small" color={c.texte} /> : icone && <Icone nom={icone} couleur={c.texte} />}
      <Text style={{ ...police('texte', 700), fontSize: compact ? 14 : 16, lineHeight: compact ? 20 : 24, color: c.texte, textDecorationLine: variante === 'discret' ? 'underline' : 'none', includeFontPadding: false }}>{children}</Text>
    </Pressable>
  );
}

export function Champ({ libelle, aide, erreur, multiligne, ...reste }: { libelle: string; aide?: string; erreur?: string; multiligne?: boolean } & TextInputProps) {
  const t = useTakeIt();
  const [focus, setFocus] = useState(false);
  const bord = erreur ? t.danger.fond : focus ? t.focus : t.bordureChamp;
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ ...textes.petit, ...police('texte', 600), color: t.page.texte }}>{libelle}</Text>
      <TextInput
        accessibilityLabel={libelle} accessibilityHint={erreur ?? aide} multiline={multiligne} textAlignVertical={multiligne ? 'top' : 'center'}
        placeholderTextColor={t.texteDoux} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        style={{ ...textes.corps, color: t.surface.texte, backgroundColor: t.surface.fond, borderColor: bord, borderWidth: erreur || focus ? 2 : 1,
          borderRadius: rayons.m, paddingHorizontal: erreur || focus ? 15 : 16, ...(multiligne ? { minHeight: 96, paddingVertical: 12 } : { height: controle }) }}
        {...reste} />
      {erreur ? <Text accessibilityLiveRegion="polite" style={{ ...textes.petit, ...police('texte', 600), color: t.danger.fond }}>{erreur}</Text>
        : aide && <Text style={{ ...textes.petit, color: t.texteDoux }}>{aide}</Text>}
    </View>
  );
}

export function Recherche({ libelle = 'Rechercher un article, un commerce, un service', indication = 'Article, commerce, service…', ...reste }: { libelle?: string; indication?: string } & TextInputProps) {
  const t = useTakeIt();
  return (
    <View style={{ height: controle, borderRadius: 999, borderWidth: 1, borderColor: t.bordureChamp, backgroundColor: t.surface.fond, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 12 }}>
      <Icone nom="recherche" couleur={t.texteDoux} />
      <TextInput accessibilityLabel={libelle} placeholder={indication} placeholderTextColor={t.texteDoux} returnKeyType="search"
        style={{ ...textes.corps, flex: 1, height: controle, color: t.surface.texte }} {...reste} />
    </View>
  );
}

export function Case({ libelle, coche, onChange }: { libelle: string; coche: boolean; onChange: (v: boolean) => void }) {
  const t = useTakeIt();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: coche }} onPress={() => onChange(!coche)}
      style={{ minHeight: cibleMin, flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'flex-start' }}>
      <View style={{ width: 20, height: 20, borderRadius: 4, borderWidth: coche ? 0 : 1, borderColor: t.bordureChamp, backgroundColor: coche ? t.action.fond : t.surface.fond, alignItems: 'center', justifyContent: 'center' }}>
        {coche && <Icone nom="coche" taille={16} couleur={t.action.texte} />}
      </View>
      <Text style={{ ...textes.corps, color: t.page.texte }}>{libelle}</Text>
    </Pressable>
  );
}

export function Puce({ children, actif, onPress }: { children: string; actif?: boolean; onPress?: () => void }) {
  const t = useTakeIt();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!actif }} onPress={onPress}
      style={{ minHeight: cibleMin, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, justifyContent: 'center',
        borderColor: actif ? t.action.fond : t.bordureChamp, backgroundColor: actif ? t.action.fond : t.surface.fond }}>
      <Text style={{ ...textes.petit, ...police('texte', 600), color: actif ? t.action.texte : t.surface.texte }}>{children}</Text>
    </Pressable>
  );
}

type TypeBadge = 'verifie' | 'ouvert' | 'ferme' | 'garde' | 'protege';
const texteBadge: Record<TypeBadge, [string, NomIcone?]> = {
  verifie: ['Vérifié', 'verifie'], ouvert: ['Ouvert'], ferme: ['Fermé'], garde: ['De garde'], protege: ['Paiement protégé', 'bouclier'],
};
export function Badge({ type, style }: { type: TypeBadge; style?: ViewStyle }) {
  const t = useTakeIt();
  const p = { verifie: t.actionDouce, ouvert: t.succes, ferme: t.desactive, garde: t.miseEnAvant, protege: t.surface }[type];
  const [texte, icone] = texteBadge[type];
  return (
    <View style={{ height: 24, paddingHorizontal: 8, borderRadius: 999, backgroundColor: p.fond, flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
      ...(type === 'protege' ? { borderWidth: 1, borderColor: t.bordureChamp } : {}), ...style }}>
      {icone && <Icone nom={icone} taille={16} couleur={p.texte} />}
      <Text style={{ ...textes.legende, ...police('texte', 700), color: p.texte }}>{texte}</Text>
    </View>
  );
}

export function Note({ valeur, avis }: { valeur: number; avis: number }) {
  const t = useTakeIt();
  return (
    <View accessible accessibilityLabel={`Note ${valeur.toLocaleString('fr-FR')} sur 5, ${avis} avis`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Icone nom="etoile" taille={16} plein couleur={t.miseEnAvant.fond} />
      <Text style={{ ...textes.petit, ...police('texte', 700), color: t.surface.texte, fontVariant: ['tabular-nums'] }}>
        {valeur.toLocaleString('fr-FR', { minimumFractionDigits: 1 })} <Text style={{ ...police('texte', 400), color: t.texteDoux }}>({avis})</Text>
      </Text>
    </View>
  );
}

/** Montant en francs guinéens, chiffres à largeur fixe. */
export const formatPrix = (montant: number) => `${montant.toLocaleString('fr-FR')} GNF`;
export function Prix({ montant, grand }: { montant: number; grand?: boolean }) {
  const t = useTakeIt();
  return <Text style={{ ...(grand ? { fontSize: 20, lineHeight: 28 } : textes.corps), ...police('texte', 700), color: t.surface.texte, fontVariant: ['tabular-nums'] }}>{formatPrix(montant)}</Text>;
}

function Carte({ children, horizontale, onPress, libelle }: { children: ReactNode; horizontale?: boolean; onPress?: () => void; libelle?: string }) {
  const t = useTakeIt();
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={libelle} onPress={onPress} disabled={!onPress}
      style={({ pressed }) => ({ backgroundColor: t.surface.fond, borderColor: t.bordure, borderWidth: 1, borderRadius: rayons.l, overflow: 'hidden',
        flexDirection: horizontale ? 'row' : 'column', flexGrow: 1, opacity: pressed ? 0.9 : 1 })}>
      {children}
    </Pressable>
  );
}
function Vignette({ image, badge, horizontale }: { image?: string; badge?: ReactNode; horizontale?: boolean }) {
  const t = useTakeIt();
  return (
    <View style={{ backgroundColor: t.actionDouce.fond, alignItems: 'center', justifyContent: 'center', ...(horizontale ? { width: 96, alignSelf: 'stretch', minHeight: 96 } : { aspectRatio: 4 / 3 }) }}>
      {image ? <Image source={{ uri: image }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} resizeMode="cover" /> : <Icone nom="image" taille={32} couleur={t.actionDouce.texte} />}
      {badge && <View style={{ position: 'absolute', top: 8, left: 8 }}>{badge}</View>}
    </View>
  );
}
function Ligne({ icone, children }: { icone?: NomIcone; children: ReactNode }) {
  const t = useTakeIt();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      {icone && <Icone nom={icone} taille={16} couleur={t.texteDoux} />}
      <Text style={{ ...textes.petit, color: t.texteDoux, flexShrink: 1 }}>{children}</Text>
    </View>
  );
}
const corps: ViewStyle = { paddingTop: 12, paddingHorizontal: 16, paddingBottom: 16, gap: 4, flex: 1 };

export function CarteArticle({ nom, prix, commerce, quartier, distance, image, protege, onPress }:
  { nom: string; prix: number; commerce: string; quartier: string; distance?: string; image?: string; protege?: boolean; onPress?: () => void }) {
  const t = useTakeIt();
  return (
    <Carte onPress={onPress} libelle={`${nom}, ${formatPrix(prix)}, chez ${commerce}`}>
      <Vignette image={image} badge={protege && <Badge type="protege" />} />
      <View style={corps}>
        <Text numberOfLines={2} style={{ ...textes.petit, ...police('texte', 600), color: t.surface.texte }}>{nom}</Text>
        <Prix montant={prix} />
        <Ligne>{commerce}</Ligne>
        <Ligne icone="position">{quartier}{distance ? ` · ${distance}` : ''}</Ligne>
      </View>
    </Carte>
  );
}

export function CarteEtablissement({ nom, categorie, quartier, ouvert, verifie, garde, note, image, onPress }:
  { nom: string; categorie: string; quartier: string; ouvert: boolean; verifie?: boolean; garde?: boolean; note?: { valeur: number; avis: number }; image?: string; onPress?: () => void }) {
  const t = useTakeIt();
  return (
    <Carte onPress={onPress} libelle={`${nom}, ${categorie}, ${quartier}, ${ouvert ? 'ouvert' : 'fermé'}`}>
      <Vignette image={image} badge={garde && <Badge type="garde" />} />
      <View style={corps}>
        <Text numberOfLines={2} style={{ ...textes.titre3, color: t.surface.texte }}>{nom}</Text>
        <Ligne>{categorie} · {quartier}</Ligne>
        {note && <Note {...note} />}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
          <Badge type={ouvert ? 'ouvert' : 'ferme'} />{verifie && <Badge type="verifie" />}
        </View>
      </View>
    </Carte>
  );
}

export function CarteAnnonce({ titre, prix, quartier, publiee, image, onPress }: { titre: string; prix: number; quartier: string; publiee: string; image?: string; onPress?: () => void }) {
  const t = useTakeIt();
  return (
    <Carte horizontale onPress={onPress} libelle={`${titre}, ${formatPrix(prix)}, ${quartier}`}>
      <Vignette image={image} horizontale />
      <View style={corps}>
        <Text numberOfLines={2} style={{ ...textes.petit, ...police('texte', 600), color: t.surface.texte }}>{titre}</Text>
        <Prix montant={prix} />
        <Ligne icone="position">{quartier}</Ligne>
        <Text style={{ ...textes.legende, color: t.texteDoux }}>{publiee}</Text>
      </View>
    </Carte>
  );
}

export function CartePrestation({ metier, nom, zone, tarif, verifie, note, onPress }:
  { metier: string; nom: string; zone: string; tarif: string; verifie?: boolean; note?: { valeur: number; avis: number }; onPress?: () => void }) {
  const t = useTakeIt();
  return (
    <Carte onPress={onPress} libelle={`${metier}, ${nom}, ${zone}`}>
      <View style={corps}>
        <Text style={{ ...textes.legende, ...police('texte', 700), letterSpacing: 1, textTransform: 'uppercase', color: t.texteDoux }}>{metier}</Text>
        <Text style={{ ...textes.titre3, color: t.surface.texte }}>{nom}</Text>
        <Ligne icone="position">Intervient : {zone}</Ligne>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 4 }}>{verifie && <Badge type="verifie" />}{note && <Note {...note} />}</View>
        <Text style={{ ...textes.petit, color: t.surface.texte, marginTop: 4 }}>À partir de <Text style={police('texte', 700)}>{tarif}</Text></Text>
      </View>
    </Carte>
  );
}

export function Liste({ lignes }: { lignes: { libelle: string; detail?: string; icone?: NomIcone; onPress?: () => void }[] }) {
  const t = useTakeIt();
  return (
    <View style={{ backgroundColor: t.surface.fond, borderColor: t.bordure, borderWidth: 1, borderRadius: rayons.l, overflow: 'hidden' }}>
      {lignes.map((l, i) => (
        <Pressable key={l.libelle} accessibilityRole="button" onPress={l.onPress}
          style={({ pressed }) => ({ minHeight: 56, paddingVertical: 8, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 16,
            borderTopWidth: i ? 1 : 0, borderTopColor: t.bordure, backgroundColor: pressed ? t.page.fond : 'transparent' })}>
          {l.icone && <Icone nom={l.icone} taille={24} couleur={t.surface.texte} />}
          <View style={{ flex: 1 }}>
            <Text style={{ ...textes.corps, ...police('texte', 600), color: t.surface.texte }}>{l.libelle}</Text>
            {l.detail && <Text style={{ ...textes.petit, color: t.texteDoux }}>{l.detail}</Text>}
          </View>
          <Icone nom="chevron" couleur={t.texteDoux} />
        </Pressable>
      ))}
    </View>
  );
}

export function Onglets({ onglets, actif, onChange }: { onglets: string[]; actif: string; onChange?: (o: string) => void }) {
  const t = useTakeIt();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: t.bordure }}>
      {onglets.map((o) => {
        const choisi = o === actif;
        return (
          <Pressable key={o} accessibilityRole="tab" accessibilityState={{ selected: choisi }} onPress={() => onChange?.(o)}
            style={{ minHeight: controle, paddingHorizontal: 16, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: choisi ? t.action.fond : 'transparent', marginBottom: -1 }}>
            <Text style={{ ...textes.corps, ...police('texte', 600), color: choisi ? t.page.texte : t.texteDoux }}>{o}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type TypeAlerte = 'info' | 'succes' | 'danger' | 'attention';
export function Alerte({ type = 'info', titre, children }: { type?: TypeAlerte; titre: string; children?: string }) {
  const t = useTakeIt();
  const attention = type === 'attention';
  const accent = type === 'succes' ? t.succes.fond : type === 'danger' ? t.danger.fond : type === 'info' ? t.bordureChamp : t.miseEnAvant.fond;
  const texte = attention ? t.miseEnAvant.texte : t.surface.texte;
  const icone: NomIcone = type === 'info' ? 'info' : type === 'succes' ? 'ok' : 'alerte';
  return (
    <View accessibilityRole={type === 'danger' ? 'alert' : 'summary'} accessibilityLiveRegion={type === 'danger' ? 'assertive' : 'polite'}
      style={{ flexDirection: 'row', gap: 12, paddingVertical: 12, paddingRight: 16, borderRadius: rayons.m, borderWidth: 1, borderColor: accent,
        // Liseré de 4 à gauche pour succès et danger : la marge compense, l'icône reste alignée d'une alerte à l'autre.
        ...(type === 'succes' || type === 'danger' ? { borderLeftWidth: 4, paddingLeft: 13 } : { paddingLeft: 16 }), backgroundColor: attention ? t.miseEnAvant.fond : t.surface.fond }}>
      <Icone nom={icone} couleur={type === 'info' || attention ? texte : accent} />
      <View style={{ flex: 1 }}>
        <Text style={{ ...textes.petit, ...police('texte', 700), color: texte }}>{titre}</Text>
        {children && <Text style={{ ...textes.petit, color: texte }}>{children}</Text>}
      </View>
    </View>
  );
}

export function EtatVide({ icone = 'recherche', titre, texte, action }: { icone?: NomIcone; titre: string; texte: string; action?: ReactNode }) {
  const t = useTakeIt();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 32, paddingHorizontal: 24, gap: 8 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: t.actionDouce.fond, alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
        <Icone nom={icone} taille={32} couleur={t.actionDouce.texte} />
      </View>
      <Text style={{ ...textes.titre3, color: t.surface.texte, textAlign: 'center' }}>{titre}</Text>
      <Text style={{ ...textes.petit, color: t.texteDoux, textAlign: 'center', maxWidth: 280 }}>{texte}</Text>
      {action && <View style={{ marginTop: 8 }}>{action}</View>}
    </View>
  );
}

/** Carte en chargement : blocs fixes, sans animation (économie de batterie, mouvement réduit respecté d'office). */
export function CarteChargement() {
  const t = useTakeIt();
  const bloc = (largeur: `${number}%`, hauteur: number): ViewStyle => ({ width: largeur, height: hauteur, borderRadius: rayons.s, backgroundColor: t.bordure });
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ flexGrow: 1, backgroundColor: t.surface.fond, borderColor: t.bordure, borderWidth: 1, borderRadius: rayons.l, overflow: 'hidden' }}>
      <View style={{ aspectRatio: 4 / 3, backgroundColor: t.bordure }} />
      <View style={{ ...corps, gap: 8 }}><View style={bloc('80%', 16)} /><View style={bloc('48%', 16)} /><View style={bloc('64%', 12)} /></View>
    </View>
  );
}

export type Onglet = 'accueil' | 'recherche' | 'categories' | 'messages' | 'compte';
export function BarreBas({ actif, onChange, basSur = 0 }: { actif: Onglet; onChange?: (o: Onglet) => void; basSur?: number }) {
  const t = useTakeIt();
  const liens: [Onglet, string, NomIcone][] = [
    ['accueil', 'Accueil', 'accueil'], ['recherche', 'Rechercher', 'recherche'], ['categories', 'Catégories', 'categories'],
    ['messages', 'Messages', 'message'], ['compte', 'Compte', 'compte'],
  ];
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: t.surface.fond, borderTopWidth: 1, borderTopColor: t.bordure, paddingBottom: basSur }}>
      {liens.map(([cle, libelle, icone]) => {
        const choisi = cle === actif;
        const couleur = choisi ? t.action.fond : t.texteDoux;
        return (
          <Pressable key={cle} accessibilityRole="tab" accessibilityState={{ selected: choisi }} accessibilityLabel={libelle} onPress={() => onChange?.(cle)}
            style={{ flex: 1, minHeight: 64, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
            <Icone nom={icone} taille={24} couleur={couleur} />
            <Text numberOfLines={1} style={{ ...textes.legende, ...police('texte', 600), color: couleur }}>{libelle}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
