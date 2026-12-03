"use client";
import { useState } from "react";
import { Bouton } from "@/takeit/composants";
import { Toast } from "@/takeit/console";
import { Dialogue } from "@/takeit/console-client";

// Démonstration de la fenêtre de confirmation et du message bref qui suit l'action.
export function DemoDialogue() {
  const [ouvert, setOuvert] = useState(false);
  const [fait, setFait] = useState(false);
  return (
    <div style={{ display: "grid", gap: 12, justifyItems: "start" }}>
      <Bouton variante="danger" icone="cadenas" onClick={() => { setFait(false); setOuvert(true); }}>Suspendre l’établissement</Bouton>
      <Dialogue ouvert={ouvert} titre="Suspendre la Pharmacie de l’Avenue ?" confirmer="Suspendre" variante="danger"
        onFermer={() => setOuvert(false)} onConfirmer={() => { setOuvert(false); setFait(true); }}>
        Ses articles ne seront plus visibles. Le commerçant est prévenu par message et peut faire appel.
      </Dialogue>
      {fait && <Toast action={<Bouton variante="discret" compact onClick={() => setFait(false)}>Annuler</Bouton>}>Établissement suspendu.</Toast>}
    </div>
  );
}
