import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyAppProxySignature } from "../app/lib/proxy-signature.server";

describe("verifyAppProxySignature", () => {
  const secret = "shpss_test_secret_123";

  it("accepts a valid Shopify app proxy HMAC signature", () => {
    const params = new URLSearchParams({
      shop: "quickstart-871b6e61.myshopify.com",
      path_prefix: "/apps/reviews",
      timestamp: "1700000000",
      logged_in_customer_id: "",
    });
    const message = "logged_in_customer_id=path_prefix=/apps/reviewsshop=quickstart-871b6e61.myshopify.comtimestamp=1700000000";
    const signature = crypto
      .createHmac("sha256", secret)
      .update(message)
      .digest("hex");
    params.set("signature", signature);

    expect(verifyAppProxySignature(params, secret)).toBe(true);
  });

  it("rejects tampered parameters or invalid signatures", () => {
    const params = new URLSearchParams({
      shop: "attacker.myshopify.com",
      timestamp: "1700000000",
      signature: "0".repeat(64),
    });
    expect(verifyAppProxySignature(params, secret)).toBe(false);
  });
});
