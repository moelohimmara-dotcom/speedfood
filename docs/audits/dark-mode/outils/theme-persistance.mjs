// Comportement du choix de thème dans un vrai navigateur : première ouverture, appareil, choix gardé, navigation, premier rendu.
import { spawn } from "node:child_process";
const BASE = "http://localhost:3001";
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--remote-debugging-port=9334", `--user-data-dir=${process.argv[2]}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let cible;
for (let i = 0; i < 40 && !cible; i++) { try { cible = (await (await fetch("http://127.0.0.1:9334/json/list")).json()).find((t) => t.type === "page"); } catch {} if (!cible) await pause(500); }
const ws = new WebSocket(cible.webSocketDebuggerUrl); await new Promise((ok) => (ws.onopen = ok));
let n = 0; const att = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) att.get(d.id)?.(d.result); };
const s = (method, params = {}) => new Promise((ok) => { const id = ++n; att.set(id, ok); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (e) => (await s("Runtime.evaluate", { expression: e, returnByValue: true })).result.value;
const appareil = (v) => s("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: v }] });
const aller = async (c) => { await s("Page.navigate", { url: BASE + c }); await pause(2000); };
let ko = 0;
const verifier = (nom, obtenu, attendu) => { const ok = obtenu === attendu; if (!ok) ko++; console.log(ok ? "OK   " : "ÉCHEC", nom, "→", obtenu); };
const theme = () => ev("document.documentElement.dataset.theme");
await s("Page.enable"); await s("Runtime.enable");
// Note le thème au premier élément du corps : il doit déjà être posé (pas d'éclair clair).
await s("Page.addScriptToEvaluateOnNewDocument", { source: "new MutationObserver((_, o) => { if (document.body) { window.__premier = document.documentElement.dataset.theme; o.disconnect(); } }).observe(document, { childList: true, subtree: true });" });

await appareil("light"); await aller("/"); verifier("première ouverture, appareil clair", await theme(), "clair");
await appareil("dark"); await pause(800); verifier("l'appareil passe en sombre pendant la visite", await theme(), "sombre");
await aller("/"); verifier("première ouverture, appareil sombre", await theme(), "sombre"); verifier("thème déjà posé au premier rendu", await ev("window.__premier"), "sombre");
await ev("localStorage.setItem('speedfood-theme','clair')"); await aller("/restaurants"); verifier("choix clair gardé malgré l'appareil sombre", await theme(), "clair");
await appareil("light"); await ev("localStorage.setItem('speedfood-theme','sombre')"); await aller("/aide"); verifier("choix sombre gardé malgré l'appareil clair", await theme(), "sombre"); verifier("sans éclair avec un choix gardé", await ev("window.__premier"), "sombre");
await s("Page.reload"); await pause(2000); verifier("après actualisation", await theme(), "sombre");
await aller("/parametres/apparence"); verifier("réglage affiché = réglage gardé", await ev("document.querySelector('input[name=theme]:checked')?.value"), "sombre");
await ev("document.querySelector('input[value=clair]').click()"); await pause(400); verifier("choix appliqué tout de suite", await theme(), "clair"); verifier("choix enregistré", await ev("localStorage.getItem('speedfood-theme')"), "clair");
await ev("localStorage.setItem('speedfood-theme','valeur-abimee')"); await appareil("dark"); await aller("/"); verifier("réglage abîmé : on suit l'appareil", await theme(), "sombre");
ws.close(); edge.kill();
console.log(ko ? `${ko} échec(s)` : "persistance : tout passe");
process.exit(ko ? 1 : 0);
