// Débordements aux largeurs restantes et indicateur de focus au clavier, en sombre, pages publiques.
import { spawn } from "node:child_process";
const BASE = "http://localhost:3001";
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--remote-debugging-port=9335", `--user-data-dir=${process.argv[2]}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let cible;
for (let i = 0; i < 40 && !cible; i++) { try { cible = (await (await fetch("http://127.0.0.1:9335/json/list")).json()).find((t) => t.type === "page"); } catch {} if (!cible) await pause(500); }
const ws = new WebSocket(cible.webSocketDebuggerUrl); await new Promise((ok) => (ws.onopen = ok));
let n = 0; const att = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) att.get(d.id)?.(d.result); };
const s = (method, params = {}) => new Promise((ok) => { const id = ++n; att.set(id, ok); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (e) => (await s("Runtime.evaluate", { expression: e, returnByValue: true })).result.value;
await s("Page.enable"); await s("Runtime.enable");
await s("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
const routes = ["/", "/restaurants", "/recherche?q=Poulet", "/aide-au-choix", "/restaurants/5dab96d1-758d-42f7-8f31-2b0b5edc2827", "/restaurants/5dab96d1-758d-42f7-8f31-2b0b5edc2827/reserver", "/panier", "/commande", "/suivi", "/quartiers", "/acces", "/connexion?role=client", "/entrer", "/inscription", "/a-propos", "/aide", "/comment-ca-marche", "/devenir-partenaire", "/parametres/apparence"];
const debords = []; let vues = 0;
for (const c of routes) {
  await s("Page.navigate", { url: BASE + c }); await pause(1800);
  for (const [w, h] of [[375, 812], [430, 932], [768, 1024], [1920, 1080], [2560, 1440]]) {
    await s("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 }); await pause(250); vues++;
    const x = await ev("document.documentElement.scrollWidth - innerWidth"); if (x > 1) debords.push(`${c} à ${w} : +${x}px`);
  }
}
console.log(`largeurs : ${vues} vues, ${debords.length} débordement(s)`); debords.forEach((d) => console.log(d));
await s("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
const sans = new Set(); let arrets = 0;
for (const c of routes) {
  await s("Page.navigate", { url: BASE + c }); await pause(1800);
  for (let i = 0; i < 15; i++) {
    for (const type of ["keyDown", "keyUp"]) await s("Input.dispatchKeyEvent", { type, key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await pause(80);
    const r = await ev(`(()=>{const e=document.activeElement; if(!e||e===document.body) return null; const vu=(x)=>{const s=getComputedStyle(x); return (s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0)||s.boxShadow!=='none'}; return { ok: vu(e)||vu(e.parentElement), nom: e.tagName.toLowerCase()+'.'+[...e.classList].join('.') }})()`);
    if (!r) continue; arrets++; if (!r.ok) sans.add(`${r.nom} (${c})`);
  }
}
console.log(`focus : ${arrets} arrêts au clavier, ${sans.size} sans indicateur`); [...sans].slice(0, 15).forEach((d) => console.log(d));
ws.close(); edge.kill();
