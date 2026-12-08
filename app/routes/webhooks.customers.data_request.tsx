import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { logger } from "../lib/logger.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic } = await authenticate.webhook(request);
  logger.info({ shop, topic }, "Received customers/data_request GDPR webhook");
  // This app does not store Shopify customer PII (only public Google review author names)
  return new Response(null, { status: 200 });
};
