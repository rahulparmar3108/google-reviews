import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { ensureShopRecord } from "../services/shop.service";
import { getPlanDefinition } from "../services/billing.service";

export async function action({ request, params }: ActionFunctionArgs) {
  if (request.method !== "PATCH") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const { session } = await authenticate.admin(request);
  const shop = await ensureShopRecord(session.shop, session.accessToken);
  const plan = getPlanDefinition(shop.plan);
  const reviewId = params.id;

  const existing = await db.review.findFirst({
    where: { id: reviewId, shopId: shop.id },
  });
  if (!existing) {
    return Response.json({ error: "Review not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    isHidden?: boolean;
    isPinned?: boolean;
  };

  if (body.isPinned === true && !plan.allowPinning) {
    return Response.json(
      { error: "Pinning reviews requires the Pro plan" },
      { status: 403 },
    );
  }

  const updated = await db.review.update({
    where: { id: existing.id },
    data: {
      ...(typeof body.isHidden === "boolean" ? { isHidden: body.isHidden } : {}),
      ...(typeof body.isPinned === "boolean" ? { isPinned: body.isPinned } : {}),
    },
  });

  return Response.json({ ok: true, review: updated });
}
