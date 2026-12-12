import { lireJetonSessionSuivi } from "@/lib/commande/sessionSuivi";
import { renderSuiviPage } from "./[jeton]/page";
import { InitialiserSessionSuivi } from "./InitialiserSessionSuivi";
import { PorteSuivi } from "./PorteSuivi";

export const dynamic = "force-dynamic";

export default async function SuiviPage() {
  const jeton = await lireJetonSessionSuivi();
  if (!jeton) return <InitialiserSessionSuivi />;
  return <PorteSuivi>{await renderSuiviPage(jeton, true)}</PorteSuivi>;
}
