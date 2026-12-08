import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { ensureShopRecord } from "../services/shop.service";
import { getPlanDefinition } from "../services/billing.service";
import { checkRateLimit } from "../lib/rate-limit.server";
import { syncShop } from "../services/sync.service";

export async function action({ request }: ActionFunctionArgs) {
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const { session } = await authenticate.admin(request);
  const shop = await ensureShopRecord(session.shop, session.accessToken);
  const plan = getPlanDefinition(shop.plan);

  const limit = checkRateLimit(
    `manual-sync:${shop.id}`,
    plan.manualSyncsPerHour,
    3600_000,
  );
  if (!limit.allowed) {
    return Response.json(
      {
        error: `Rate limit exceeded. Try again in ${limit.retryAfterSec}s.`,
      },
      { status: 429 },
    );
  }

  try {
    const result = await syncShop(shop.id, "manual");
    return Response.json({ ok: true, result });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Sync failed" },
      { status: 400 },
    );
  }
}
