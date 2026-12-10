import { NextResponse } from "next/server";
import { estUuid } from "@/lib/commande/commun";
import { obtenirContexteSysteme } from "@/lib/system-admin/contexte";
import { construireCsv } from "@/lib/system-admin/csv";
import { roleAPermission } from "@/lib/system-admin/permissions";
import { ENTETES_MODELE } from "@/lib/system-admin/releve-prix-fichier";
import { lireModeleReleve } from "@/lib/system-admin/releve-prix-service";

/** Tableau à remplir sur le terrain : un restaurant (`?restaurant=<id>`) ou tous. Permission `restaurant.moderer`, sans cache. */
export async function GET(request: Request) {
  const contexte = await obtenirContexteSysteme();
  if (!roleAPermission(contexte.role, "restaurant.moderer")) return new NextResponse("Introuvable", { status: 404 });
  const restaurant = new URL(request.url).searchParams.get("restaurant");
  if (restaurant !== null && !estUuid(restaurant)) return new NextResponse("Requête invalide", { status: 400 });
  const lignes = await lireModeleReleve(restaurant);
  if (!lignes) return new NextResponse("Introuvable", { status: 404 });
  return new NextResponse(construireCsv(ENTETES_MODELE, lignes), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="releve-prix-${restaurant ? restaurant.slice(0, 8) : "tous"}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
