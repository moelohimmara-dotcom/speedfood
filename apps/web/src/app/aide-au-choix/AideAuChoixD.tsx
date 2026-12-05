"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { aideAuChoixAction } from "@/lib/decouverte/aide-choix-actions";
import type { ResultatAideChoix } from "@/lib/decouverte/aide-choix-service";
import { zoneLaPlusProche } from "@/lib/decouverte/zone-proche";
import { BUDGET_MAX_GNF, messageAucuneProposition, momentRepas, type Priorite, type SeuilsGamme, tranchesBudget, type TrancheBudget } from "@/lib/decouverte/aide-choix";
import { Alerte } from "@/takeit/composants";
import type { OptionZone } from "./AideAuChoix";

interface Props {
  quartiers: OptionZone[];
  communes: OptionZone[];
  cuisines: OptionZone[];
  connecte: boolean;
  quartierRetenu: string | null;
  /** Seuils des gammes réglés dans la console : les tranches de budget en découlent. */
  seuils: SeuilsGamme;
  /** Recherche rouverte depuis un lien partagé (valeurs déjà vérifiées par le serveur). */
  initial: { budget: number | null; quartierId: string | null; communeId: string | null; cuisineId: string | null };
}

const gnf = (n: number) => `${n.toLocaleString("fr-FR")} GNF`;
const NB_QUESTIONS = 4;

/** Aide pour chaque tranche : ce qu'on y trouve d'habitude (texte descriptif, pas un montant). */
const AIDE_TRANCHE: Record<TrancheBudget["cle"], string> = {
  petit: "Gargotes, beignets, plats simples",
  moyen: "La plupart des plats du jour",
  large: "Grillades, poisson entier, restaurants",
};

const PRIORITES: { cle: Priorite; libelle: string; aide: string }[] = [
  { cle: "prix", libelle: "Le prix", aide: "Les adresses les moins chères d'abord" },
  { cle: "distance", libelle: "La distance", aide: "Les adresses les plus proches d'abord" },
  { cle: "note", libelle: "L'avis des clients", aide: "Les adresses les mieux notées d'abord" },
];

type Lieu = { type: "quartier"; id: string } | { type: "commune"; id: string } | { type: "gps"; latitude: number; longitude: number };
type Etape = 0 | 1 | 2 | 3 | "resultats";

/**
 * « Aide au choix » au nouveau design (lot C5e, compléments client écrans 2 et 3) : quatre questions courtes, une par écran, avec la progression
 * écrite et dessinée ; chaque réponse est une grande case (vrais boutons radio). On peut passer une question, sauf le lieu (sans lui, aucune
 * adresse proche ne peut être trouvée). Puis quelques propositions, chacune avec sa raison en clair ; le classement vient du serveur
 * (poids réglés dans la console), aucune place ne s'achète.
 */
