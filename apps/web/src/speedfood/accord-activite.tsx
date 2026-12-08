"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { accepterActiviteAction } from "@/lib/suivi/actions";

const CLE = "sf_accord_plus_tard";
const SEPT_JOURS = 7 * 86_400_000;

/** Demande d'accord au client connecté qui n'a jamais répondu. « Plus tard » ne vaut ni oui ni non : la question revient dans 7 jours. */
export function AccordActivite() {
  const fenetre = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (Date.now() - Number(localStorage.getItem(CLE) ?? 0) < SEPT_JOURS || sessionStorage.getItem(CLE)) return;
    let actif = true;
    fetch("/api/activite")
      .then((r) => r.json())
      .then(({ demander }: { demander: boolean | null }) => {
        if (!actif) return;
        if (demander === false) sessionStorage.setItem(CLE, "1");
        if (demander) fenetre.current?.showModal();
      })
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, []);

  const plusTard = () => localStorage.setItem(CLE, String(Date.now()));

  return (
    <dialog ref={fenetre} className="sf-fenetre" aria-labelledby="sf-accord" onCancel={plusTard}>
      <div className="sf-fenetre__tete">
        <h2 id="sf-accord" className="ti-t3">Des propositions à votre goût et à votre budget ?</h2>
      </div>
      <p className="sf-fenetre__desc">
        Speedfood peut apprendre de ce que vous consultez et cherchez : plats, budget, heure, quartier choisi. Gardé 90 jours. Vous changez d&apos;avis quand vous voulez.
      </p>
      <div className="sf-accord__choix">
        <button type="button" className="ti-btn ti-btn--secondaire" onClick={() => { fenetre.current?.close(); void accepterActiviteAction(); }}>Activer</button>
        <button type="button" className="ti-btn ti-btn--secondaire" onClick={() => { plusTard(); fenetre.current?.close(); }}>Plus tard</button>
      </div>
      <p className="sf-fenetre__desc"><Link href="/confidentialite#conf-suggestions" onClick={() => fenetre.current?.close()}>Quelles données ?</Link></p>
    </dialog>
  );
}
