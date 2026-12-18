import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Action } from './BoutonAction';
import { creerControleDemandeReservation, type EtatControleDemande, type SessionReservationClient } from './controle-reservation-client';
import { NOTE_RESERVATION_MAX, NB_PERSONNES_MIN, libelleStatutReservation, preparerCreation } from './reservation';
import { jourDeInstant, joursProposes, libelleCreneau, libelleHeure, libelleJour, libelleJourProche } from '../domaine/creneaux-reservation';
import { creerControleOffresDuJour, heuresProposees, libelleOffreAccroche, offresAMontrer, offreUtilisable, quartsProposes, resumeOffreDuJour, type EtatOffresDuJour } from './offres-reservation';
import { ajusterChoix, basculerSupplement, libellePrixGnf, libelleSupplements, nombrePortions, platsDemandes, platsReservables, prixPortionGnf, totalChoixGnf, QUANTITE_PAR_PLAT_MAX, type ChoixPlats, type SupplementsChoisis } from './choix-plats-reservation';
import type { PlatCataloguePublic } from '../../../../packages/shared/src/contracts/catalogue.ts';
import { LIGNES_PRECOMMANDE_MAX } from '../../../../packages/shared/src/contracts/precommande.ts';
import { polices } from '../design/tokens';
import { feuille, useCouleurs } from '../design/theme';
import { Dessin } from '../design/Dessin';

/**
 * « Réserver une table » sur l'écran d'un restaurant (lot M4a). Le bouton n'apparaît que si le serveur dit que ce restaurant accepte les réservations ; si la lecture échoue, rien ne
 * s'affiche et le reste de l'écran n'est pas touché. Jours, heures et quarts d'heure se choisissent par boutons (heure de Conakry, jamais celle du téléphone). Un récapitulatif précède
 * l'envoi, qui est UNIQUE : un résultat incertain verrouille l'envoi jusqu'à la relecture de « Mes réservations » (voir `controle-reservation-client.ts`). Aucune règle n'est dans cet écran.
 */
