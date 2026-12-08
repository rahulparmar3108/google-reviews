import { describe, expect, it } from "vitest";
import {
  enforcePlanConstraints,
  PlanLimitError,
  widgetSettingsSchema,
} from "../app/services/settings.service";
import { encryptSecret, decryptSecret } from "../app/services/crypto";

describe("plan gating & settings validation", () => {
  const baseInput = {
    layout: "carousel" as const,
    accentColor: "#008060",
    maxReviews: 3,
    minRating: 1,
    showPhotos: true,
    autoplay: true,
    autoplaySpeed: 5000,
    showGoogleLogo: true,
    syncIntervalH: 24,
    widgetEnabled: true,
  };

  it("allows valid free plan configuration", () => {
    const parsed = widgetSettingsSchema.parse(baseInput);
    expect(enforcePlanConstraints(parsed, "free")).toEqual(parsed);
  });

  it("blocks grid layout, >3 reviews, and <24h sync on free plan", () => {
    expect(() =>
      enforcePlanConstraints({ ...baseInput, layout: "grid" }, "free"),
    ).toThrow(PlanLimitError);

    expect(() =>
      enforcePlanConstraints({ ...baseInput, maxReviews: 5 }, "free"),
    ).toThrow(PlanLimitError);

    expect(() =>
      enforcePlanConstraints({ ...baseInput, syncIntervalH: 6 }, "free"),
    ).toThrow(PlanLimitError);
  });

  it("allows all layouts, 5 reviews, and 6h sync on pro plan", () => {
    const proInput = {
      ...baseInput,
      layout: "grid" as const,
      maxReviews: 5,
      syncIntervalH: 6,
    };
    expect(enforcePlanConstraints(proInput, "pro")).toEqual(proInput);
  });
});

describe("AES-256-GCM encryption helper", () => {
  it("encrypts and decrypts API keys round-trip", () => {
    const apiKey = "AIzaSyDsjCf3HQbP0oNmVMWfRIeuzEM3Oagljco";
    const cipher = encryptSecret(apiKey);
    expect(cipher).not.toContain(apiKey);
    expect(decryptSecret(cipher)).toBe(apiKey);
  });
});
