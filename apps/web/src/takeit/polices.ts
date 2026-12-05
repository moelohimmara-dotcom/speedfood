import localFont from "next/font/local";

// Polices Take It (choix du 03/12/2026), auto-hébergées : fichiers variables officiels de github.com/google/fonts, allégés le 05/12/2026
// (woff2, caractères latins et français, graisses utilisées seulement : Unbounded 778 Ko -> 39 Ko, Figtree 62 Ko -> 18 Ko),
// licences OFL jointes dans app/fonts. Chargées seulement par les pages Take It (pas de préchargement ailleurs).
export const unbounded = localFont({
  src: "../app/fonts/unbounded-latin.woff2",
  variable: "--ti-police-titre",
  weight: "500 700",
  display: "swap",
});

export const figtree = localFont({
  src: "../app/fonts/figtree-latin.woff2",
  variable: "--ti-police-texte",
  weight: "400 700",
  display: "swap",
});
