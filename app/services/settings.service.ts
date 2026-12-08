import { z } from "zod";
import db from "../db.server";
import { getPlanDefinition } from "./billing.service";

export const widgetSettingsSchema = z.object({
  layout: z.enum(["carousel", "grid", "badge"]),
  accentColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Accent color must be a 6-digit hex color"),
  maxReviews: z.coerce.number().int().min(1).max(5),
  minRating: z.coerce.number().int().min(1).max(5),
  showPhotos: z.boolean(),
  autoplay: z.boolean(),
  autoplaySpeed: z.coerce.number().int().min(2000).max(15000),
  showGoogleLogo: z.boolean(),
  syncIntervalH: z.coerce.number().int().refine((v) => [6, 12, 24].includes(v), {
    message: "Sync interval must be 6, 12, or 24 hours",
  }),
  widgetEnabled: z.boolean(),
});

export type WidgetSettingsInput = z.infer<typeof widgetSettingsSchema>;

export async function getWidgetSettings(shopId: string) {
  return db.widgetSettings.upsert({
    where: { shopId },
    create: { shopId },
    update: {},
  });
}

export class PlanLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlanLimitError";
  }
}

export function enforcePlanConstraints(
  input: WidgetSettingsInput,
  planName: string,
): WidgetSettingsInput {
  const plan = getPlanDefinition(planName);

  if (!plan.allowedLayouts.includes(input.layout)) {
    throw new PlanLimitError(
      `The "${input.layout}" layout requires the Pro plan.`,
    );
  }
  if (input.maxReviews > plan.maxDisplayedReviews) {
    throw new PlanLimitError(
      `Your ${plan.name} plan allows up to ${plan.maxDisplayedReviews} reviews. Upgrade to Pro for up to 5.`,
    );
  }
  if (!plan.allowedSyncIntervalsH.includes(input.syncIntervalH)) {
    throw new PlanLimitError(
      `${input.syncIntervalH}-hour auto-sync requires the Pro plan. Free plan supports 24-hour sync.`,
    );
  }

  return input;
}

export async function updateWidgetSettings(
  shopId: string,
  rawInput: unknown,
  planName: string,
) {
  const parsed = widgetSettingsSchema.parse(rawInput);
  const validated = enforcePlanConstraints(parsed, planName);

  return db.widgetSettings.upsert({
    where: { shopId },
    create: { shopId, ...validated },
    update: validated,
  });
}
