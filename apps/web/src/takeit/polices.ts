import localFont from "next/font/local";

// Polices Take It (choix du 03/12/2026), auto-hébergées comme les précédentes : fichiers variables officiels de github.com/google/fonts,
// licences OFL jointes dans app/fonts. Chargées seulement par les pages Take It (pas de préchargement ailleurs).
export const unbounded = localFont({
  src: "../app/fonts/unbounded.ttf",
  variable: "--ti-police-titre",
  weight: "200 900",
  display: "swap",
});

export const figtree = localFont({
  src: "../app/fonts/figtree.ttf",
  variable: "--ti-police-texte",
  weight: "300 900",
  display: "swap",
});
