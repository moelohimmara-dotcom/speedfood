"use client";

import { useEffect } from "react";

/**
 * Arrivée depuis une offre de la recherche (« /restaurants/…#plat-… ») : le menu est rendu après le saut natif vers l'ancre, qui échoue.
 * Ce composant amène le plat à l'écran une fois la page affichée et lui donne le focus (lecteur d'écran et clavier partent de là).
 */
export function DefilerVersPlat() {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!/^plat-[0-9a-f-]{36}$/.test(id)) return;
    let essais = 0;
    const tenter = () => {
      const e = document.getElementById(id);
      if (!e) { if (++essais < 20) window.setTimeout(tenter, 150); return; }
      e.scrollIntoView({ block: "center" });
      if (!e.hasAttribute("tabindex")) e.setAttribute("tabindex", "-1");
      e.focus({ preventScroll: true });
    };
    tenter();
  }, []);
  return null;
}
