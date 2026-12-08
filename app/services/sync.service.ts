import db from "../db.server";
import { getShopLogger } from "../lib/logger.server";
import { decryptSecret, encryptSecret } from "./crypto";
import { normalizeReview } from "./google-reviews.normalizer";
import { getPlaceDetails, PlacesError } from "./places.server";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const SYNC_LOCK_MS = 2 * 60 * 1000;

export interface SyncResult {
  fetched: number;
  created: number;
  updated: number;
  removed: number;
  durationMs: number;
}

export async function purgeStaleReviews(shopId?: string): Promise<number> {
  const cutoff = new Date(Date.now() - THIRTY_DAYS_MS);
  const result = await db.review.deleteMany({
    where: {
      ...(shopId ? { shopId } : {}),
      fetchedAt: { lt: cutoff },
    },
  });
  return result.count;
}

export async function syncShop(
  shopId: string,
  source: "cron" | "manual" | "onboarding",
): Promise<SyncResult> {
  const startedAt = Date.now();

  const shop = await db.shop.findUniqueOrThrow({
    where: { id: shopId },
    include: { connection: true, settings: true },
  });

  if (!shop.connection) {
    throw new Error("No Google Place connected for this shop.");
  }

  const conn = shop.connection;
  const log = getShopLogger(shop.domain, { source, placeId: conn.placeId });

  // Acquire short-lived lock so concurrent cron/manual triggers don't overlap
  const now = new Date();
  const lockAcquired = await db.googleConnection.updateMany({
    where: {
      id: conn.id,
      OR: [{ syncLockUntil: null }, { syncLockUntil: { lt: now } }],
    },
    data: {
      syncLockUntil: new Date(now.getTime() + SYNC_LOCK_MS),
    },
  });

  if (lockAcquired.count === 0) {
    throw new Error("A review sync is already in progress for this shop.");
  }

  try {
    const customApiKey = conn.apiKeyCipher
      ? decryptSecret(conn.apiKeyCipher)
      : null;

    const details = await getPlaceDetails(conn.placeId, customApiKey);
    const incoming = (details.reviews ?? []).map(normalizeReview);

    let created = 0;
    let updated = 0;

    for (const r of incoming) {
      const existing = await db.review.findUnique({
        where: {
          shopId_googleReviewId: {
            shopId,
            googleReviewId: r.googleReviewId,
          },
        },
        select: { id: true },
      });

      await db.review.upsert({
        where: {
          shopId_googleReviewId: {
            shopId,
            googleReviewId: r.googleReviewId,
          },
        },
        create: {
          ...r,
          shopId,
          fetchedAt: new Date(),
        },
        update: {
          authorName: r.authorName,
          authorPhotoUrl: r.authorPhotoUrl,
          authorUri: r.authorUri,
          rating: r.rating,
          text: r.text,
          language: r.language,
          relativeTime: r.relativeTime,
          publishTime: r.publishTime,
          fetchedAt: new Date(),
        },
      });

      if (existing) {
        updated += 1;
      } else {
        created += 1;
      }
    }

    // Google Places returns at most 5 top reviews; drop reviews no longer returned
    const keepIds = incoming.map((r) => r.googleReviewId);
    const removedMissing = await db.review.deleteMany({
      where: {
        shopId,
        ...(keepIds.length > 0 ? { googleReviewId: { notIn: keepIds } } : {}),
      },
    });

    // Enforce Google 30-day maximum cache retention
    const purgedStale = await purgeStaleReviews(shopId);
    const removed = removedMissing.count + purgedStale;

    const syncIntervalH = shop.settings?.syncIntervalH ?? 12;
    const nextSyncAt = new Date(Date.now() + syncIntervalH * 3600_000);

    await db.googleConnection.update({
      where: { id: conn.id },
      data: {
        placeName: details.displayName?.text ?? conn.placeName,
        formattedAddress: details.formattedAddress ?? conn.formattedAddress,
        googleMapsUri: details.googleMapsUri ?? conn.googleMapsUri,
        rating: details.rating ?? null,
        totalRatings: details.userRatingCount ?? null,
        lastSyncedAt: new Date(),
        nextSyncAt,
        syncLockUntil: null,
        status: "active",
        lastError: null,
        failureCount: 0,
      },
    });

    const durationMs = Date.now() - startedAt;

    await db.syncLog.create({
      data: {
        shopId,
        source,
        status: "success",
        fetched: incoming.length,
        created,
        updated,
        removed,
        durationMs,
      },
    });

    log.info({ fetched: incoming.length, created, updated, removed, durationMs }, "Sync completed");
    return { fetched: incoming.length, created, updated, removed, durationMs };
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    const message =
      err instanceof Error ? err.message : "Unknown error during sync";
    const nextFailureCount = conn.failureCount + 1;
    // Exponential backoff for next scheduled retry (15m, 30m, 60m, max 6h)
    const retryMinutes = Math.min(360, 15 * Math.pow(2, nextFailureCount - 1));
    const nextSyncAt = new Date(Date.now() + retryMinutes * 60_000);

    const newStatus =
      err instanceof PlacesError &&
      (err.code === "invalid_key" || err.code === "not_found")
        ? "error"
        : nextFailureCount >= 3
          ? "error"
          : conn.status;

    await db.googleConnection.update({
      where: { id: conn.id },
      data: {
        status: newStatus,
        lastError: message.slice(0, 500),
        failureCount: nextFailureCount,
        nextSyncAt,
        syncLockUntil: null,
      },
    });

    await db.syncLog.create({
      data: {
        shopId,
        source,
        status: "error",
        durationMs,
        error: message.slice(0, 500),
      },
    });

    log.error({ err: message, failureCount: nextFailureCount }, "Sync failed");
    throw err;
  }
}

