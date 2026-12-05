"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Icone } from "@/takeit/composants";

/** Message court (maquette D, écran 40) : un seul à la fois, 6 secondes au moins, plus tant que le doigt ou le focus est dessus. */
type Message = { id: number; texte: string; action?: { libelle: string; etiquette: string; faire: () => void } };

let courant: Message | null = null;
let compteur = 0;
const abonnes = new Set<() => void>();
const notifier = () => abonnes.forEach((f) => f());
const abonner = (f: () => void) => { abonnes.add(f); return () => { abonnes.delete(f); }; };

export function annoncer(message: Omit<Message, "id">) {
  courant = { ...message, id: ++compteur };
  notifier();
}

function retirer(id: number) {
  if (courant?.id !== id) return;
  courant = null;
  notifier();
}

export function MessageCourt() {
  const message = useSyncExternalStore(abonner, () => courant, () => null);
  const [retenu, setRetenu] = useState(false);

  useEffect(() => {
    if (!message || retenu) return;
    const minuteur = setTimeout(() => retirer(message.id), 6000);
    return () => clearTimeout(minuteur);
  }, [message, retenu]);

  return (
    <div className="sf-messages" role="status" onPointerEnter={() => setRetenu(true)} onPointerLeave={() => setRetenu(false)} onFocus={() => setRetenu(true)} onBlur={() => setRetenu(false)}>
      {message && (
        <div className="ti-toast">
          <Icone nom="ok" />
          <span className="ti-toast__texte">{message.texte}</span>
          {message.action && (
            <button type="button" className="ti-btn ti-btn--discret" aria-label={message.action.etiquette} onClick={() => { message.action?.faire(); retirer(message.id); setRetenu(false); }}>
              {message.action.libelle}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
