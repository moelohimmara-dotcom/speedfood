// Regroupe les résultats de l'audit : un défaut par (élément, couleur, fond), avec les pages concernées.
import { readFileSync } from "node:fs";
const tous = JSON.parse(readFileSync(process.argv[2], "utf8"));
const groupe = (theme, cle, champ) => {
  const g = new Map();
  for (const r of tous) if (r.theme === theme) for (const vue of [r.large, r.mobile, r.tiroir]) for (const x of vue?.[champ] ?? []) {
    const k = cle(x); if (!g.has(k)) g.set(k, { x, pages: new Set() }); g.get(k).pages.add(`${r.role}:${r.route}`);
  }
  return [...g.entries()].sort((a, b) => b[1].pages.size - a[1].pages.size);
};
const dire = (titre, liste, max, ligne) => { console.log(`\n## ${titre} : ${liste.length}`); for (const [, v] of liste.slice(0, max)) console.log(ligne(v.x), `| ${v.pages.size} p. ex. ${[...v.pages].slice(0, 2).join(" ")}`); };
console.log("pages par thème :", tous.filter((r) => r.theme === "sombre").length, "/", tous.filter((r) => r.theme === "clair").length);
for (const r of tous) { if (r.echec) console.log("ÉCHEC", r.role, r.theme, r.route, r.echec); else if (r.large.theme !== r.theme) console.log("THÈME NON APPLIQUÉ", r.role, r.theme, r.route, r.large.theme); }
const c = (x) => `${x.cible}|${x.couleur}|${x.fond}`;
dire("contrastes sombre", groupe("sombre", c, "contrastes"), 60, (x) => `${x.ratio}/${x.seuil} ${x.couleur} sur ${x.fond} ${x.cible} « ${x.texte.slice(0, 24)} »`);
dire("contrastes clair", groupe("clair", c, "contrastes"), 25, (x) => `${x.ratio}/${x.seuil} ${x.couleur} sur ${x.fond} ${x.cible} « ${x.texte.slice(0, 24)} »`);
dire("surfaces claires en sombre", groupe("sombre", (x) => `${x.cible}|${x.fond}`, "clairs"), 30, (x) => `${x.fond} ${x.cible} ${x.taille}`);
dire("champs peu visibles en sombre", groupe("sombre", (x) => `${x.cible}|${x.bordure}|${x.fond}`, "champs"), 20, (x) => `${x.ratio} ${x.bordure} sur ${x.fond} ${x.cible}`);
console.log("\n## débordements");
for (const r of tous) { if (r.theme !== "sombre") continue; const d = [r.large?.debordement && `1366:+${r.large.debordement.px} ${r.large.debordement.larges}`, r.mobile?.debordement && `390:+${r.mobile.debordement.px} ${r.mobile.debordement.larges}`, r.debordement320 > 1 && `320:+${r.debordement320}`].filter(Boolean); if (d.length) console.log(r.role, r.route, d.join(" ; ")); }
console.log("\n## erreurs");
const e = new Map(); for (const r of tous) for (const m of r.erreurs ?? []) { const k = `${r.theme} ${m}`; if (!e.has(k)) e.set(k, new Set()); e.get(k).add(`${r.role}:${r.route}`); }
for (const [m, p] of [...e].slice(0, 30)) console.log(m, "|", [...p].slice(0, 3).join(" "));
