import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHEMIN_RETOUR_SOCIAL, fournisseursActifsDepuis, lireCodeRetourSocial, preparerVerificateur, urlConnexionSociale, versBase64Url,
} from '../src/connexion/reseaux-sociaux.ts';

const SUPA = 'https://projet.supabase.co/auth/v1';
const SITE = 'https://speedfood.dev';

test('sociaux : adresses de depart PKCE (facebook avec ses portees, retour sur la page relais du site)', () => {
  const fb = urlConnexionSociale(SUPA, SITE, 'facebook', 'DEF123');
  assert.ok(fb.startsWith(SUPA + '/authorize?provider=facebook&scopes=email%20public_profile&code_challenge=DEF123&code_challenge_method=s256&redirect_to='));
  assert.ok(fb.includes(encodeURIComponent(SITE + CHEMIN_RETOUR_SOCIAL)));
  const gg = urlConnexionSociale(SUPA, SITE, 'google', 'DEF123');
  assert.ok(gg.startsWith(SUPA + '/authorize?provider=google&code_challenge=DEF123&code_challenge_method=s256&redirect_to='));
  assert.ok(!gg.includes('scopes='));
});

test('sociaux : verificateur PKCE en base64url sans remplissage, empreinte convertie', () => {
  const octets = new Uint8Array(32).fill(255);
  const v = preparerVerificateur(octets);
  if (v === null) assert.fail('verificateur refuse a tort');
  assert.equal(v.length, 43);
  assert.ok(!/[+/=]/.test(v));
  assert.equal(versBase64Url('ab+cd/ef=='), 'ab-cd_ef');
  assert.equal(preparerVerificateur(new Uint8Array(16)), null);
});

test('sociaux : fournisseurs actifs lus des reglages ; facebook exige en plus l interrupteur de l equipe', () => {
  const reglages = { external: { google: true, facebook: true, apple: false } };
  assert.deepEqual([...fournisseursActifsDepuis(reglages, true)].sort(), ['facebook', 'google']);
  assert.deepEqual([...fournisseursActifsDepuis(reglages, false)], ['google']);
  assert.deepEqual([...fournisseursActifsDepuis({ external: {} }, true)], []);
  assert.deepEqual([...fournisseursActifsDepuis(null, true)], []);
  assert.deepEqual([...fournisseursActifsDepuis({ external: { google: 'oui' } }, true)], [], 'une valeur non booleenne ne vaut pas actif');
});

test('sociaux : code de retour lu seulement sur le retour attendu, jamais sur une erreur', () => {
  assert.equal(lireCodeRetourSocial(SITE + '/auth/application?code=CODE123', SITE), 'CODE123');
  assert.equal(lireCodeRetourSocial('speedfood://auth/application?code=CODE123', SITE), 'CODE123');
  assert.equal(lireCodeRetourSocial('speedfood-demo://auth/application?code=CODE123', SITE), 'CODE123');
  assert.equal(lireCodeRetourSocial(SITE + '/auth/application?error=access_denied&code=CODE123', SITE), null);
  assert.equal(lireCodeRetourSocial('https://exemple.com/auth/application?code=CODE123', SITE), null);
  assert.equal(lireCodeRetourSocial(SITE + '/compte?code=CODE123', SITE), null);
  assert.equal(lireCodeRetourSocial(SITE + '/auth/application', SITE), null);
  assert.equal(lireCodeRetourSocial('pas une adresse', SITE), null);
});

test('retour social : reconnu (code ou erreur), refus du fournisseur détecté, autres adresses ignorées', async () => {
  const { estRetourSocial, retourEnErreur, MESSAGE_CONNEXION_SOCIALE_PERDUE, MESSAGE_CONNEXION_SOCIALE_REFUSEE } = await import('../src/connexion/reseaux-sociaux.ts');
  assert.equal(estRetourSocial(SITE + '/auth/application?code=C1', SITE), true);
  assert.equal(estRetourSocial('speedfood://auth/application?code=C1', SITE), true);
  assert.equal(estRetourSocial('speedfood-demo://auth/application?error=access_denied', SITE), true);
  assert.equal(estRetourSocial('https://autre.example/auth/application?code=C1', SITE), false);
  assert.equal(estRetourSocial(SITE + '/restaurants', SITE), false);
  assert.equal(retourEnErreur(SITE + '/auth/application?error=access_denied&error_description=x', SITE), true);
  assert.equal(retourEnErreur('speedfood://auth/application?error=server_error', SITE), true);
  assert.equal(retourEnErreur(SITE + '/auth/application?code=C1', SITE), false);
  assert.equal(retourEnErreur(SITE + '/restaurants?error=1', SITE), false);
  assert.match(MESSAGE_CONNEXION_SOCIALE_REFUSEE, /pas été confirmée/); assert.match(MESSAGE_CONNEXION_SOCIALE_PERDUE, /Touchez de nouveau/);
});

test('abandon Google ou Facebook : onglet intégré, retour au formulaire e-mail, retour tardif encore accepté', async () => {
  const { estAbandonOnglet, messageAbandonSocial, RETOUR_APPLICATION_SOCIAL } = await import('../src/connexion/reseaux-sociaux.ts');
  assert.equal(estAbandonOnglet({ type: 'cancel' }), true);
  assert.equal(estAbandonOnglet({ type: 'dismiss' }), true);
  assert.equal(estAbandonOnglet({ type: 'success' }), false, 'un retour réussi est traité par l’écoute des liens');
  assert.equal(estAbandonOnglet(null), false);
  assert.match(messageAbandonSocial('google'), /^Connexion avec Google interrompue\. Continuez avec votre adresse e-mail/);
  assert.equal(RETOUR_APPLICATION_SOCIAL, 'speedfood://auth/application');
  const { readFileSync } = await import('node:fs');
  const compte = readFileSync(new URL('../src/connexion/CompteReel.tsx', import.meta.url), 'utf8');
  assert.match(compte, /WebBrowser\.openAuthSessionAsync\(urlConnexionSociale\(/, 'onglet intégré : la croix et le retour Android ramènent à l’appli');
  assert.doesNotMatch(compte, /Linking\.openURL\(urlConnexionSociale/, 'plus jamais le navigateur complet pour la connexion sociale');
  assert.match(compte, /if\(socialEnAttente\.current!==parcours\|\|gestion\.connectee\)return;reprendreFormulaireEmail\(\);setMessage\(messageAbandonSocial/);
  assert.match(compte, /retourEnErreur\(url,SITE_WEB\)\)\{socialEnAttente\.current=null;reprendreFormulaireEmail\(\);/);
});
