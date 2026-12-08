import { useEffect } from "react";
import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";

import { authenticate, PRO_PLAN } from "../shopify.server";
import { getShopDashboardContext } from "../services/shop.service";
import { PLANS, updateShopPlan } from "../services/billing.service";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, billing } = await authenticate.admin(request);
  const shop = await getShopDashboardContext(session.shop);

  // Sync local plan state with Shopify Billing test/live subscriptions when available
  let activeSubscriptionName: string | null = null;
  try {
    const billingStatus = await billing.check({
      plans: [PRO_PLAN],
      isTest: true,
    });
    if (billingStatus.hasActivePayment && billingStatus.appSubscriptions[0]) {
      activeSubscriptionName = billingStatus.appSubscriptions[0].name;
      if (shop.plan !== "pro") {
        await updateShopPlan(shop.id, "pro");
        shop.plan = "pro";
      }
    }
  } catch {
    // Non-fatal in offline/local dev environments
  }

  return {
    currentPlan: shop.plan,
    activeSubscriptionName,
    plans: Object.values(PLANS),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session, billing } = await authenticate.admin(request);
  const shop = await getShopDashboardContext(session.shop);
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");

  if (intent === "shopify_test_upgrade") {
    return billing.request({
      plan: PRO_PLAN,
      isTest: true,
    });
  }

  if (intent === "dev_switch_pro") {
    await updateShopPlan(shop.id, "pro");
    return { ok: true, plan: "pro" };
  }

  if (intent === "dev_switch_free") {
    await updateShopPlan(shop.id, "free");
    return { ok: true, plan: "free" };
  }

  return { ok: false, error: "Invalid billing action" };
};

export default function BillingPage() {
  const data = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();

  useEffect(() => {
    const res = fetcher.data;
    if (!res || typeof res !== "object") return;
    if ("ok" in res && res.ok && "plan" in res) {
      shopify.toast.show(`Switched dev store to ${String(res.plan).toUpperCase()} plan`);
    } else if ("error" in res && res.error) {
      shopify.toast.show(String(res.error), { isError: true });
    }
  }, [fetcher.data, shopify]);

  const isSubmitting = fetcher.state !== "idle";

  return (
    <s-page heading="Plans &amp; Billing">
      <s-banner heading="Development store test mode" tone="info">
        You are running on a development store. You can test the real Shopify
        Billing API test-charge flow (<code>isTest: true</code>) or toggle
        plans directly to verify server-side feature gating.
      </s-banner>

      <s-grid gridTemplateColumns="1fr 1fr" gap="base">
        {data.plans.map((plan) => {
          const isCurrent = data.currentPlan === plan.id;
          return (
            <s-section
              key={plan.id}
              heading={`${plan.name} — $${plan.priceMonthlyUsd}/month`}
            >
              <s-stack direction="block" gap="base">
                <s-stack direction="inline" gap="small-200" alignItems="center">
                  <s-badge tone={isCurrent ? "success" : "neutral"}>
                    {isCurrent ? "Current plan" : "Available"}
                  </s-badge>
                </s-stack>

                <s-unordered-list>
                  {plan.features.map((feat) => (
                    <s-list-item key={feat}>{feat}</s-list-item>
                  ))}
                </s-unordered-list>

                {plan.id === "pro" ? (
                  <s-stack direction="inline" gap="small-200">
                    <s-button
                      variant="primary"
                      onClick={() =>
                        fetcher.submit(
                          { intent: "shopify_test_upgrade" },
                          { method: "POST" },
                        )
                      }
                      {...(isSubmitting ? { loading: true } : {})}
                    >
                      Shopify test charge ($9/mo)
                    </s-button>
                    {!isCurrent && (
                      <s-button
                        variant="secondary"
                        onClick={() =>
                          fetcher.submit(
                            { intent: "dev_switch_pro" },
                            { method: "POST" },
                          )
                        }
                        {...(isSubmitting ? { disabled: true } : {})}
                      >
                        Dev toggle: Pro
                      </s-button>
                    )}
                  </s-stack>
                ) : (
                  !isCurrent && (
                    <s-button
                      variant="secondary"
                      onClick={() =>
                        fetcher.submit(
                          { intent: "dev_switch_free" },
                          { method: "POST" },
                        )
                      }
                      {...(isSubmitting ? { disabled: true } : {})}
                    >
                      Switch to Free
                    </s-button>
                  )
                )}
              </s-stack>
            </s-section>
          );
        })}
      </s-grid>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
