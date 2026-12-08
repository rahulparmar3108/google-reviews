import crypto from "node:crypto";
import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { checkRateLimit } from "../lib/rate-limit.server";
import { getPlanDefinition } from "../services/billing.service";
import { toPublicReview } from "../services/google-reviews.normalizer";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.public.appProxy(request);

  const url = new URL(request.url);
  const shopDomain = session?.shop ?? url.searchParams.get("shop") ?? "";
  if (!shopDomain) {
    return Response.json({ error: "Missing shop parameter" }, { status: 400 });
  }

  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const rate = checkRateLimit(`proxy:${shopDomain}:${clientIp}`, 120, 60_000);
  if (!rate.allowed) {
    return Response.json(
      { error: "Too many requests" },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSec) },
      },
    );
  }

  const shop = await db.shop.findUnique({
    where: { domain: shopDomain },
    include: { connection: true, settings: true },
  });

  if (!shop?.connection || !shop.settings?.widgetEnabled) {
    return Response.json(
      {
        version: 1,
        enabled: false,
        place: null,
        settings: null,
        reviews: [],
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
        },
      },
    );
  }

  const plan = getPlanDefinition(shop.plan);
  const maxReviews = Math.min(
    shop.settings.maxReviews,
    plan.maxDisplayedReviews,
  );
  const freshnessCutoff = new Date(Date.now() - THIRTY_DAYS_MS);

  const reviews = await db.review.findMany({
    where: {
      shopId: shop.id,
      isHidden: false,
      rating: { gte: shop.settings.minRating },
      fetchedAt: { gte: freshnessCutoff },
    },
    orderBy: [{ isPinned: "desc" }, { publishTime: "desc" }],
    take: maxReviews,
  });

  const payload = {
    version: 1,
    enabled: true,
    place: {
      name: shop.connection.placeName,
      rating: shop.connection.rating,
      totalRatings: shop.connection.totalRatings,
      mapsUrl: shop.connection.googleMapsUri,
    },
    settings: {
      layout: shop.settings.layout,
      accentColor: shop.settings.accentColor,
      maxReviews,
      minRating: shop.settings.minRating,
      showPhotos: shop.settings.showPhotos,
      autoplay: shop.settings.autoplay,
      autoplaySpeed: shop.settings.autoplaySpeed,
      showGoogleLogo: shop.settings.showGoogleLogo,
    },
    reviews: reviews.map((r) =>
      toPublicReview(r, {
        showPhotos: shop.settings!.showPhotos,
        fallbackMapsUrl: shop.connection!.googleMapsUri,
        proxyBasePath: url.searchParams.get("path_prefix") || "/apps/reviews",
      }),
    ),
  };

  const body = JSON.stringify(payload);
  const etag = `"${crypto.createHash("sha1").update(body).digest("hex")}"`;
  const ifNoneMatch = request.headers.get("if-none-match");

  const cacheControl =
    process.env.NODE_ENV === "production"
      ? "public, s-maxage=900, stale-while-revalidate=86400"
      : "public, max-age=0, s-maxage=10, must-revalidate";

  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": cacheControl,
    ETag: etag,
  };

  if (ifNoneMatch && ifNoneMatch === etag) {
    return new Response(null, { status: 304, headers });
  }

  return new Response(body, { status: 200, headers });
}
