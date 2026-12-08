import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";

export async function loader({ request }: LoaderFunctionArgs) {
  await authenticate.public.appProxy(request);

  const url = new URL(request.url);
  const reviewId = url.searchParams.get("id");
  const shopDomain = url.searchParams.get("shop");

  if (!reviewId || !shopDomain) {
    return new Response("Not found", { status: 404 });
  }

  const review = await db.review.findFirst({
    where: {
      id: reviewId,
      shop: { domain: shopDomain },
    },
    select: { authorPhotoUrl: true },
  });

  if (!review?.authorPhotoUrl) {
    return new Response("Not found", { status: 404 });
  }

  let upstreamUrl: URL;
  try {
    upstreamUrl = new URL(review.authorPhotoUrl);
  } catch {
    return new Response("Invalid avatar URL", { status: 404 });
  }

  if (
    upstreamUrl.protocol !== "https:" ||
    (!upstreamUrl.hostname.endsWith("googleusercontent.com") &&
      !upstreamUrl.hostname.endsWith("ggpht.com") &&
      !upstreamUrl.hostname.endsWith("google.com"))
  ) {
    return new Response("Forbidden avatar host", { status: 403 });
  }

  const upstreamRes = await fetch(upstreamUrl.toString());
  if (!upstreamRes.ok || !upstreamRes.body) {
    return new Response("Avatar unavailable", { status: 502 });
  }

  const contentType =
    upstreamRes.headers.get("content-type") || "image/jpeg";

  return new Response(upstreamRes.body, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=86400, s-maxage=86400",
    },
  });
}
