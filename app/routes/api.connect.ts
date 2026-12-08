import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { ensureShopRecord } from "../services/shop.service";
import { connectPlace } from "../services/sync.service";

export async function action({ request }: ActionFunctionArgs) {
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const { session } = await authenticate.admin(request);
  const shop = await ensureShopRecord(session.shop, session.accessToken);
  const body = (await request.json().catch(() => ({}))) as {
    placeId?: string;
    apiKey?: string;
  };

  if (!body.placeId?.trim()) {
    return Response.json({ error: "placeId is required" }, { status: 400 });
  }

  try {
    const result = await connectPlace(shop.id, body.placeId, body.apiKey);
    return Response.json({ ok: true, result });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Connection failed" },
      { status: 400 },
    );
  }
}
