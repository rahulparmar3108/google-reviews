import type { ActionFunctionArgs } from "react-router";
import { authenticate, PRO_PLAN } from "../shopify.server";
import db from "../db.server";
import { logger } from "../lib/logger.server";
import { updateShopPlan } from "../services/billing.service";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, payload, topic } = await authenticate.webhook(request);

  const sub = (payload as {
    app_subscription?: { name?: string; status?: string };
  }).app_subscription;

  logger.info({ shop, topic, subscription: sub }, "Received subscription update");

  const dbShop = await db.shop.findUnique({ where: { domain: shop } });
  if (dbShop && sub) {
    const isProActive =
      sub.name === PRO_PLAN &&
      (sub.status === "ACTIVE" || sub.status === "active");
    await updateShopPlan(dbShop.id, isProActive ? "pro" : "free");
  }

  return new Response();
};