export async function connectPlace(
  shopId: string,
  placeId: string,
  customApiKey?: string | null,
) {
  const cleanPlaceId = placeId.trim();
  const trimmedKey = customApiKey?.trim() || null;

  // Verify the place before saving
  const details = await getPlaceDetails(cleanPlaceId, trimmedKey);
  const apiKeyCipher = trimmedKey ? encryptSecret(trimmedKey) : null;

  // If switching to a different place, clear old reviews first
  const existingConn = await db.googleConnection.findUnique({
    where: { shopId },
  });
  if (existingConn && existingConn.placeId !== cleanPlaceId) {
    await db.review.deleteMany({ where: { shopId } });
  }

  await db.googleConnection.upsert({
    where: { shopId },
    create: {
      shopId,
      placeId: details.id || cleanPlaceId,
      placeName: details.displayName?.text || "Connected Google Business",
      formattedAddress: details.formattedAddress ?? null,
      googleMapsUri: details.googleMapsUri ?? null,
      rating: details.rating ?? null,
      totalRatings: details.userRatingCount ?? null,
      apiKeyCipher,
      status: "active",
    },
    update: {
      placeId: details.id || cleanPlaceId,
      placeName: details.displayName?.text || "Connected Google Business",
      formattedAddress: details.formattedAddress ?? null,
      googleMapsUri: details.googleMapsUri ?? null,
      rating: details.rating ?? null,
      totalRatings: details.userRatingCount ?? null,
      ...(trimmedKey !== null ? { apiKeyCipher } : {}),
      status: "active",
      lastError: null,
      failureCount: 0,
      syncLockUntil: null,
    },
  });

  await db.widgetSettings.upsert({
    where: { shopId },
    create: { shopId, widgetEnabled: true },
    update: { widgetEnabled: true },
  });

  return syncShop(shopId, "onboarding");
}

export async function disconnectPlace(shopId: string) {
  await db.$transaction([
    db.review.deleteMany({ where: { shopId } }),
    db.googleConnection.deleteMany({ where: { shopId } }),
    db.widgetSettings.updateMany({
      where: { shopId },
      data: { widgetEnabled: false },
    }),
  ]);
}

export async function loadSampleReviewsForDev(shopId: string) {
  const conn = await db.googleConnection.findUniqueOrThrow({
    where: { shopId },
  });

  const placeName = conn.placeName || "your store";
  const samples = [
    {
      googleReviewId: `dev-sample-${conn.placeId}-1`,
      authorName: "Ava Martinez",
      rating: 5,
      text: `Great experience with ${placeName}! Super responsive team and reliable service from start to finish.`,
      language: "en",
      relativeTime: "2 weeks ago",
      publishTime: new Date(Date.now() - 14 * 86400_000),
      isPinned: true,
    },
    {
      googleReviewId: `dev-sample-${conn.placeId}-2`,
      authorName: "Liam Chen",
      rating: 5,
      text: "Very smooth onboarding and clear communication throughout the project. Would gladly recommend.",
      language: "en",
      relativeTime: "1 month ago",
      publishTime: new Date(Date.now() - 30 * 86400_000),
      isPinned: false,
    },
    {
      googleReviewId: `dev-sample-${conn.placeId}-3`,
      authorName: "Priya Nair",
      rating: 5,
      text: "Attention to detail is top-notch. Everything was delivered on time and worked right out of the box.",
      language: "en",
      relativeTime: "1 month ago",
      publishTime: new Date(Date.now() - 40 * 86400_000),
      isPinned: false,
    },
    {
      googleReviewId: `dev-sample-${conn.placeId}-4`,
      authorName: "Marcus Vance",
      rating: 4,
      text: "Solid quality and helpful support whenever we had questions.",
      language: "en",
      relativeTime: "2 months ago",
      publishTime: new Date(Date.now() - 60 * 86400_000),
      isPinned: false,
    },
    {
      googleReviewId: `dev-sample-${conn.placeId}-5`,
      authorName: "Sofia Lindqvist",
      rating: 5,
      text: "Exceeded expectations — clean execution and great follow-through.",
      language: "en",
      relativeTime: "3 months ago",
      publishTime: new Date(Date.now() - 85 * 86400_000),
      isPinned: false,
    },
  ];

  for (const r of samples) {
    await db.review.upsert({
      where: {
        shopId_googleReviewId: {
          shopId,
          googleReviewId: r.googleReviewId,
        },
      },
      create: { ...r, shopId, fetchedAt: new Date() },
      update: { ...r, fetchedAt: new Date() },
    });
  }

  return samples.length;
}
