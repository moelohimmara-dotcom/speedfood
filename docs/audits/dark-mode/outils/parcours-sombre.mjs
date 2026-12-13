// Parcours essentiel en sombre, sur mobile, base d'essai uniquement : connexion client, panier, commande, suivi. Chaque écran est mesuré.
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [profil, fichierComptes, sortie] = process.argv.slice(2);
const BASE = "http://localhost:3001";
const ID = "5dab96d1-758d-42f7-8f31-2b0b5edc2827";
const [, email, motDePasse] = readFileSync(fichierComptes, "utf8").split(/\r?\n/).find((l) => /client \|/.test(l)).split("|").map((x) => x.trim());
const balayage = /const balayage = String\.raw`([\s\S]*?)`;/.exec(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "audit-sombre.mjs"), "utf8"))[1];

const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--remote-debugging-port=9336", `--user-data-dir=${profil}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let cible;
for (let i = 0; i < 40 && !cible; i++) { try { cible = (await (await fetch("http://127.0.0.1:9336/json/list")).json()).find((t) => t.type === "page"); } catch {} if (!cible) await pause(500); }
const ws = new WebSocket(cible.webSocketDebuggerUrl); await new Promise((ok) => (ws.onopen = ok));
let n = 0; const att = new Map(); const erreurs = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) att.get(d.id)?.(d.result); else if (d.method === "Runtime.exceptionThrown") erreurs.push((d.params.exceptionDetails.exception?.description ?? "").slice(0, 160)); };
const s = (method, params = {}) => new Promise((ok) => { const id = ++n; att.set(id, ok); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (e) => (await s("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result.value;
const aller = async (c) => { await s("Page.navigate", { url: BASE + c }); await pause(2500); };
await s("Page.enable"); await s("Runtime.enable");
await s("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
await s("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });

let ko = 0;
const mesurer = async (etape) => {
  const r = await ev(balayage);
  const problemes = r.contrastes.length + (r.debordement ? 1 : 0);
  if (problemes || r.theme !== "sombre") ko++;
  console.log(`${etape} : thème ${r.theme}, ${r.contrastes.length} contraste(s), débordement ${r.debordement ? r.debordement.px : 0}`);
  for (const c of r.contrastes) console.log("   ", c.ratio, c.cible, c.texte);
  if (sortie) { const { data } = await s("Page.captureScreenshot", { format: "jpeg", quality: 60 }); writeFileSync(join(sortie, `parcours-${etape}.jpg`), Buffer.from(data, "base64")); }
};
const saisir = (n, v) => ev(`(()=>{const e=document.querySelector('input[name=${n}]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(v)});e.dispatchEvent(new Event('input',{bubbles:true}))})()`);

await aller("/connexion?role=client"); await saisir("email", email); await saisir("mot_de_passe", motDePasse);
await ev("document.querySelector('input[name=mot_de_passe]').form.requestSubmit()"); await pause(4000);
await aller(`/restaurants/${ID}`);
await ev(`(async()=>{const w=()=>new Promise(r=>setTimeout(r,800)); [...document.querySelectorAll('button')].find(b=>/^Ajouter .* au panier$/.test(b.getAttribute('aria-label')||'')).click(); await w(); [...document.querySelectorAll('button')].find(b=>/^Ajouter, /.test(b.getAttribute('aria-label')||b.innerText))?.click(); await w(); return 1})()`);
await mesurer("fiche");
await aller("/panier"); await mesurer("panier");
await aller("/commande"); await mesurer("commande");
await ev("document.querySelector('input[name=consentement]').click()"); await pause(500);
await ev("[...document.querySelectorAll('button[type=submit]')].find(b=>/Confirmer la commande/.test(b.innerText)).click()"); await pause(9000);
await mesurer("suivi");
const fin = await ev("({chemin: location.pathname, reference: document.body.innerText.match(/SF-[A-Z0-9]{5}/)?.[0] ?? null})");
console.log("arrivée", fin.chemin, fin.reference, "erreurs", erreurs.length);
erreurs.forEach((e) => console.log("   ", e));
ws.close(); edge.kill();
process.exit(ko || erreurs.length || !fin.reference ? 1 : 0);
