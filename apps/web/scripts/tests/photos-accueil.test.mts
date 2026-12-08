import assert from "node:assert/strict";
import { photoDePlat, photosDeCategories, vraiePhoto } from "../../src/lib/site/photos-accueil";

const plat = (prix: number, photoUrl: string | null, disponible = true, nom = "Riz gras") => ({ nom, prix, photoUrl, disponible });
const ia = "https://x/demo/photos/ia/lot3/riz.png";
const a = "https://x/demo/photos/a.jpg";
const b = "https://x/demo/photos/b.jpg";
assert.equal(vraiePhoto(ia), null, "image générée écartée");
assert.equal(photoDePlat([plat(5000, a), plat(9000, b), plat(99000, ia)]), b, "vraie photo du plat le plus cher");
assert.equal(photoDePlat([plat(9000, b, false), plat(5000, a)]), a, "plat indisponible écarté");
assert.equal(photoDePlat([plat(1000, null)]), null);
assert.equal(photoDePlat([plat(90000, b, true, "Vin rouge"), plat(5000, a)]), a, "une boisson ne représente pas une adresse");
assert.equal(photoDePlat([plat(90000, b, true, "Daiquiri"), plat(5000, a)]), a, "un cocktail non plus");
const photos = photosDeCategories(
  ["cuisine-guineenne", "grillades"],
  [{ id: "1", categorie: "Riz & sauces" }, { id: "2", categorie: "Grillades" }],
  new Map([["1", [plat(9000, b)]], ["2", [plat(9000, b), plat(5000, a)]]]),
);
assert.deepEqual([...photos.values()], [b, a], "jamais la même photo deux fois");
console.log("OK    photos de l'accueil");