export function ReserverTableReel({ session, restaurantId, restaurantNom, relireQuand = '', ouvrirConnexion, plats = [] }: { session: SessionReservationClient; restaurantId: string; restaurantNom: string; relireQuand?: string; ouvrirConnexion?: () => void; plats?: readonly PlatCataloguePublic[] }) { const s = useSTheme(); const c = useCouleurs();
  // Plats à l'avance (facultatif) : ceux du menu déjà affiché, disponibles seulement. Le serveur relit les prix et refuse tout plat qui ne convient pas.
  const reservables = useMemo(() => platsReservables(plats), [plats]);
  const [choix, setChoix] = useState<ChoixPlats>({});
  const [supplements, setSupplements] = useState<SupplementsChoisis>({});
  const [platsOuverts, setPlatsOuverts] = useState(false);
  const portions = nombrePortions(choix);
  const platsChoisis = platsDemandes(choix, reservables, supplements);
  const [etat, setEtat] = useState<EtatControleDemande | null>(null);
  const controle = useRef<ReturnType<typeof creerControleDemandeReservation> | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const [recapitulatif, setRecapitulatif] = useState(false);
  const [instant, setInstant] = useState(() => Date.now());
  const [jour, setJour] = useState<string | null>(null);
  const [heure, setHeure] = useState<number | null>(null);
  const [creneau, setCreneau] = useState<string | null>(null);
  const [nbPersonnes, setNbPersonnes] = useState(2);
  const [nom, setNom] = useState('');
  const [telephone, setTelephone] = useState('');
  const [note, setNote] = useState('');
  const [erreurLocale, setErreurLocale] = useState<string | null>(null);
  // Visiteur sans compte : il a appuyé sur « Réserver une table », a été envoyé à la connexion ; à son retour, le formulaire s'ouvre tout seul.
  const [veutReserver, setVeutReserver] = useState(false);
  // Offres sur créneau du jour choisi (facultatives) : liste vide si l'équipe ne les a pas ouvertes ou en cas de panne. Une offre choisie limite les heures à sa plage.
  const [offresLues, setOffresLues] = useState<EtatOffresDuJour | null>(null);
  const [offreId, setOffreId] = useState<string | null>(null);
  const controleOffres = useRef<ReturnType<typeof creerControleOffresDuJour> | null>(null);

  useEffect(() => { const ctl = creerControleDemandeReservation(session, setEtat); controle.current = ctl; return () => ctl.fermer(); }, [session]);
  useEffect(() => { const ctl = creerControleOffresDuJour(session, setOffresLues); controleOffres.current = ctl; return () => ctl.fermer(); }, [session]);
  useEffect(() => { if (jour) void controleOffres.current?.lire(restaurantId, jour); }, [jour, restaurantId]);
  // Accroche : les offres d'AUJOURD'HUI, lues dès l'ouverture de l'écran (lecture publique, sans jeton), pour que le client les voie avant même d'ouvrir le formulaire.
  const [offresAujourdhui, setOffresAujourdhui] = useState<EtatOffresDuJour | null>(null);
  useEffect(() => { const ctl = creerControleOffresDuJour(session, setOffresAujourdhui); void ctl.lire(restaurantId, jourDeInstant(Date.now())); return () => ctl.fermer(); }, [session, restaurantId]);
  // Lecture de la disponibilité : à l'ouverture de l'écran et quand l'utilisateur revient de son compte ou actualise le menu (jamais par minuterie).
  useEffect(() => { void controle.current?.lireDisponibilite(restaurantId); }, [restaurantId, relireQuand]);
  // Une demande enregistrée vide le formulaire : ni le nom, ni le téléphone, ni la note ne restent à l'écran.
  useEffect(() => {
    if (etat?.confirmee) { setOuvert(false); setRecapitulatif(false); setJour(null); setHeure(null); setCreneau(null); setNom(''); setTelephone(''); setNote(''); setNbPersonnes(2); setChoix({}); setSupplements({}); setPlatsOuverts(false); setOffreId(null); }
  }, [etat?.confirmee?.id]);

  useEffect(() => {
    if (veutReserver && etat?.connecte && etat.disponibilite === 'oui') { setVeutReserver(false); setInstant(Date.now()); setOuvert(true); setRecapitulatif(false); setErreurLocale(null); controle.current?.nouvelleDemande(); }
  }, [veutReserver, etat?.connecte, etat?.disponibilite]);

  if (!etat) return null;
  const visible = etat.disponibilite === 'oui' || etat.incertain || etat.confirmee !== null;
  if (!visible) return null;
  const occupe = etat.lectureEnCours || etat.envoiEnCours || etat.relectureEnCours;
  const verrou = etat.incertain;
  const max = etat.nbPersonnesMax;
  const jours = joursProposes(instant);
  // Une offre devenue inutilisable (groupe changé, plus de place) est retirée d'elle-même : on ne l'envoie jamais.
  const offresDuJour = jour !== null && offresLues?.jour === jour ? offresLues.offres : [];
  const choisie = offresDuJour.find(o => o.id === offreId);
  const offre = choisie && offreUtilisable(choisie, nbPersonnes) ? choisie : null;
  const heures = jour ? heuresProposees(jour, instant, offre) : [];
  const quarts = jour && heure !== null ? quartsProposes(jour, heure, instant, offre) : [];

  function ouvrirFormulaire() { setInstant(Date.now()); setOuvert(true); setRecapitulatif(false); setErreurLocale(null); controle.current?.nouvelleDemande(); }
  function continuer() {
    if (!creneau) { setErreurLocale('Choisissez un jour et une heure.'); return; }
    const p = preparerCreation({ restaurantId, creneau, nbPersonnes, nom, telephone, note });
    if (!p.ok) { setErreurLocale(p.message); return; }
    setErreurLocale(null); setRecapitulatif(true);
  }
  function envoyer() { void controle.current?.envoyer({ restaurantId, creneau, nbPersonnes, nom, telephone, note }, platsChoisis, offre?.id); }
  /** Choisir une offre (ou « Sans offre ») ; l'heure déjà choisie est effacée si elle sort de la plage de l'offre. */
  function choisirOffre(o: { id: string; heureDebutMin: number; heureFinMin: number } | null) {
    setOffreId(o ? o.id : null);
    if (o && heure !== null && jour && !heuresProposees(jour, instant, o).includes(heure)) { setHeure(null); setCreneau(null); }
    else if (o && creneau && jour && !quartsProposes(jour, heure ?? -1, instant, o).includes(creneau)) setCreneau(null);
  }

  return <View style={s.bloc}>
    <Text accessibilityRole="header" style={s.titre}>Réserver une table</Text>
    {etat.message && <Text accessibilityRole={verrou ? 'alert' : undefined} accessibilityLiveRegion="polite" style={s.texte}>{etat.message}</Text>}
    {etat.confirmee && <View style={s.carte}>
      {/* La demande envoyée n'est pas encore confirmée : le dessin suit le statut réel. */}
      <Dessin nom={etat.confirmee.statut === 'confirmee' ? 'reservationConfirmee' : 'choisirDate'} largeur={140} />
      <Text style={s.nom}>{etat.confirmee.reference}</Text>
      <Text style={s.texte}>{etat.confirmee.restaurantNom} · {libelleCreneau(etat.confirmee.creneau)} · {etat.confirmee.nbPersonnes} personne{etat.confirmee.nbPersonnes > 1 ? 's' : ''}</Text>
      <Text style={s.texte}>{libelleStatutReservation(etat.confirmee.statut)}</Text>
      <Text style={s.secondaire}>Retrouvez-la dans « Mes réservations » de votre compte.</Text>
    </View>}
    {!ouvert && !verrou && !etat.confirmee && offresAMontrer(offresAujourdhui?.offres ?? []).map(o => <View key={o.id} style={s.accroche}><Text style={s.accrocheTitre}>Offre aujourd’hui</Text><Text style={s.texte}>{libelleOffreAccroche(o)}</Text></View>)}
    {verrou && <>
      <Text accessibilityRole="alert" style={s.texte}>Résultat à vérifier : l’envoi est bloqué tant que vos réservations n’ont pas été relues.</Text>
      <Action titre="Vérifier mes réservations" agir={() => { void controle.current?.relire(); }} disabled={etat.relectureEnCours || etat.envoiEnCours} />
    </>}
    {!etat.connecte && !verrou && !etat.confirmee && <>
      <Dessin nom="reserverTable" largeur={160} />
      <Text style={s.secondaire}>Il faut un compte pour réserver. Appuyez sur le bouton : on vous demande de vous connecter, puis vous revenez ici.</Text>
      <Action titre="Réserver une table" agir={() => { setVeutReserver(true); ouvrirConnexion?.(); }} disabled={occupe} />
    </>}
    {etat.connecte && !ouvert && !verrou && <Action titre="Réserver une table" agir={ouvrirFormulaire} disabled={occupe} />}
    {ouvert && !recapitulatif && <View style={s.formulaire}>
      <Text style={s.etiquette}>Jour</Text>
      <View style={s.rangee}>{jours.map(j => <Pressable key={j} accessibilityRole="button" accessibilityLabel={libelleJourProche(j, instant)} accessibilityState={{ selected: jour === j }} disabled={verrou} onPress={() => { setJour(j); setHeure(null); setCreneau(null); setOffreId(null); }} style={[s.choix, jour === j && s.choixActif]}><Text style={[s.choixTexte, jour === j && s.choixTexteActif]}>{libelleJourProche(j, instant)}</Text></Pressable>)}</View>
      {offresDuJour.length > 0 && <View style={s.offres}>
        <Text style={s.etiquette}>Offres de ce jour (facultatif)</Text>
        <Pressable accessibilityRole="radio" accessibilityState={{ checked: offre === null }} accessibilityLabel="Sans offre" disabled={verrou} onPress={() => choisirOffre(null)} style={[s.offre, offre === null && s.choixActif]}><Text style={[s.choixTexte, offre === null && s.choixTexteActif]}>Sans offre</Text></Pressable>
        {offresDuJour.map(o => { const utilisable = offreUtilisable(o, nbPersonnes); const actif = offre?.id === o.id; return <Pressable key={o.id} accessibilityRole="radio" accessibilityState={{ checked: actif, disabled: !utilisable }} accessibilityLabel={o.libelle + ', ' + resumeOffreDuJour(o)} disabled={verrou || !utilisable} onPress={() => choisirOffre(o)} style={[s.offre, actif && s.choixActif, !utilisable && s.quantiteInactif]}>
          <Text style={[s.choixTexte, actif && s.choixTexteActif]}>{o.libelle}</Text>
          <Text style={[s.secondaire, actif && s.choixTexteActif]}>{resumeOffreDuJour(o)}</Text>
        </Pressable>; })}
        <Text style={s.secondaire}>L’offre est appliquée sur place par le restaurant, pour une table réservée dans sa plage horaire.</Text>
      </View>}
      {jour && heures.length === 0 && <Text style={s.texte}>Plus de créneau {offre ? 'dans la plage de cette offre' : 'ce jour-là'}. Choisissez {offre ? 'une autre offre ou « Sans offre »' : 'un autre jour'}.</Text>}
      {jour && heures.length > 0 && <>
        <Text style={s.etiquette}>Heure ({libelleJour(jour)})</Text>
        <View style={s.rangee}>{heures.map(h => <Pressable key={h} accessibilityRole="button" accessibilityLabel={h + ' heures'} accessibilityState={{ selected: heure === h }} disabled={verrou} onPress={() => { setHeure(h); setCreneau(null); }} style={[s.choix, s.choixPetit, heure === h && s.choixActif]}><Text style={[s.choixTexte, heure === h && s.choixTexteActif]}>{h} h</Text></Pressable>)}</View>
      </>}
      {heure !== null && quarts.length > 0 && <>
        <Text style={s.etiquette}>Minutes</Text>
        <View style={s.rangee}>{quarts.map(q => <Pressable key={q} accessibilityRole="button" accessibilityLabel={libelleHeure(q)} accessibilityState={{ selected: creneau === q }} disabled={verrou} onPress={() => setCreneau(q)} style={[s.choix, s.choixPetit, creneau === q && s.choixActif]}><Text style={[s.choixTexte, creneau === q && s.choixTexteActif]}>{libelleHeure(q)}</Text></Pressable>)}</View>
      </>}
      <Text style={s.etiquette}>Nombre de personnes</Text>
      <View style={s.rangee}>
        <Pressable accessibilityRole="button" accessibilityLabel="Une personne de moins" disabled={nbPersonnes <= NB_PERSONNES_MIN} onPress={() => setNbPersonnes(n => Math.max(NB_PERSONNES_MIN, n - 1))} style={[s.choix, s.choixPetit]}><Text style={s.choixTexte}>−</Text></Pressable>
        <Text accessibilityLiveRegion="polite" style={s.nombre}>{nbPersonnes}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Une personne de plus" disabled={nbPersonnes >= max} onPress={() => setNbPersonnes(n => Math.min(max, n + 1))} style={[s.choix, s.choixPetit]}><Text style={s.choixTexte}>+</Text></Pressable>
      </View>
      {reservables.length > 0 && <View style={s.plats}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: platsOuverts }} accessibilityLabel={'Choisir vos plats à l’avance, facultatif' + (portions > 0 ? ', ' + portions + ' plat' + (portions > 1 ? 's' : '') + ' choisi' + (portions > 1 ? 's' : '') : '')} onPress={() => setPlatsOuverts(o => !o)} style={s.platsEntete}>
          <Text style={s.platsTitre}>Choisir vos plats à l’avance (facultatif){portions > 0 ? ' · ' + portions + ' plat' + (portions > 1 ? 's' : '') : ''}</Text>
          <Text style={s.choixTexte}>{platsOuverts ? '▴' : '▾'}</Text>
        </Pressable>
        {platsOuverts && <>
          <Text style={s.secondaire}>Le restaurant confirme ensemble la table et les plats. Vous payez sur place, rien en ligne.</Text>
          {reservables.map(p => { const n = choix[p.id] ?? 0; const cochees = supplements[p.id] ?? []; return <View key={p.id} style={s.platBloc}>
            <View style={s.platLigne}>
              <View style={s.platInfo}><Text style={s.platNom}>{p.nom}</Text><Text style={s.secondaire}>{libellePrixGnf(n > 0 ? prixPortionGnf(p, cochees) : p.prixGnf)}</Text></View>
              <View style={s.quantite}>
                <Pressable accessibilityRole="button" accessibilityLabel={'Retirer un ' + p.nom} disabled={n === 0 || verrou} onPress={() => setChoix(ch => ajusterChoix(ch, p.id, -1))} style={[s.quantiteBouton, (n === 0 || verrou) && s.quantiteInactif]}><Text style={s.choixTexte}>−</Text></Pressable>
                <Text accessibilityLiveRegion="polite" accessibilityLabel={'Quantité de ' + p.nom + ' : ' + n} style={s.quantiteNombre}>{n}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={'Ajouter un ' + p.nom} disabled={n >= QUANTITE_PAR_PLAT_MAX || verrou || (n === 0 && Object.keys(choix).length >= LIGNES_PRECOMMANDE_MAX)} onPress={() => setChoix(ch => ajusterChoix(ch, p.id, 1))} style={[s.quantiteBouton, (n >= QUANTITE_PAR_PLAT_MAX || verrou || (n === 0 && Object.keys(choix).length >= LIGNES_PRECOMMANDE_MAX)) && s.quantiteInactif]}><Text style={s.choixTexte}>+</Text></Pressable>
              </View>
            </View>
            {n > 0 && (p.options ?? []).length > 0 && <View style={s.supplements}>
              <Text style={s.secondaire}>Suppléments, pour {n > 1 ? 'les ' + n + ' portions' : 'la portion'} (facultatif)</Text>
              {(p.options ?? []).map(o => { const coche = cochees.includes(o.id); return <Pressable key={o.id} accessibilityRole="checkbox" accessibilityState={{ checked: coche }} accessibilityLabel={o.prixGnf > 0 ? o.nom + ', plus ' + libellePrixGnf(o.prixGnf) : o.nom} disabled={verrou} onPress={() => setSupplements(sp => basculerSupplement(sp, p, o.id))} style={[s.supplement, coche && s.choixActif]}>
                <Text style={[s.choixTexte, coche && s.choixTexteActif]}>{(coche ? '✓ ' : '') + o.nom + (o.prixGnf > 0 ? ' · +' + libellePrixGnf(o.prixGnf) : '')}</Text>
              </Pressable>; })}
            </View>}
          </View>; })}
          {portions > 0 && <Text style={s.texte}>Total indicatif : {libellePrixGnf(totalChoixGnf(choix, reservables, supplements))}</Text>}
        </>}
      </View>}
      <Text style={s.etiquette}>Votre nom</Text>
      <TextInput accessibilityLabel="Votre nom pour la réservation" style={s.champ} value={nom} onChangeText={setNom} maxLength={60} autoCorrect={false} autoComplete="name" />
      <Text style={s.etiquette}>Votre téléphone</Text>
      <TextInput accessibilityLabel="Votre numéro de téléphone" style={s.champ} value={telephone} onChangeText={setTelephone} keyboardType="phone-pad" maxLength={20} autoCorrect={false} autoComplete="tel" placeholder="620 00 00 00" placeholderTextColor={c.secondaire} />
      <Text style={s.etiquette}>Une précision ? (facultatif)</Text>
      <TextInput accessibilityLabel="Une précision pour le restaurant, facultatif" style={[s.champ, s.champLong]} value={note} onChangeText={setNote} multiline maxLength={NOTE_RESERVATION_MAX} />
      <Text style={s.secondaire}>{note.length} / {NOTE_RESERVATION_MAX} caractères</Text>
      {erreurLocale && <Text accessibilityRole="alert" style={s.erreur}>{erreurLocale}</Text>}
      <Action titre="Continuer" agir={continuer} disabled={occupe || verrou} />
      <Action titre="Fermer" secondaire agir={() => setOuvert(false)} disabled={etat.envoiEnCours} />
    </View>}
    {ouvert && recapitulatif && creneau && <View style={s.formulaire}>
      <Text accessibilityRole="header" style={s.nom}>Vérifiez votre demande</Text>
      <Text style={s.texte}>Demande de réservation : table pour {nbPersonnes} personne{nbPersonnes > 1 ? 's' : ''}, {libelleJour(creneau.slice(0, 10))}, {libelleHeure(creneau)}, {restaurantNom}. Le restaurant doit la confirmer. Aucun paiement.</Text>
      {offre && <Text style={s.texte}>Offre : {offre.libelle}</Text>}
      {platsChoisis.length > 0 && <View style={s.carte}>
        <Text style={s.etiquette}>Vos plats à l’avance</Text>
        {platsChoisis.map(p => { const plat = reservables.find(x => x.id === p.menuItemId); const avec = plat ? libelleSupplements(plat, p.optionIds) : ''; return plat ? <Text key={p.menuItemId} style={s.texte}>{p.quantite} × {plat.nom}{avec ? ' (' + avec + ')' : ''}</Text> : null; })}
        <Text style={s.secondaire}>Total indicatif{offre ? ' avant offre' : ''} : {libellePrixGnf(totalChoixGnf(choix, reservables, supplements))}. Le restaurant confirme les prix ; vous payez sur place.</Text>
      </View>}
      {etat.envoiEnCours && <Text accessibilityLiveRegion="polite" style={s.texte}>Envoi de votre demande…</Text>}
      <Action titre="Envoyer ma demande" agir={envoyer} disabled={occupe || verrou} />
      <Action titre="Modifier" secondaire agir={() => setRecapitulatif(false)} disabled={occupe} />
    </View>}
  </View>;
}

