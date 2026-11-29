/**
 * Bibliothèques natives extraites à l'installation (29/11/2026) — cause du crash « SoLoaderDSONotFoundError: libreactnative.so » relevé sur 3.1.18 et 3.1.24.
 *
 * L'APK publique ne contient que les architectures de téléphone (arm64-v8a, armeabi-v7a). Rangées non compressées dans l'APK (extractNativeLibs=false),
 * elles ne sont pas copiées sur l'appareil. Sur un appareil x86_64 qui exécute l'ARM par traduction (émulateur, Chromebook), le processus est x86_64 :
 * SoLoader cherche alors `base.apk!/lib/x86_64` (absent) puis le dossier `lib/arm64` (vide) et ne trouve pas libreactnative.so : l'appli se ferme.
 * En extrayant les bibliothèques (useLegacyPackaging), `lib/arm64` est rempli, SoLoader les trouve et la traduction ARM les exécute.
 * Sans effet sur les téléphones ARM (mêmes architectures, mêmes bibliothèques) ; l'APK se télécharge un peu plus léger (bibliothèques compressées).
 */
const { withAppBuildGradle, withGradleProperties } = require('@expo/config-plugins');

module.exports = function avecExtractionBibliothequesNatives(config) {
  config = withGradleProperties(config, (c) => {
    c.modResults = c.modResults.filter((p) => !(p.type === 'property' && p.key === 'expo.useLegacyPackaging'));
    c.modResults.push({ type: 'property', key: 'expo.useLegacyPackaging', value: 'true' });
    return c;
  });
  config = withAppBuildGradle(config, (c) => {
    let s = c.modResults.contents;
    if (/^\s*useLegacyPackaging\b.*$/m.test(s)) s = s.replace(/^(\s*)useLegacyPackaging\b.*$/m, '$1useLegacyPackaging true');
    else s = s.replace(/^android\s*\{/m, 'android {\n    packagingOptions { jniLibs { useLegacyPackaging true } }');
    c.modResults.contents = s;
    return c;
  });
  return config;
};
