// Audit du thème sombre : pilote Edge (CDP) sur le site d'essai local. Aucune dépendance.
// Usage : node audit-sombre.mjs <dossier de sortie> <fichier des comptes d'essai>
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [sortie, fichierComptes] = process.argv.slice(2);
const BASE = "http://localhost:3001";
mkdirSync(join(sortie, "captures"), { recursive: true });
const comptes = Object.fromEntries(readFileSync(fichierComptes, "utf8").split(/\r?\n/).filter((l) => l.includes("|")).map((l) => { const [r, e, m] = l.split("|").map((x) => x.trim()); return [r.replace(/^\d+-/, ""), { e, m }]; }));

const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--remote-debugging-port=9333", `--user-data-dir=${join(sortie, "profil")}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
for (let i = 0; i < 40 && !ws; i++) {
  try { const v = await (await fetch("http://127.0.0.1:9333/json/version")).json(); ws = new WebSocket(v.webSocketDebuggerUrl); } catch { await pause(500); }
}
await new Promise((ok) => (ws.onopen = ok));
let n = 0; const attentes = new Map(); const ecouteurs = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { const a = attentes.get(d.id); attentes.delete(d.id); d.error ? a[1](new Error(d.error.message)) : a[0](d.result); } else for (const f of ecouteurs) f(d); };
const envoyer = (method, params = {}, sessionId) => new Promise((ok, ko) => { const id = ++n; attentes.set(id, [ok, ko]); ws.send(JSON.stringify({ id, method, params, sessionId })); });

const balayage = String.raw`(() => {
  const lire = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v[3] ?? 1]; }
    const s = c.match(/color\(srgb ([^)]+)\)/); if (s) { const v = s[1].split(/[ \/]+/).filter(Boolean).map(Number); return [v[0]*255, v[1]*255, v[2]*255, v[3] ?? 1]; } return null; };
  const lum = (c) => { const [r,g,b] = c.map((x) => { x /= 255; return x <= .03928 ? x/12.92 : ((x+.055)/1.055)**2.4; }); return .2126*r+.7152*g+.0722*b; };
  const melange = (h, b) => [0,1,2].map((i) => h[i]*h[3] + b[i]*(1-h[3]));
  const fond = (el) => { const couches = []; let image = false; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); const c = lire(s.backgroundColor);
      if (s.backgroundImage !== 'none' && !(c && c[3] === 1 && e !== el)) image = true; if (e.tagName === 'IMG') image = true;
      if (c && c[3] > 0) { couches.push(c); if (c[3] === 1) break; } }
    let f = [255,255,255]; for (let i = couches.length-1; i >= 0; i--) f = melange(couches[i], f); return { f, image }; };
  const nom = (e) => { let s = e.tagName.toLowerCase(); const c = [...e.classList].slice(0,2).join('.'); if (c) s += '.' + c; else if (e.parentElement?.classList.length) s = e.parentElement.tagName.toLowerCase() + '.' + e.parentElement.classList[0] + '>' + s; return s; };
  const visible = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && !e.closest('.sr-only,[aria-hidden="true"],nextjs-portal'); };
  const rgb = (c) => '#' + c.slice(0,3).map((x) => Math.round(x).toString(16).padStart(2,'0')).join('');
  const contrastes = [], clairs = [], champs = [];
  for (const e of document.querySelectorAll('body *')) {
    if (!visible(e)) continue;
    const s = getComputedStyle(e);
    const texte = [...e.childNodes].filter((x) => x.nodeType === 3).map((x) => x.textContent.trim()).join(' ').trim();
    const saisie = e.matches('input:not([type=hidden]):not([type=radio]):not([type=checkbox]),textarea,select');
    const contenu = texte || (saisie ? (e.value || e.placeholder || '') : '');
    if (contenu && !e.matches(':disabled') && !e.closest('[disabled],[aria-disabled="true"]')) {
      const c = lire(!texte && saisie && !e.value ? getComputedStyle(e, '::placeholder').color : s.color);
      const { f, image } = fond(e);
      if (c && !image) { const t = melange(c, f); const a = lum(t), b = lum(f); const ratio = (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
        const px = parseFloat(s.fontSize); const grand = px >= 24 || (px >= 18.66 && +s.fontWeight >= 700); const seuil = grand ? 3 : 4.5;
        if (ratio < seuil - .05) contrastes.push({ cible: nom(e), texte: contenu.slice(0,40), ratio: +ratio.toFixed(2), seuil, couleur: rgb(t), fond: rgb(f) }); }
    }
    if (saisie) { const bord = lire(s.borderTopColor); const dehors = fond(e.parentElement).f; const dedans = fond(e).f;
      if (bord && parseFloat(s.borderTopWidth) > 0) { const a = lum(melange(bord, dehors)); const r1 = (x) => (Math.max(a,x)+.05)/(Math.min(a,x)+.05); const r = r1(lum(dehors));
        const rf = (Math.max(lum(dedans),lum(dehors))+.05)/(Math.min(lum(dedans),lum(dehors))+.05);
        if (r < 3 && rf < 3) champs.push({ cible: nom(e), ratio: +r.toFixed(2), bordure: rgb(melange(bord, dehors)), fond: rgb(dehors) }); } }
    const fc = lire(s.backgroundColor); const r = e.getBoundingClientRect();
    if (fc && fc[3] > .9 && lum(fc) > .6 && r.width * r.height > 1500) clairs.push({ cible: nom(e), fond: rgb(fc), taille: Math.round(r.width) + 'x' + Math.round(r.height) });
  }
  const trop = document.documentElement.scrollWidth - innerWidth;
  const larges = trop > 1 ? [...document.querySelectorAll('body *')].filter((e) => visible(e) && e.getBoundingClientRect().right > innerWidth + 1).slice(0,4).map(nom) : [];
  return { theme: document.documentElement.dataset.theme, titre: document.querySelector('h1')?.innerText.slice(0,60) ?? '', chemin: location.pathname, contrastes, clairs, champs, debordement: trop > 1 ? { px: trop, larges } : null,
    liens: [...new Set([...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute('href').split('#')[0]))] };
})()`;

