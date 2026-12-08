import crypto from "node:crypto";

export function verifyAppProxySignature(
  params: URLSearchParams,
  apiSecret: string,
): boolean {
  const signature = params.get("signature");
  if (!signature || !apiSecret) return false;

  const entries: Array<[string, string]> = [];
  params.forEach((value, key) => {
    if (key !== "signature") {
      entries.push([key, value]);
    }
  });

  // Shopify joins duplicate keys with commas, sorted lexicographically by key
  const grouped = new Map<string, string[]>();
  for (const [key, val] of entries) {
    const existing = grouped.get(key) ?? [];
    existing.push(val);
    grouped.set(key, existing);
  }

  const message = Array.from(grouped.keys())
    .sort()
    .map((key) => `${key}=${grouped.get(key)!.join(",")}`)
    .join("");

  const expected = crypto
    .createHmac("sha256", apiSecret)
    .update(message)
    .digest("hex");

  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}
