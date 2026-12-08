import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === "test" ? "silent" : "info"),
  base: { service: "google-reviews-shopify-app" },
  redact: {
    paths: [
      "apiKey",
      "accessToken",
      "SHOPIFY_API_SECRET",
      "GOOGLE_MAPS_API_KEY",
      "ENCRYPTION_KEY",
      "headers.authorization",
      "headers['x-goog-api-key']",
    ],
    censor: "[REDACTED]",
  },
});

export function getShopLogger(shopDomain: string, context?: Record<string, unknown>) {
  return logger.child({ shop: shopDomain, ...context });
}