export function AideAuChoixD({ quartiers, communes, cuisines, connecte, quartierRetenu, seuils, initial }: Props) {
  const tranches = tranchesBudget(seuils);
  const depuisLien = initial.quartierId !== null || initial.communeId !== null;
  const trancheInitiale = initial.budget === null ? null : (tranches.find((t) => initial.budget! <= t.budgetGnf) ?? tranches[tranches.length - 1]).cle;

  const [etape, setEtape] = useState<Etape>(0);
  const [tranche, setTranche] = useState<TrancheBudget["cle"] | null>(trancheInitiale);
  const [modeLieu, setModeLieu] = useState<"retenu" | "quartier" | "commune" | "gps" | null>(
    initial.quartierId ? "quartier" : initial.communeId ? "commune" : quartierRetenu ? "retenu" : null
  );
  const [quartierId, setQuartierId] = useState(initial.quartierId ?? "");
  const [communeId, setCommuneId] = useState(initial.communeId ?? "");
  const [gps, setGps] = useState<{ latitude: number; longitude: number } | null>(null);
  const [etatGps, setEtatGps] = useState<"repos" | "recherche" | "ok" | "refuse">("repos");
  const [lieuGps, setLieuGps] = useState<string | null>(null);
  const [retenir, setRetenir] = useState(false);
  const [cuisineId, setCuisineId] = useState<string | null>(initial.cuisineId);
  const [priorite, setPriorite] = useState<Priorite | null>(null);
  const [erreurEtape, setErreurEtape] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [resultat, setResultat] = useState<ResultatAideChoix | null>(null);
  const [enCours, demarrer] = useTransition();
  const titreRef = useRef<HTMLHeadingElement>(null);
  const premierRendu = useRef(true);
  const lancee = useRef(false);
  const caseGpsRef = useRef<HTMLInputElement>(null);
  const boutonGpsRef = useRef<HTMLButtonElement>(null);

  // Le montant exact d'un lien partagé vaut tant que le client garde la tranche qui le contient ; budget passé : aucun plafond.
  const montantDuLien = initial.budget !== null && tranche === trancheInitiale ? initial.budget : null;
  const budgetGnf = tranche === null ? BUDGET_MAX_GNF : (montantDuLien ?? tranches.find((t) => t.cle === tranche)!.budgetGnf);

  // À chaque écran, le titre prend le focus : le lecteur d'écran annonce la nouvelle question (pas au premier affichage de la page).
  useEffect(() => {
    if (premierRendu.current) {
      premierRendu.current = false;
      return;
    }
    titreRef.current?.focus();
  }, [etape, enCours]);

  function lieuChoisi(): Lieu | null {
    if (modeLieu === "retenu" && quartierRetenu) return { type: "quartier", id: quartierRetenu };
    if (modeLieu === "quartier" && quartierId) return { type: "quartier", id: quartierId };
    if (modeLieu === "commune" && communeId) return { type: "commune", id: communeId };
    if (modeLieu === "gps" && gps) return { type: "gps", ...gps };
    return null;
  }

  function localiser() {
    if (etatGps === "recherche") return; // aria-disabled : le bouton garde le focus, le clic est ignoré
    setErreurEtape(null);
    if (!("geolocation" in navigator)) {
      setEtatGps("refuse");
      return;
    }
    setEtatGps("recherche");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const point = { latitude: p.coords.latitude, longitude: p.coords.longitude };
        setGps(point);
        setEtatGps("ok");
        setErreurEtape(null);
        const proche = zoneLaPlusProche(point, quartiers, 5);
        setLieuGps(proche && proche.km < 1 ? proche.zone.libelle : null);
        // Le bouton « Trouver ma position » disparaît : s'il avait le focus (ou personne), le focus revient sur la case « Ma position ».
        const actif = document.activeElement;
        if (actif === boutonGpsRef.current || actif === document.body || actif === null) window.setTimeout(() => caseGpsRef.current?.focus(), 0);
      },
      () => {
        setErreurEtape(null);
        setEtatGps("refuse");
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 }
    );
  }

  function chercher({ rayonKm, prioriteChoisie = priorite }: { rayonKm?: number; prioriteChoisie?: Priorite | null } = {}) {
    const lieu = lieuChoisi();
    if (!lieu) {
      setEtape(1);
      return;
    }
    setErreur(null);
    setEtape("resultats");
    demarrer(async () => {
      const r = await aideAuChoixAction({
        budgetGnf,
        position: lieu,
        categorieId: cuisineId ?? undefined,
        rayonKm,
        retenirQuartier: retenir && lieu.type === "quartier" && modeLieu === "quartier",
        questionnaire: { priorite: prioriteChoisie, budgetLibre: tranche === null },
      });
      if (r.ok) setResultat(r.resultat);
      else {
        setResultat(null);
        setErreur(r.erreur);
      }
    });
  }

  // Un lien partagé (budget, zone, cuisine) rouvre directement les propositions, une seule fois.
  useEffect(() => {
    if (depuisLien && !lancee.current) {
      lancee.current = true;
      chercher();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lancement unique à l'ouverture
  }, []);

  function suivante() {
    if (etape === 0 && tranche === null) return setErreurEtape("Choisissez un budget, ou passez la question.");
    if (etape === 1 && !lieuChoisi()) {
      if (modeLieu === "gps" && etatGps === "refuse") return; // l'alerte en ligne le dit déjà
      if (modeLieu === "gps" && etatGps === "recherche") return setErreurEtape("Votre position est en cours de recherche : patientez un instant ou choisissez votre quartier.");
      if (modeLieu === "gps") return setErreurEtape("Appuyez sur « Trouver ma position », ou choisissez votre quartier.");
      return setErreurEtape("Choisissez où vous livrer.");
    }
    setErreurEtape(null);
    if (etape === 3) chercher();
    else if (typeof etape === "number") setEtape((etape + 1) as Etape);
  }

  function passer() {
    setErreurEtape(null);
    if (etape === 0) setTranche(null);
    if (etape === 2) setCuisineId(null);
    if (etape === 3) {
      setPriorite(null);
      chercher({ prioriteChoisie: null });
      return;
    }
    if (typeof etape === "number") setEtape((etape + 1) as Etape);
  }

  function refaire() {
    setResultat(null);
    setErreur(null);
    setErreurEtape(null);
    setEtape(0);
  }

  if (etape === "resultats") {
    return (
      <ResultatsQuestionnaire
        titreRef={titreRef}
        enCours={enCours}
        erreur={erreur}
        resultat={resultat}
        recap={recapitulatif()}
        onRefaire={refaire}
        onElargir={(km) => chercher({ rayonKm: km })}
        lienPartage={lienPartage()}
      />
    );
  }

  /** Lien partageable : budget, quartier ou commune, cuisine ; jamais la position GPS. */
  function lienPartage(): string | null {
    const lieu = lieuChoisi();
    if (!lieu || lieu.type === "gps" || typeof window === "undefined") return null;
    const u = new URL("/aide-au-choix", window.location.origin);
    if (tranche !== null) u.searchParams.set("b", String(budgetGnf)); // budget passé : pas de montant dans le lien, il reste libre
    u.searchParams.set(lieu.type === "quartier" ? "q" : "c", lieu.id);
    if (cuisineId) u.searchParams.set("k", cuisineId);
    return u.toString();
  }

  function recapitulatif(): string {
    const morceaux: string[] = [];
    const t = tranches.find((x) => x.cle === tranche);
    morceaux.push(montantDuLien !== null && montantDuLien !== t?.budgetGnf ? `Budget ${gnf(montantDuLien)}` : t ? `Budget ${t.libelle.charAt(0).toLowerCase()}${t.libelle.slice(1)}` : "Budget libre");
    const cuisine = cuisines.find((c) => c.id === cuisineId)?.libelle;
    if (cuisine) morceaux.push(cuisine.toLowerCase());
    const lieu = lieuChoisi();
    const zone =
      lieu?.type === "quartier"
        ? quartiers.find((q) => q.id === lieu.id)?.libelle
        : lieu?.type === "commune"
          ? communes.find((c) => c.id === lieu.id)?.libelle
          : lieu?.type === "gps"
            ? (lieuGps ?? "votre position")
            : null;
    if (zone) morceaux.push(`livré à ${zone}`);
    const p = PRIORITES.find((x) => x.cle === priorite);
    if (p) morceaux.push(`priorité : ${p.libelle.charAt(0).toLowerCase()}${p.libelle.slice(1)}`);
    return morceaux.join(" · ");
  }

  const numero = etape + 1;
  const idTitre = `aide-question-${etape}`;
  const idErreur = "aide-question-erreur";
  const libelleRetenu = quartiers.find((q) => q.id === quartierRetenu)?.libelle;

  return (
    <div className="sf-questionnaire">
      <div className="sf-questionnaire__progression">
        <p className="ti-petit ti-doux">
          Question {numero} sur {NB_QUESTIONS}
        </p>
        <div className="sf-barre-progression" aria-hidden="true">
          <span style={{ width: `${(numero / NB_QUESTIONS) * 100}%` }} />
        </div>
      </div>

      <form
        className="sf-questionnaire__ecran"
        onSubmit={(e) => {
          e.preventDefault();
          suivante();
        }}
        noValidate
      >
        <fieldset className="sf-questionnaire__groupe" aria-labelledby={idTitre} aria-describedby={erreurEtape ? idErreur : undefined}>
          {etape === 0 ? (
            <>
              <h2 id={idTitre} ref={titreRef} tabIndex={-1} className="ti-t2">Quel est votre budget ?</h2>
              <p className="ti-petit ti-doux">Par personne, pour le plat.</p>
              <div className="sf-cases">
                {tranches.map((t) => (
                  <CaseReponse key={t.cle} nom="budget" coche={tranche === t.cle} onChoisir={() => setTranche(t.cle)} libelle={t.libelle} aide={AIDE_TRANCHE[t.cle]} />
                ))}
              </div>
            </>
          ) : etape === 1 ? (
            <>
              <h2 id={idTitre} ref={titreRef} tabIndex={-1} className="ti-t2">Où vous livrer ?</h2>
              <p className="ti-petit ti-doux">Pour trouver les adresses proches de vous. Votre position n&apos;est ni enregistrée ni conservée.</p>
              <div className="sf-cases">
                {quartierRetenu && libelleRetenu ? (
                  <CaseReponse nom="lieu" coche={modeLieu === "retenu"} onChoisir={() => { setErreurEtape(null); setModeLieu("retenu"); }} libelle={libelleRetenu} aide="Le quartier retenu sur votre compte" />
                ) : null}
                <CaseReponse
                  nom="lieu"
                  coche={modeLieu === "gps"}
                  onChoisir={() => {
                    setErreurEtape(null);
                    setModeLieu("gps");
                  }}
                  inputRef={caseGpsRef}
                  libelle="Ma position"
                  aide={etatGps === "recherche" ? "Recherche de votre position…" : etatGps === "ok" ? (lieuGps ? `Trouvée, près de ${lieuGps}` : "Position trouvée") : "Utilise la position de votre téléphone"}
                />
                {quartiers.length > 0 ? (
                  <CaseReponse nom="lieu" coche={modeLieu === "quartier"} onChoisir={() => { setErreurEtape(null); setModeLieu("quartier"); }} libelle="Choisir un quartier" aide="Dans la liste des quartiers" />
                ) : null}
                {communes.length > 0 && (quartiers.length === 0 || modeLieu === "commune" || initial.communeId) ? (
                  <CaseReponse nom="lieu" coche={modeLieu === "commune"} onChoisir={() => { setErreurEtape(null); setModeLieu("commune"); }} libelle="Choisir une commune" aide="Dans la liste des communes" />
                ) : null}
              </div>
              {modeLieu === "gps" && etatGps !== "ok" ? (
                <div className="sf-questionnaire__gps">
                  {etatGps === "refuse" ? (
                    <p className="sf-erreur" role="alert">
                      La position n&apos;a pas pu être obtenue. Réessayez ou choisissez votre quartier.
                    </p>
                  ) : null}
                  <button ref={boutonGpsRef} type="button" className="ti-btn ti-btn--secondaire" onClick={localiser} aria-busy={etatGps === "recherche"} aria-disabled={etatGps === "recherche"}>
                    {etatGps === "refuse" ? "Réessayer" : "Trouver ma position"}
                  </button>
                </div>
              ) : null}
              <p className={modeLieu === "gps" && etatGps === "recherche" ? "ti-petit ti-doux" : "ti-masque"} role="status">
                {modeLieu !== "gps" ? "" : etatGps === "recherche" ? "Recherche de votre position…" : etatGps === "ok" ? (lieuGps ? `Position trouvée, près de ${lieuGps}.` : "Position trouvée.") : ""}
              </p>
              {modeLieu === "quartier" ? (
                <div className="ti-champ">
                  <label htmlFor="aide-quartier">Quartier</label>
                  <select id="aide-quartier" className="ti-saisie" value={quartierId} onChange={(e) => setQuartierId(e.target.value)}>
                    <option value="">Choisir…</option>
                    {[...new Set(quartiers.map((q) => q.groupe ?? ""))].map((groupe) => (
                      <optgroup key={groupe} label={groupe || "Autres"}>
                        {quartiers
                          .filter((q) => (q.groupe ?? "") === groupe)
                          .map((q) => (
                            <option key={q.id} value={q.id}>
                              {q.libelle}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </select>
                  {connecte ? (
                    <label className="sf-case-a-cocher">
                      <input type="checkbox" checked={retenir} onChange={(e) => setRetenir(e.target.checked)} />
                      Retenir ce quartier sur mon compte
                    </label>
                  ) : null}
                </div>
              ) : null}
              {modeLieu === "commune" ? (
                <div className="ti-champ">
                  <label htmlFor="aide-commune">Commune</label>
                  <select id="aide-commune" className="ti-saisie" value={communeId} onChange={(e) => setCommuneId(e.target.value)}>
                    <option value="">Choisir…</option>
                    {communes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.libelle}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </>
          ) : etape === 2 ? (
            <>
              <h2 id={idTitre} ref={titreRef} tabIndex={-1} className="ti-t2">Une envie ?</h2>
              <p className="ti-petit ti-doux">Le type de cuisine qui vous fait envie.</p>
              <div className="sf-cases sf-cases--deux">
                {cuisines.map((c) => (
                  <CaseReponse key={c.id} nom="cuisine" coche={cuisineId === c.id} onChoisir={() => setCuisineId(c.id)} libelle={c.libelle} />
                ))}
                <CaseReponse nom="cuisine" coche={cuisineId === null} onChoisir={() => setCuisineId(null)} libelle="Peu importe" />
              </div>
            </>
          ) : (
            <>
              <h2 id={idTitre} ref={titreRef} tabIndex={-1} className="ti-t2">Qu&apos;est-ce qui compte le plus ?</h2>
              <p className="ti-petit ti-doux">Ce critère pèsera plus lourd dans le classement.</p>
              <div className="sf-cases">
                {PRIORITES.map((p) => (
                  <CaseReponse key={p.cle} nom="priorite" coche={priorite === p.cle} onChoisir={() => setPriorite(p.cle)} libelle={p.libelle} aide={p.aide} />
                ))}
              </div>
            </>
          )}
        </fieldset>

        {erreurEtape ? (
          <p id={idErreur} className="sf-erreur" role="alert">
            {erreurEtape}
          </p>
        ) : null}

        <div className="sf-questionnaire__actions">
          <button type="submit" className="ti-btn ti-btn--principal ti-btn--large">
            {etape === 3 ? "Voir mes propositions" : "Question suivante"}
          </button>
          {etape === 1 ? (
            <p className="ti-petit ti-doux">Cette question ne peut pas être passée : sans lieu, aucune adresse proche ne peut être trouvée.</p>
          ) : (
            <button type="button" className="ti-btn ti-btn--secondaire" onClick={passer}>
              Passer cette question
            </button>
          )}
          {etape !== 0 ? (
            <button
              type="button"
              className="sf-lien-bouton"
              onClick={() => {
                setErreurEtape(null);
                setEtape((Number(etape) - 1) as Etape);
              }}
            >
              Question précédente
            </button>
          ) : null}
        </div>
      </form>
    </div>
  );
}

/** Une réponse : un vrai bouton radio habillé en grande case de 64 px (clavier et lecteurs d'écran inclus). */
function CaseReponse({
  nom,
  coche,
  onChoisir,
  libelle,
  aide,
  inputRef,
}: {
  nom: string;
  coche: boolean;
  onChoisir: () => void;
  libelle: string;
  aide?: string;
  inputRef?: React.Ref<HTMLInputElement>;
}) {
  return (
    <label className="sf-case-reponse">
      <input ref={inputRef} type="radio" name={nom} checked={coche} onChange={onChoisir} />
      <span className="sf-case-reponse__texte">
        <span className="sf-case-reponse__libelle">{libelle}</span>
        {aide ? <span className="sf-case-reponse__aide">{aide}</span> : null}
      </span>
    </label>
  );
}

function ResultatsQuestionnaire({
  titreRef,
  enCours,
  erreur,
  resultat,
  recap,
  onRefaire,
  onElargir,
  lienPartage,
}: {
  titreRef: React.RefObject<HTMLHeadingElement | null>;
  enCours: boolean;
  erreur: string | null;
  resultat: ResultatAideChoix | null;
  recap: string;
  onRefaire: () => void;
  onElargir: (km: number) => void;
  lienPartage: string | null;
}) {
  const [copie, setCopie] = useState(false);
  const refaire = (
    <button type="button" className="ti-btn ti-btn--secondaire" onClick={onRefaire}>
      Refaire le questionnaire
    </button>
  );
  if (enCours) {
    return (
      <section className="sf-questionnaire" aria-labelledby="aide-resultats-titre">
        <h2 id="aide-resultats-titre" ref={titreRef} tabIndex={-1} className="ti-t2">
          Recherche des meilleures adresses…
        </h2>
        <p className="ti-petit ti-doux" role="status">
          Un instant, Speedfood compare les prix, les distances et les avis.
        </p>
      </section>
    );
  }
  if (erreur || !resultat) {
    return (
      <section className="sf-questionnaire" aria-labelledby="aide-resultats-titre">
        <h2 id="aide-resultats-titre" ref={titreRef} tabIndex={-1} className="ti-t2">
          Propositions indisponibles
        </h2>
        <Alerte type="danger" titre="La recherche n'a pas abouti">
          <p>{erreur ?? "Réessayez dans un instant."}</p>
        </Alerte>
        {refaire}
      </section>
    );
  }
  const classement = new Map((resultat.classement ?? []).map((c) => [c.id, c]));
  const elargirKm = resultat.elargissement ? Math.min(50, Math.ceil(resultat.elargissement.distanceKm)) : null;
  return (
    <section className="sf-questionnaire" aria-labelledby="aide-resultats-titre">
      <div className="sf-section">
        <h2 id="aide-resultats-titre" ref={titreRef} tabIndex={-1} className="ti-t1">
          Pour vous, {momentRepas(new Date())}
        </h2>
        <p className="ti-petit ti-doux">{recap}</p>
      </div>
      {resultat.propositions.length === 0 ? (
        <div className="sf-reco-vide" role="status">
          <p className="ti-t3">Aucune proposition pour ces réponses</p>
          <p>{messageAucuneProposition(resultat.diagnostic, resultat.rayonKm)}</p>
          {resultat.elargissement && elargirKm !== null ? (
            <>
              <p>
                L&apos;adresse adaptée la plus proche est <strong>{resultat.elargissement.nom}</strong>, à {resultat.elargissement.approchee ? "environ " : ""}
                {resultat.elargissement.distanceKm.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km.
              </p>
              <button type="button" className="ti-btn ti-btn--principal" onClick={() => onElargir(elargirKm)}>
                Chercher jusqu&apos;à {elargirKm.toLocaleString("fr-FR")} km
              </button>
            </>
          ) : null}
          <Link href="/recherche" className="sf-lien-texte">
            Voir toutes les adresses
          </Link>
        </div>
      ) : (
        <ol className="sf-liste sf-reco">
          {resultat.propositions.map((p, i) => {
            const c = classement.get(p.id);
            const idNom = `aide-reco-${i}`;
            return (
              <li key={p.id} className={`sf-reco__carte${i === 0 ? " sf-reco__carte--premiere" : ""}`} aria-labelledby={idNom}>
                <p className="sf-reco__titre">{c?.titre ?? (i === 0 ? "Le mieux placé" : "Autre choix")}</p>
                <div className="sf-reco__tete">
                  <div>
                    <h3 id={idNom} className="ti-t3">
                      {p.nom}
                    </h3>
                    <p className="ti-petit ti-doux">
                      {[p.categorie, p.quartier || p.communeNom].filter(Boolean).join(", ")}
                      {p.note !== null ? ` · ${p.note.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} sur 5` : ""}
                    </p>
                  </div>
                  <p className="sf-reco__prix">
                    <span className="ti-masque">Plats </span>dès {gnf(p.prixMin)}
                  </p>
                </div>
                <p className="sf-reco__raison">{c?.raison ?? p.raisons.join(", ")}</p>
                <Link href={`/restaurants/${p.id}`} className="ti-btn ti-btn--principal">
                  Voir le menu<span className="ti-masque"> de {p.nom}</span>
                </Link>
                {i === 0 ? <p className="ti-petit ti-doux">Classement calculé par Speedfood, jamais acheté.</p> : null}
              </li>
            );
          })}
        </ol>
      )}
      {lienPartage && resultat.propositions.length > 0 ? (
        <div className="sf-questionnaire__actions">
          <a className="ti-btn ti-btn--secondaire" href={`https://wa.me/?text=${encodeURIComponent(`Des adresses pour manger : ${lienPartage}`)}`} target="_blank" rel="noopener noreferrer">
            Partager sur WhatsApp<span className="ti-masque"> (nouvel onglet)</span>
          </a>
          <button
            type="button"
            className="sf-lien-bouton"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(lienPartage);
                setCopie(true);
                window.setTimeout(() => setCopie(false), 3000);
              } catch {
                window.prompt("Copiez ce lien :", lienPartage);
              }
            }}
          >
            {copie ? "Lien copié" : "Copier le lien de ces propositions"}
          </button>
          <span className="ti-masque" role="status">{copie ? "Lien copié" : ""}</span>
        </div>
      ) : null}
      {refaire}
    </section>
  );
}
