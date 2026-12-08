import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { logger } from "../lib/logger.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, session, topic } = await authenticate.webhook(request);

  logger.info({ shop, topic }, "Received app/uninstalled webhook");

  if (session) {
    await db.session.deleteMany({ where: { shop } });
  }

  await db.shop.updateMany({
    where: { domain: shop },
    data: {
      uninstalledAt: new Date(),
      accessToken: "",
    },
  });

  await db.widgetSettings.updateMany({
    where: { shop: { domain: shop } },
    data: { widgetEnabled: false },
  });

  return new Response();
};
