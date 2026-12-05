/** Chargement d'un écran du nouveau design (lot L7) : squelette sobre, annoncé une fois aux lecteurs d'écran. */
export function ChargementSpeedfood({ texte }: { texte: string }) {
  return (
    <div className="sf-section" aria-busy="true">
      <p className="ti-masque" role="status">{texte}</p>
      <div className="ti-squelette" style={{ height: 32, width: "60%" }} aria-hidden="true" />
      {[0, 1, 2].map((i) => <div key={i} className="ti-squelette sf-squelette-ligne" aria-hidden="true" />)}
    </div>
  );
}
