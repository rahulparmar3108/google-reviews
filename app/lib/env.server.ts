import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  SHOPIFY_API_KEY: z.string().optional().default(""),
  SHOPIFY_API_SECRET: z.string().optional().default(""),
  SHOPIFY_APP_URL: z.string().optional().default(""),
  SCOPES: z.string().optional().default("read_products,write_app_proxy"),
  GOOGLE_MAPS_API_KEY: z.string().optional().default(""),
  GOOGLE_PLACES_LOCALE: z.string().default("en"),
  ENCRYPTION_KEY: z.string().optional().default(""),
  SYNC_CRON_SECRET: z.string().optional().default(""),
  ENABLE_AUTO_SYNC_CRON: z
    .string()
    .optional()
    .default("true")
    .transform((v) => v !== "false"),
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;
let loadedDotEnv = false;

function loadDotEnvIfPresent() {
  if (loadedDotEnv || process.env.NODE_ENV === "test") return;
  loadedDotEnv = true;
  const envPath = path.resolve(process.cwd(), ".env");
  if (fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envPath);
  }
}

export function getEnv(): AppEnv {
  loadDotEnvIfPresent();
  if (cachedEnv && process.env.NODE_ENV !== "test") {
    return cachedEnv;
  }
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

export function resetEnvCache() {
  cachedEnv = null;
  loadedDotEnv = false;
}

export function isGoogleApiConfigured(customKey?: string | null): boolean {
  if (customKey && customKey.trim().length > 0) return true;
  return getEnv().GOOGLE_MAPS_API_KEY.trim().length > 0;
}
