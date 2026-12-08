import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { ensureShopRecord } from "../services/shop.service";
import { disconnectPlace } from "../services/sync.service";

export async function action({ request }: ActionFunctionArgs) {
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const { session } = await authenticate.admin(request);
  const shop = await ensureShopRecord(session.shop, session.accessToken);
  await disconnectPlace(shop.id);
  return Response.json({ ok: true });
}
