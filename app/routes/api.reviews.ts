import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { ensureShopRecord } from "../services/shop.service";

export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShopRecord(session.shop, session.accessToken);

  const url = new URL(request.url);
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") ?? 20)));
  const skip = (page - 1) * limit;

  const [reviews, total] = await Promise.all([
    db.review.findMany({
      where: { shopId: shop.id },
      orderBy: [{ isPinned: "desc" }, { publishTime: "desc" }],
      skip,
      take: limit,
    }),
    db.review.count({ where: { shopId: shop.id } }),
  ]);

  return Response.json({ reviews, page, limit, total });
}
