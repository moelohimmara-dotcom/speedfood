import assert from "node:assert/strict";
import { famillesAvecPhotos } from "../../src/lib/menu/familles-photos";

const p = (nom: string, photo: string | null, prixGnf = 10000, disponible = true) => ({ nom, photo, disponible, prixGnf });
const photoDe = (liste: ReturnType<typeof famillesAvecPhotos>, cle: string) => liste.find((f) => f.cle === cle)?.photo;

// Un plat partagé (« Bouillie de fonio ») ne prive pas Fonio de sa propre photo, ni Bouillie de la sienne.
const base = famillesAvecPhotos([p("Bouillie de fonio", "mil.png"), p("Fonio sauce gombo", "fonio.png"), p("Bouillie de mil", "mil2.png")]);
assert.equal(photoDe(base, "fonio"), "fonio.png");
assert.equal(photoDe(base, "bouillie"), "mil2.png");

// Aucune photo en double entre familles.
const toutes = famillesAvecPhotos([p("Bouillie de fonio", "mil.png"), p("Attiéké poisson", "a.png"), p("Poulet braisé", "a.png"), p("Poisson braisé", "b.png")]);
const urls = toutes.map((f) => f.photo).filter(Boolean);
assert.equal(new Set(urls).size, urls.length, "une photo ne sert qu'une fois");
assert.equal(photoDe(toutes, "braise"), "b.png", "l'autre plat de la famille fournit une photo différente");

// Bouillie sans photo à elle : un potage la remplace.
const repli = famillesAvecPhotos([p("Bouillie de mil", null), p("Potage de légumes", "potage.png")]);
assert.equal(photoDe(repli, "bouillie"), "potage.png");

// Le prix « dès » est le plus bas des plats disponibles de la famille.
const dès = famillesAvecPhotos([p("Bouillie de mil", "x.png", 12000), p("Bouillie de maïs", "y.png", 8000), p("Bouillie de riz", "z.png", 3000, false)]);
assert.equal(dès.find((f) => f.cle === "bouillie")?.miniGnf, 8000);
console.log("OK    photos et prix des familles de plats");