async function ouvrir(theme) {
  const { browserContextId } = await envoyer("Target.createBrowserContext");
  const { targetId } = await envoyer("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await envoyer("Target.attachToTarget", { targetId, flatten: true });
  const s = (m, p) => envoyer(m, p, sessionId);
  const erreurs = [];
  ecouteurs.push((d) => {
    if (d.sessionId !== sessionId) return;
    if (d.method === "Runtime.exceptionThrown") erreurs.push("exception " + (d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text).slice(0, 160));
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") erreurs.push("console " + d.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 160));
    if (d.method === "Network.responseReceived" && d.params.response.status >= 400) erreurs.push(`http ${d.params.response.status} ${d.params.response.url.replace(BASE, "").slice(0, 100)}`);
  });
  await s("Page.enable"); await s("Runtime.enable"); await s("Network.enable");
  await s("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme === "sombre" ? "dark" : "light" }, { name: "prefers-reduced-motion", value: "reduce" }] });
  await s("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.setItem('speedfood-theme','${theme}')}catch(e){}` });
  const evaluer = async (e) => (await s("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result.value;
  const taille = (w, h) => s("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 });
  const aller = async (chemin) => {
    erreurs.length = 0;
    await s("Page.navigate", { url: BASE + chemin });
    for (let i = 0; i < 60; i++) { await pause(250); if (await evaluer("document.readyState==='complete' && !document.querySelector('[aria-busy=true]')").catch(() => false)) break; }
    await pause(900);
  };
  const fermer = () => envoyer("Target.disposeBrowserContext", { browserContextId });
  return { s, evaluer, taille, aller, erreurs, fermer };
}

async function connecter(p, role) {
  const c = comptes[role];
  const adresse = role === "equipe" ? "/connexion?suite=/system" : role === "livreur" ? "/connexion?suite=/livreur" : `/connexion?role=${role}`;
  await p.aller(adresse);
  await p.evaluer(`(()=>{const pose=(n,v)=>{const e=document.querySelector('input[name='+n+']');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}))};pose('email',${JSON.stringify(c.e)});pose('mot_de_passe',${JSON.stringify(c.m)});document.querySelector('input[name=mot_de_passe]').form.requestSubmit()})()`);
  for (let i = 0; i < 40; i++) { await pause(500); const ch = await p.evaluer("location.pathname").catch(() => "/connexion"); if (!ch.startsWith("/connexion")) return ch; }
  return null;
}

const ID = "5dab96d1-758d-42f7-8f31-2b0b5edc2827";
const departs = {
  visiteur: ["/", "/restaurants", "/recherche?q=Poulet", "/aide-au-choix", `/restaurants/${ID}`, `/restaurants/${ID}/reserver`, `/restaurants/${ID}/alternatives`, "/panier", "/commande", "/suivi", "/quartiers", "/acces", "/connexion?role=client", "/connexion?role=restaurateur", "/connexion?suite=/livreur", "/connexion?suite=/system", "/connexion/oubli", "/entrer", "/inscription", "/a-propos", "/aide", "/comment-ca-marche", "/conditions", "/confidentialite", "/credits-photos", "/devenir-partenaire", "/restaurateurs", "/installer", "/parametres/apparence", "/page-inexistante"],
  client: ["/compte", "/compte/commandes", "/compte/favoris", "/compte/adresses", "/compte/avis", "/compte/preferences", "/compte/reservations", "/compte/securite", "/panier", "/commande", "/"],
  restaurateur: ["/restaurant", "/restaurant/commandes", "/restaurant/menu", "/restaurant/menu-du-jour", "/restaurant/salle", "/restaurant/salle/saisie", "/restaurant/avis", "/restaurant/profil", "/restaurant/profil/zones", "/restaurant/profil/livreurs", "/restaurant/profil/page-publique", "/restaurant/affiche", "/restaurant/tables", "/restaurant/reservations", "/restaurant/positionnement", "/restaurant/documents", "/restaurant/ouverture"],
  livreur: ["/livreur"],
  equipe: ["/system", "/system/commandes", "/system/etablissements", "/system/finances", "/system/paiements", "/system/livraisons", "/system/livraisons/livreurs", "/system/livraisons/incidents", "/system/livraisons/paie", "/system/catalogue", "/system/catalogue/restaurants", "/system/catalogue/menus", "/system/catalogue/geographie", "/system/catalogue/taxonomie", "/system/catalogue/releve-prix", "/system/catalogue/referencements", "/system/catalogue/partenariats", "/system/catalogue/liste-attente", "/system/catalogue/couverture", "/system/catalogue/mises-en-avant", "/system/contenu", "/system/contenu/pages", "/system/contenu/textes", "/system/contenu/medias", "/system/contenu/bannieres", "/system/design", "/system/parametres", "/system/parametres/livraison", "/system/parametres/paiement", "/system/parametres/reservation", "/system/parametres/classement", "/system/parametres/aide-choix", "/system/parametres/demonstration", "/system/acces", "/system/acces/comptes", "/system/acces/roles", "/system/acces/paliers", "/system/acces/numeros", "/system/acces/doublons", "/system/audit", "/system/avis", "/system/contacts", "/system/campagnes", "/system/aide-choix", "/system/menus-confirmation", "/system/mises-a-jour", "/system/quarts", "/system/repartition", "/system/scores-qualite", "/system/supervision", "/system/recherche-suggestions"],
};
const motifs = [/^\/categorie\/[^/?]+$/, /^\/quartiers\/[^/?]+$/, /^\/p\/[^/?]+$/, /^\/compte\/reservations\/[^/?]+$/, /^\/system\/commandes\/[^/?]+$/, /^\/system\/catalogue\/restaurants\/[^/?]+$/, /^\/system\/catalogue\/releve-prix\/[^/?]+$/, /^\/system\/contenu\/pages\/[^/?]+$/];

const resultats = [];
for (const [role, routes] of Object.entries(departs)) {
  for (const theme of ["sombre", "clair"]) {
    const p = await ouvrir(theme);
    await p.taille(1366, 768);
    if (role !== "visiteur") { const arrivee = await connecter(p, role); if (!arrivee) { resultats.push({ role, theme, route: "(connexion)", echec: "connexion impossible" }); await p.fermer(); continue; } }
    const file = [...routes]; const pris = new Set();
    for (let i = 0; i < file.length; i++) {
      const route = file[i];
      try {
        await p.taille(1366, 768); await p.aller(route);
        const large = await p.evaluer(balayage);
        const r = { role, theme, route, large, erreurs: [...new Set(p.erreurs)] };
        for (const h of large.liens) { const k = motifs.findIndex((m) => m.test(h)); if (k >= 0 && !pris.has(k)) { pris.add(k); file.push(h); } }
        delete large.liens;
        const fichier = `${theme}-${role}-${route.replace(/[^a-z0-9]+/gi, "_").slice(0, 60)}`;
        const image = async (suffixe) => { const { data } = await p.s("Page.captureScreenshot", { format: "jpeg", quality: 55 }); writeFileSync(join(sortie, "captures", `${fichier}${suffixe}.jpg`), Buffer.from(data, "base64")); };
        await image("-1366");
        if (theme === "sombre") {
          await p.taille(390, 844); await pause(600); r.mobile = await p.evaluer(balayage); delete r.mobile.liens; await image("-390");
          if (i === 0 && (await p.evaluer("(()=>{const b=document.querySelector('.ad-bouton-menu'); if(!b) return false; b.click(); return true})()"))) { await pause(700); r.tiroir = await p.evaluer(balayage); delete r.tiroir.liens; await image("-tiroir"); }
          await p.taille(320, 568); await pause(400); r.debordement320 = await p.evaluer("document.documentElement.scrollWidth - innerWidth");
        }
        resultats.push(r);
      } catch (e) { resultats.push({ role, theme, route, echec: String(e.message).slice(0, 160) }); }
    }
    await p.fermer();
    writeFileSync(join(sortie, "resultats.json"), JSON.stringify(resultats));
    console.log(role, theme, "pages", file.length);
  }
}
writeFileSync(join(sortie, "resultats.json"), JSON.stringify(resultats));
ws.close(); edge.kill();
console.log("terminé", resultats.length);
