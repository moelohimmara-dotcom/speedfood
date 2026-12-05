"use client";

import { useActionState, useState, useTransition } from "react";
import {
  modifierPlatAction,
  basculerDisponibiliteAction,
  confirmerDisponibiliteAction,
  archiverPlatAction,
  type EtatFormulaireMenu,
} from "@/lib/menu/actions";
import type { LibelleDisponibilite } from "@/lib/disponibilite/etat";
import { Card, Badge, Button, Input, Alert } from "@/components/ui";
import { OptionsPlat } from "./OptionsPlat";
import { ChampsFormat } from "./ChampsFormat";
import { ALLERGENES } from "@speedfood/shared/menu/classement-personnalise";
import { modeInitial } from "@/lib/menu/allergenes-formulaire";
import { useConfirmation } from "@/components/console/ConsoleProviders";
import { Illustration } from "@/components/illustrations/Illustration";
import { EditeurIllustration } from "@/components/illustrations/EditeurIllustration";
import { definirIllustrationRestoAction } from "@/lib/restaurant/illustrations";
import { illustrationPlat } from "@/lib/illustrations/automatique";
import type { PALETTES, Illustration as ModeleIllustration } from "@/lib/illustrations/modele";

interface Section {
  id: string;
  nom: string;
}

interface Plat {
  id: string;
  nom: string;
  description: string;
  prix: number;
  prix_promo: number | null;
  disponible: boolean;
  photo_url: string | null;
  illustration?: ModeleIllustration | null;
  section_id: string | null;
  /** Allergènes déclarés : `null` = non renseigné ; liste vide = aucun allergène déclaré. */
  allergenes?: string[] | null;
  /** Format déclaré (lot C4b) ; `undefined` quand la base ne connaît pas encore les formats (le champ n'est alors pas proposé). */
  formatDeclare?: { format: string | null; quantite: number | null };
  options: { id: string; nom: string; prix: number }[];
  /** État de disponibilité tel que les clients le voient (calculé côté serveur). */
  disponibilite: LibelleDisponibilite;
}

const etatInitial: EtatFormulaireMenu = {};

