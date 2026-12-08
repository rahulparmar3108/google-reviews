import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import db from "../app/db.server";
import { connectPlace, disconnectPlace, syncShop } from "../app/services/sync.service";
import { resetEnvCache } from "../app/lib/env.server";

describe("syncShop integration with mocked Google Places API", () => {
  const testDomain = "quickstart-871b6e61.myshopify.com";
  let shopId = "";

  beforeEach(async () => {
    process.env.GOOGLE_MAPS_API_KEY = "AIzaSyDsjCf3HQbP0oNmVMWfRIeuzEM3Oagljco";
    resetEnvCache();
    await db.shop.deleteMany({ where: { domain: testDomain } });
    const shop = await db.shop.create({
      data: { domain: testDomain, plan: "pro" },
    });
    shopId = shop.id;
  });

  afterAll(async () => {
    await db.shop.deleteMany({ where: { domain: testDomain } });
    vi.restoreAllMocks();
  });

  it("connects a place, syncs reviews idempotently, removes stale ones, and disconnects cleanly", async () => {
    const initialPlacePayload = {
      id: "ChIJTestPlace",
      displayName: { text: "Test Bakery" },
      formattedAddress: "100 Main St",
      rating: 4.9,
      userRatingCount: 52,
      googleMapsUri: "https://maps.google.com/?cid=999",
      reviews: [
        {
          name: "places/ChIJTestPlace/reviews/1",
          rating: 5,
          text: { text: "Amazing croissants!" },
          authorAttribution: { displayName: "Jane Doe" },
          publishTime: "2026-11-01T12:00:00Z",
        },
        {
          name: "places/ChIJTestPlace/reviews/2",
          rating: 4,
          text: { text: "Great coffee." },
          authorAttribution: { displayName: "John Smith" },
          publishTime: "2026-11-02T12:00:00Z",
        },
      ],
    };

    const mockFetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(
        async () =>
          new Response(JSON.stringify(initialPlacePayload), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
      );

    const firstSync = await connectPlace(shopId, "ChIJTestPlace");
    expect(firstSync.fetched).toBe(2);
    expect(firstSync.created).toBe(2);

    // Run sync again with 1 removed review and 1 updated review
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: "ChIJTestPlace",
          displayName: { text: "Test Bakery" },
          rating: 5.0,
          userRatingCount: 53,
          reviews: [
            {
              name: "places/ChIJTestPlace/reviews/1",
              rating: 5,
              text: { text: "Amazing croissants! Updated." },
              authorAttribution: { displayName: "Jane Doe" },
              publishTime: "2026-11-01T12:00:00Z",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const secondSync = await syncShop(shopId, "manual");
    expect(secondSync.fetched).toBe(1);
    expect(secondSync.updated).toBe(1);
    expect(secondSync.removed).toBe(1);

    const reviewsInDb = await db.review.findMany({ where: { shopId } });
    expect(reviewsInDb).toHaveLength(1);
    expect(reviewsInDb[0].text).toBe("Amazing croissants! Updated.");

    await disconnectPlace(shopId);
    const afterDisconnect = await db.review.findMany({ where: { shopId } });
    expect(afterDisconnect).toHaveLength(0);
  });
});
