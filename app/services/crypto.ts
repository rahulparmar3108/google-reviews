import crypto from "node:crypto";
import { getEnv } from "../lib/env.server";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

function getKeyBuffer(): Buffer {
  const env = getEnv();
  if (env.ENCRYPTION_KEY && env.ENCRYPTION_KEY.trim().length > 0) {
    const decoded = Buffer.from(env.ENCRYPTION_KEY.trim(), "base64");
    if (decoded.length === 32) {
      return decoded;
    }
    return crypto.createHash("sha256").update(env.ENCRYPTION_KEY.trim()).digest();
  }

  // Dev-store fallback: derive deterministic 32-byte key from SHOPIFY_API_SECRET
  // or a fixed dev seed when ENCRYPTION_KEY is not explicitly provided.
  const seed = env.SHOPIFY_API_SECRET || "dev-store-local-encryption-fallback";
  return crypto.createHash("sha256").update(seed).digest();
}

export function encryptSecret(plaintext: string): string {
  const key = getKeyBuffer();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSecret(ciphertext: string): string {
  const parts = ciphertext.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted payload format");
  }
  const [ivB64, tagB64, dataB64] = parts;
  const key = getKeyBuffer();
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(tagB64, "base64");
  const encrypted = Buffer.from(dataB64, "base64");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}
