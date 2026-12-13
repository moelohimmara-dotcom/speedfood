import { lireAvisPublics, libelleEtiquette } from "@/lib/notation/lecture-publique";
import { SEUIL_AFFICHAGE } from "@/lib/notation/regles";
import { SignalerAvis } from "@/components/notation/SignalerAvis";

function Etoiles({ note }: { note: number }) {
  return <span className="sf-etoiles" role="img" aria-label={`${note} sur 5`}>{"★".repeat(note)}<span>{"★".repeat(5 - note)}</span></span>;
}

/** Avis des clients (lot fiche complète). Rien n'est affiché sans avis. La note moyenne n'apparaît qu'à partir de 5 avis. */
export async function AvisFiche({ restaurantId }: { restaurantId: string }) {
  const { moyenne, total, avis } = await lireAvisPublics(restaurantId);
  if (total === 0 && avis.length === 0) return null;
  const resume = moyenne === null ? `Nouveau · ${total} avis (note visible dès ${SEUIL_AFFICHAGE})` : `${moyenne.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} sur 5 · ${total} avis`;
  return (
    <section className="sf-section" id="avis" aria-labelledby="sf-avis">
      <div className="sf-section__titre">
        <h2 id="sf-avis" className="ti-t2">Avis des clients</h2>
        <span className="ti-petit ti-doux">{resume}</span>
      </div>
      <ul className="sf-avis">
        {avis.map((a) => (
          <li key={a.id} className="sf-avis__item">
            <p className="sf-avis__entete"><Etoiles note={a.note} /> <b>{a.prenom}</b><span className="ti-doux"> · {new Date(a.date).toLocaleDateString("fr-FR", { dateStyle: "medium", timeZone: "Africa/Conakry" })}</span></p>
            {a.etiquettes.length > 0 && <p className="sf-avis__etiquettes">{a.etiquettes.map((e) => <span key={e} className="sf-etiquette">{libelleEtiquette(e)}</span>)}</p>}
            {a.commentaire && <p>{a.commentaire}</p>}
            {a.reponse && <p className="sf-avis__reponse"><b>Réponse du restaurant :</b> {a.reponse}</p>}
            <SignalerAvis avisId={a.id} />
          </li>
        ))}
      </ul>
    </section>
  );
}
