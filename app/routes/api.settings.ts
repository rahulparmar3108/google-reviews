import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { ensureShopRecord } from "../services/shop.service";
import {
  getWidgetSettings,
  PlanLimitError,
  updateWidgetSettings,
} from "../services/settings.service";

export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShopRecord(session.shop, session.accessToken);
  const settings = await getWidgetSettings(shop.id);
  return Response.json({ settings });
}

export async function action({ request }: ActionFunctionArgs) {
  if (request.method !== "PUT" && request.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const { session } = await authenticate.admin(request);
  const shop = await ensureShopRecord(session.shop, session.accessToken);
  const body = await request.json().catch(() => ({}));

  try {
    const settings = await updateWidgetSettings(shop.id, body, shop.plan);
    return Response.json({ ok: true, settings });
  } catch (err) {
    const status = err instanceof PlanLimitError ? 403 : 400;
    return Response.json(
      { error: err instanceof Error ? err.message : "Invalid settings" },
      { status },
    );
  }
}
