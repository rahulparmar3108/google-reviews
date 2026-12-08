import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { searchPlaces } from "../services/places.server";
import { getShopDashboardContext } from "../services/shop.service";
import { decryptSecret } from "../services/crypto";

export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const q = url.searchParams.get("q") ?? "";

  if (q.trim().length < 2) {
    return Response.json({ candidates: [] });
  }

  const shop = await getShopDashboardContext(session.shop);
  const customKey = shop.connection?.apiKeyCipher
    ? decryptSecret(shop.connection.apiKeyCipher)
    : null;

  try {
    const candidates = await searchPlaces(q, customKey);
    return Response.json({ candidates });
  } catch (err) {
    return Response.json(
      {
        error: err instanceof Error ? err.message : "Place search failed",
        candidates: [],
      },
      { status: 400 },
    );
  }
}