export function PlatItem({ plat, sections = [], restaurantId, famille = "defaut" }: { plat: Plat; sections?: Section[]; restaurantId: string; famille?: keyof typeof PALETTES }) {
  const [ouvert, setOuvert] = useState(false);
  const [etat, action, enCours] = useActionState(modifierPlatAction, etatInitial);
  // L'éditeur ne se ferme qu'APRÈS un enregistrement réussi (nouvelle réponse sans erreur depuis l'ouverture) : avant, il se fermait dès
  // l'envoi et une erreur (prix invalide, photo trop lourde) n'était jamais affichée, le restaurateur croyait avoir modifié le plat.
  const [etatALOuverture, setEtatALOuverture] = useState(etat);
  const enEdition = ouvert && !(etat !== etatALOuverture && !etat.erreur);
  const setEnEdition = (valeur: boolean) => {
    if (valeur) setEtatALOuverture(etat);
    setOuvert(valeur);
  };
  const [enTransition, demarrerTransition] = useTransition();
  const confirmer = useConfirmation();

  if (enEdition) {
    return (
      <Card>
        <form
          action={action}
        >
          <input type="hidden" name="id" value={plat.id} />
          <div className="field">
            <label htmlFor={`photo-${plat.id}`}>Photo du plat</label>
            {plat.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element -- URL Supabase Storage dynamique, pas un asset local.
              <img
                src={plat.photo_url}
                alt=""
                className="u-839251f3"
              />
            ) : null}
            <input
              id={`photo-${plat.id}`}
              name="photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
            />
            <p className="u-m-4px-0-0-fs-0-8rem-c-secondaire">
              Laissez vide pour ne pas changer la photo actuelle.
            </p>
          </div>
          <Input label="Nom du plat" name="nom" type="text" required maxLength={120} defaultValue={plat.nom} />
          <fieldset className="space-y-2 rounded-lg border border-neutral-200 p-3">
            <legend className="px-1 text-sm font-semibold">Allergènes</legend>
            <p className="text-xs text-neutral-600">Une déclaration fausse peut mettre un client en danger : en cas de doute, cochez l&apos;allergène. Sans déclaration, le plat est affiché « allergènes non renseignés ».</p>
            <label className="block text-sm">
              <span className="mr-2">Déclaration</span>
              <select name="allergenes_mode" defaultValue="inchange" className="rounded border border-neutral-300 px-2 py-1">
                <option value="inchange">Ne pas changer ({{ non_renseigne: "non renseignés", aucun: "aucun allergène", liste: "allergènes déclarés" }[modeInitial(plat.allergenes)]})</option>
                <option value="liste">Ces allergènes sont présents (cases ci-dessous)</option>
                <option value="aucun">Aucun allergène</option>
                <option value="non_renseigne">Retirer la déclaration (non renseignés)</option>
              </select>
            </label>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {ALLERGENES.map((a) => (
                <label key={a.id} className="flex items-center gap-1 text-sm">
                  <input type="checkbox" name="allergenes" value={a.id} defaultChecked={plat.allergenes?.includes(a.id) ?? false} />
                  {a.libelle}
                </label>
              ))}
            </div>
          </fieldset>
          <Input
            label="Description"
            name="description"
            type="text"
            maxLength={500}
            defaultValue={plat.description}
          />
          <Input
            label="Prix (GNF)"
            name="prix"
            type="number"
            min={0}
            max={5_000_000}
            step={1}
            required
            defaultValue={plat.prix}
          />
          <div className="field">
            <label htmlFor={`prix_promo-${plat.id}`}>Prix promo (GNF)</label>
            <input
              id={`prix_promo-${plat.id}`}
              name="prix_promo"
              type="number"
              min={0}
              step={1}
              defaultValue={plat.prix_promo ?? ""}
            />
            <p className="u-m-4px-0-0-fs-0-8rem-c-secondaire">
              Facultatif — inférieur ou égal au prix normal. Laissez vide pour retirer la promo.
            </p>
          </div>
          {plat.formatDeclare ? <ChampsFormat formatInitial={plat.formatDeclare.format} quantiteInitiale={plat.formatDeclare.quantite} /> : null}
          {sections.length > 0 ? (
            <div className="field">
              <label htmlFor={`section_id-${plat.id}`}>Section du menu</label>
              <select id={`section_id-${plat.id}`} name="section_id" defaultValue={plat.section_id ?? ""}>
                <option value="">Aucune section</option>
                {sections.map((section) => (
                  <option key={section.id} value={section.id}>
                    {section.nom}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          {etat.erreur ? (
            <Alert ton="danger" className="u-mb-s4">
              {etat.erreur}
            </Alert>
          ) : null}
          <div className="u-d-flex-g-8px">
            <Button type="submit" disabled={enCours}>
              {enCours ? "Enregistrement…" : "Enregistrer"}
            </Button>
            <Button type="button" variante="secondary" onClick={() => setEnEdition(false)}>
              Annuler
            </Button>
          </div>
        </form>
      </Card>
    );
  }

  return (
    <Card className="plat-ligne">
      <div className="plat-ligne-corps">
        <div className="plat-ligne-media" aria-hidden="true">
          {plat.photo_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- URL Supabase Storage dynamique, pas un asset local.
            <img src={plat.photo_url} alt="" />
          ) : (
            <Illustration valeur={plat.illustration ?? illustrationPlat(plat.nom, famille)} nom="" decoratif />
          )}
        </div>
        <div className="plat-ligne-infos">
          <div className="plat-ligne-titre">
            <strong>{plat.nom}</strong>
            <Badge ton={plat.disponibilite.ton}>{plat.disponibilite.court}</Badge>
          </div>
          {plat.disponibilite.detail ? <p className="plat-ligne-detail">{plat.disponibilite.detail}</p> : null}
          {plat.description ? <p className="plat-ligne-detail">{plat.description}</p> : null}
          {plat.prix_promo !== null ? (
            <p className="plat-ligne-prix">
              <span className="plat-ligne-prix-barre">{plat.prix.toLocaleString("fr-FR")} GNF</span>
              <strong className="u-c-rouge-fonce">{plat.prix_promo.toLocaleString("fr-FR")} GNF</strong>
            </p>
          ) : (
            <p className="plat-ligne-prix">
              <strong>{plat.prix.toLocaleString("fr-FR")} GNF</strong>
            </p>
          )}
        </div>
        <label className="interrupteur" title="Un plat épuisé n'est plus proposé aux clients">
          <input
            type="checkbox"
            role="switch"
            checked={plat.disponible}
            disabled={enTransition}
            onChange={() =>
              demarrerTransition(() => {
                basculerDisponibiliteAction(plat.id, !plat.disponible);
              })
            }
          />
          <span className="interrupteur-piste" aria-hidden="true" />
          <span className="interrupteur-texte">{plat.disponible ? "Disponible" : "Épuisé"}</span>
        </label>
      </div>
      <div className="plat-ligne-actions">
        {plat.disponible ? (
          <Button
            type="button"
            variante="secondary"
            className="btn-compact"
            disabled={enTransition}
            onClick={() =>
              demarrerTransition(() => {
                confirmerDisponibiliteAction(plat.id);
              })
            }
          >
            Confirmer disponible
          </Button>
        ) : null}
        <Button type="button" variante="secondary" className="btn-compact" onClick={() => setEnEdition(true)}>
          Modifier
        </Button>
        <Button
          type="button"
          variante="danger"
          className="btn-compact"
          disabled={enTransition}
          onClick={async () => {
            const reponse = await confirmer({
              titre: `Archiver « ${plat.nom} » ?`,
              message: <p>Ce plat ne sera plus visible dans votre menu.</p>,
              libelleAction: "Archiver",
              danger: true,
            });
            if (!reponse.confirme) return;
            demarrerTransition(() => {
              archiverPlatAction(plat.id);
            });
          }}
        >
          Archiver
        </Button>
      </div>
      <OptionsPlat menuItemId={plat.id} options={plat.options} />
      {plat.photo_url ? null : (
        <details className="ad-plat-ill rc-illustration">
          <summary>Illustration du plat</summary>
          <EditeurIllustration
            cible="plat"
            id={plat.id}
            restaurantId={restaurantId}
            nom={plat.nom}
            famille={famille}
            valeur={plat.illustration ?? null}
            styles={["pastille", "assiette"]}
            action={definirIllustrationRestoAction}
          />
        </details>
      )}
    </Card>
  );
}
