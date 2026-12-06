import { CadreSpeedfood } from "@/speedfood/cadre-speedfood";
import { ChargementSpeedfood } from "@/speedfood/etats";

export default function ChargementCategorie() {
  return <CadreSpeedfood actif="accueil" sansPied><ChargementSpeedfood texte="Chargement des établissements…" /></CadreSpeedfood>;
}
