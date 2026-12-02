import assert from "node:assert/strict";
import { accentValide, lireChoixTheme, modeValide, themeEffectif } from "../../src/lib/site/theme";

assert.equal(modeValide("sombre"), "sombre");
assert.equal(modeValide("nimporte"), "systeme", "mode inconnu = système");
assert.equal(accentValide("ocean"), "ocean");
assert.equal(accentValide("#123456"), "", "accent libre refusé : palette fermée");
assert.equal(themeEffectif({ mode: "clair", accent: "" }, true), "clair");
assert.equal(themeEffectif({ mode: "sombre", accent: "" }, false), "sombre");
assert.equal(themeEffectif({ mode: "systeme", accent: "" }, true), "sombre", "système suit l'appareil");
assert.equal(themeEffectif({ mode: "systeme", accent: "" }, false), "clair");
assert.equal(themeEffectif({ mode: "personnalise", accent: "ocean" }, true), "clair", "personnalisé reste clair, seul l'accent change");
const stockage = { getItem: (cle: string) => (cle === "speedfood-theme" ? "personnalise" : "foret") };
assert.deepEqual(lireChoixTheme(stockage), { mode: "personnalise", accent: "foret" });
assert.deepEqual(lireChoixTheme({ getItem: () => { throw new Error("refusé"); } }), { mode: "systeme", accent: "" }, "stockage refusé = défaut système");
console.log("theme.test.mts : contrôles réussis");
