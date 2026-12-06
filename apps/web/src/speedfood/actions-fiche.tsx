"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import Heart from "lucide-react/icons/heart";
import Share2 from "lucide-react/icons/share-2";
import { basculerFavoriAction, etatFavoriAction } from "@/lib/client/actions-espace";
import { lienWhatsApp } from "@/lib/partage/liens";

/** Cœur et partage posés sur la photo. Le favori se lit après l'affichage (la fiche est mise en cache, identique pour tous). */
export function ActionsFiche({ restaurantId, texte, url }: { restaurantId: string; texte: string; url: string }) {
  const [etat, setEtat] = useState<{ connecte: boolean; favori: boolean } | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [, demarrer] = useTransition();

  useEffect(() => {
    let actif = true;
    etatFavoriAction(restaurantId).then((e) => actif && setEtat(e)).catch(() => actif && setEtat({ connecte: false, favori: false }));
    return () => { actif = false; };
  }, [restaurantId]);

  function basculer() {
    setMessage(null);
    demarrer(async () => {
      const r = await basculerFavoriAction(restaurantId);
      if (r.ok) setEtat({ connecte: true, favori: r.favori });
      else setMessage(r.message);
    });
  }

  async function copier() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Lien copié");
    } catch {
      setMessage("Copie impossible");
    }
    setOuvert(false);
  }

  const favori = etat?.favori ?? false;
  return (
    <div className="sf-fiche-haut__actions">
      {etat && (etat.connecte ? (
        <button type="button" className="sf-icone-lien" aria-pressed={favori} aria-label={favori ? "Retirer des favoris" : "Ajouter aux favoris"} onClick={basculer}>
          <Heart size={24} aria-hidden="true" fill={favori ? "currentColor" : "none"} />
        </button>
      ) : (
        <Link href={`/entrer?suite=${encodeURIComponent(`/restaurants/${restaurantId}`)}`} className="sf-icone-lien" aria-label="Se connecter pour enregistrer ce restaurant">
          <Heart size={24} aria-hidden="true" />
        </Link>
      ))}
      <button type="button" className="sf-icone-lien" aria-expanded={ouvert} aria-label="Partager" onClick={() => setOuvert(!ouvert)}>
        <Share2 size={24} aria-hidden="true" />
      </button>
      {ouvert && (
        <div className="sf-fiche-haut__menu">
          <a href={lienWhatsApp(texte)} target="_blank" rel="noopener noreferrer" onClick={() => setOuvert(false)}>Partager sur WhatsApp<span className="sr-only"> (nouvel onglet)</span></a>
          <button type="button" onClick={copier}>Copier le lien</button>
        </div>
      )}
      <p role="status" className="sf-fiche-haut__message">{message}</p>
    </div>
  );
}
