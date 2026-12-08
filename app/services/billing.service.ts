import db from "../db.server";

export type PlanId = "free" | "pro";

export interface PlanDefinition {
  id: PlanId;
  name: string;
  priceMonthlyUsd: number;
  maxDisplayedReviews: number;
  allowedSyncIntervalsH: number[];
  allowedLayouts: Array<"carousel" | "grid" | "badge">;
  allowPinning: boolean;
  manualSyncsPerHour: number;
  features: string[];
}

export const PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: "free",
    name: "Free",
    priceMonthlyUsd: 0,
    maxDisplayedReviews: 3,
    allowedSyncIntervalsH: [24],
    allowedLayouts: ["carousel", "badge"],
    allowPinning: false,
    manualSyncsPerHour: 5,
    features: [
      "1 Google Business location",
      "Up to 3 displayed reviews",
      "Carousel & Star Rating Badge layouts",
      "Auto-sync every 24 hours",
      "Up to 5 manual syncs per hour",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    priceMonthlyUsd: 9,
    maxDisplayedReviews: 5,
    allowedSyncIntervalsH: [6, 12, 24],
    allowedLayouts: ["carousel", "grid", "badge"],
    allowPinning: true,
    manualSyncsPerHour: 30,
    features: [
      "Up to 5 displayed reviews (Places API maximum)",
      "All layouts: Carousel, Grid & Floating/Inline Badges",
      "Fast auto-sync: every 6, 12, or 24 hours",
      "Pin favorite reviews & advanced moderation",
      "Up to 30 manual syncs per hour",
    ],
  },
};

export function getPlanDefinition(plan: string | null | undefined): PlanDefinition {
  return plan === "pro" ? PLANS.pro : PLANS.free;
}

export async function updateShopPlan(shopId: string, plan: PlanId) {
  const shop = await db.shop.update({
    where: { id: shopId },
    data: { plan },
  });

  // Clamp settings if downgraded to free
  if (plan === "free") {
    const settings = await db.widgetSettings.findUnique({ where: { shopId } });
    if (settings) {
      await db.widgetSettings.update({
        where: { shopId },
        data: {
          maxReviews: Math.min(settings.maxReviews, PLANS.free.maxDisplayedReviews),
          syncIntervalH: 24,
          layout:
            settings.layout === "grid" ? "carousel" : settings.layout,
        },
      });
    }
  }

  return shop;
}