const useSTheme = feuille(c => ({
  bloc: { gap: 12, padding: 16, borderWidth: 1, borderColor: c.bordure, borderRadius: 18, backgroundColor: c.surface },
  formulaire: { gap: 10 },
  carte: { gap: 6, padding: 12, borderWidth: 1, borderColor: c.bordure, borderRadius: 14, backgroundColor: c.surfaceAlt },
  rangee: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  choix: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: c.action, borderRadius: 22, backgroundColor: c.surface },
  choixPetit: { minWidth: 56, paddingHorizontal: 10 },
  choixActif: { backgroundColor: c.action },
  choixTexte: { fontFamily: polices.texte, fontWeight: '700', fontSize: 13, color: c.action },
  choixTexteActif: { color: c.surface },
  nombre: { fontFamily: polices.titre, fontSize: 24, color: c.encre, minWidth: 40, textAlign: 'center' },
  plats: { gap: 8, paddingVertical: 4, borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.bordure },
  platsEntete: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 },
  platsTitre: { flex: 1, fontFamily: polices.texte, fontSize: 14, fontWeight: '700', color: c.encre },
  platInfo: { flex: 1, minWidth: 0 },
  accroche: { gap: 2, padding: 12, borderRadius: 14, backgroundColor: c.actionTeinte },
  accrocheTitre: { fontFamily: polices.texte, fontSize: 12, fontWeight: '700', color: c.actionTeinteTexte },
  offres: { gap: 8 },
  offre: { minHeight: 48, paddingHorizontal: 14, paddingVertical: 8, justifyContent: 'center', gap: 2, borderWidth: 1, borderColor: c.action, borderRadius: 16, backgroundColor: c.surface },
  platBloc: { gap: 6 },
  platLigne: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  supplements: { gap: 6, paddingLeft: 12 },
  supplement: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderWidth: 1, borderColor: c.action, borderRadius: 22, backgroundColor: c.surface },
  platNom: { fontFamily: polices.texte, fontSize: 15, fontWeight: '700', color: c.encre },
  quantite: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: c.action, borderRadius: 24, backgroundColor: c.surface },
  quantiteBouton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  quantiteInactif: { opacity: 0.4 },
  quantiteNombre: { fontFamily: polices.titre, fontSize: 17, color: c.encre, minWidth: 28, textAlign: 'center' },
  champ: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: c.champBordure, borderRadius: 12, backgroundColor: c.surface, color: c.encre, fontFamily: polices.texte, fontSize: 16 },
  champLong: { minHeight: 80, textAlignVertical: 'top' },
  titre: { fontFamily: polices.titre, fontSize: 22, color: c.encre },
  nom: { fontFamily: polices.titre, fontSize: 18, color: c.encre },
  etiquette: { fontFamily: polices.texte, fontSize: 14, fontWeight: '700', color: c.encre },
  texte: { fontFamily: polices.texte, fontSize: 15, lineHeight: 23, color: c.encre },
  secondaire: { fontFamily: polices.texte, fontSize: 12, lineHeight: 19, color: c.secondaire },
  erreur: { fontFamily: polices.texte, fontSize: 13, lineHeight: 19, color: c.action, fontWeight: '700' },
}));
