import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const domain = "quickstart-871b6e61.myshopify.com";

  const shop = await prisma.shop.upsert({
    where: { domain },
    update: {},
    create: {
      domain,
      plan: "pro",
    },
  });

  await prisma.googleConnection.upsert({
    where: { shopId: shop.id },
    update: {},
    create: {
      shopId: shop.id,
      placeId: "ChIJN1t_tDeuEmsRUsoyG83frY4",
      placeName: "Sprybit Specialty Roasters",
      formattedAddress: "123 Market St, San Francisco, CA 94103, USA",
      googleMapsUri: "https://maps.google.com/?cid=10281119596374313554",
      rating: 4.8,
      totalRatings: 412,
      status: "active",
      lastSyncedAt: new Date(),
      nextSyncAt: new Date(Date.now() + 12 * 3600_000),
    },
  });

  await prisma.widgetSettings.upsert({
    where: { shopId: shop.id },
    update: {},
    create: {
      shopId: shop.id,
      layout: "carousel",
      accentColor: "#008060",
      maxReviews: 5,
      minRating: 1,
      showPhotos: true,
      autoplay: true,
      autoplaySpeed: 5000,
      showGoogleLogo: true,
      syncIntervalH: 12,
      widgetEnabled: true,
    },
  });

  const sampleReviews = [
    {
      googleReviewId: "places/demo/reviews/1",
      authorName: "Ava Martinez",
      rating: 5,
      text: "Best single-origin pour-over in town. Fast shipping on their beans too — arrived fresh within two days!",
      language: "en",
      relativeTime: "2 weeks ago",
      publishTime: new Date(Date.now() - 14 * 86400_000),
      isPinned: true,
    },
    {
      googleReviewId: "places/demo/reviews/2",
      authorName: "Liam Chen",
      rating: 5,
      text: "Consistently great espresso and friendly staff. The subscription roast keeps my mornings sorted.",
      language: "en",
      relativeTime: "1 month ago",
      publishTime: new Date(Date.now() - 30 * 86400_000),
      isPinned: false,
    },
    {
      googleReviewId: "places/demo/reviews/3",
      authorName: "Priya Nair",
      rating: 5,
      text: "Ordered the sampler pack online and every bag had roast dates printed clearly. Highly recommend the Ethiopian light roast.",
      language: "en",
      relativeTime: "1 month ago",
      publishTime: new Date(Date.now() - 35 * 86400_000),
      isPinned: false,
    },
    {
      googleReviewId: "places/demo/reviews/4",
      authorName: "Marcus Vance",
      rating: 4,
      text: "Great coffee and cozy vibe. Weekend mornings can be busy, so ordering ahead is super convenient.",
      language: "en",
      relativeTime: "2 months ago",
      publishTime: new Date(Date.now() - 60 * 86400_000),
      isPinned: false,
    },
    {
      googleReviewId: "places/demo/reviews/5",
      authorName: "Sofia Lindqvist",
      rating: 5,
      text: "Packaging is recyclable and the tasting notes are spot-on. Customer support helped me pick the right grind.",
      language: "en",
      relativeTime: "3 months ago",
      publishTime: new Date(Date.now() - 85 * 86400_000),
      isPinned: false,
    },
  ];

  for (const r of sampleReviews) {
    await prisma.review.upsert({
      where: {
        shopId_googleReviewId: {
          shopId: shop.id,
          googleReviewId: r.googleReviewId,
        },
      },
      update: { ...r, fetchedAt: new Date() },
      create: { ...r, shopId: shop.id },
    });
  }

  await prisma.syncLog.create({
    data: {
      shopId: shop.id,
      status: "success",
      source: "onboarding",
      fetched: 5,
      created: 5,
      updated: 0,
      removed: 0,
      durationMs: 320,
    },
  });

  console.log("Seeded demo shop and 5 Google reviews.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
