import type { Review } from "@prisma/client";
import type { GooglePlaceReview } from "./places.server";

export interface NormalizedReview {
  googleReviewId: string;
  authorName: string;
  authorPhotoUrl: string | null;
  authorUri: string | null;
  rating: number;
  text: string;
  language: string | null;
  relativeTime: string | null;
  publishTime: Date | null;
}

export interface PublicReviewDTO {
  id: string;
  author: string;
  photo: string | null;
  rating: number;
  text: string;
  relativeTime: string | null;
  publishedAt: string | null;
  googleUrl: string | null;
  isPinned: boolean;
}

export function normalizeReview(r: GooglePlaceReview): NormalizedReview {
  const rawRating = Number(r.rating ?? 0);
  const rating = Number.isFinite(rawRating)
    ? Math.max(0, Math.min(5, Math.round(rawRating)))
    : 0;

  let publishTime: Date | null = null;
  if (r.publishTime) {
    const parsed = new Date(r.publishTime);
    if (!Number.isNaN(parsed.getTime())) {
      publishTime = parsed;
    }
  }

  return {
    googleReviewId: r.name,
    authorName: r.authorAttribution?.displayName?.trim() || "Google user",
    authorPhotoUrl: r.authorAttribution?.photoUri ?? null,
    authorUri: r.authorAttribution?.uri ?? null,
    rating,
    text: (r.text?.text ?? r.originalText?.text ?? "").trim(),
    language: r.text?.languageCode ?? r.originalText?.languageCode ?? null,
    relativeTime: r.relativePublishTimeDescription ?? null,
    publishTime,
  };
}

export function toPublicReview(
  review: Review,
  options: { showPhotos: boolean; fallbackMapsUrl?: string | null; proxyBasePath?: string },
): PublicReviewDTO {
  const proxyPrefix = options.proxyBasePath ?? "/apps/reviews";
  const photo =
    options.showPhotos && review.authorPhotoUrl
      ? `${proxyPrefix}/avatar?id=${encodeURIComponent(review.id)}`
      : null;

  return {
    id: review.id,
    author: review.authorName,
    photo,
    rating: review.rating,
    text: review.text,
    relativeTime: review.relativeTime,
    publishedAt: review.publishTime ? review.publishTime.toISOString() : null,
    googleUrl: review.authorUri ?? options.fallbackMapsUrl ?? null,
    isPinned: review.isPinned,
  };
}
