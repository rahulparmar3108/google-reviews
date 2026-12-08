import { useEffect } from "react";
import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";

import { authenticate } from "../shopify.server";
import { getShopDashboardContext } from "../services/shop.service";
import { getPlanDefinition } from "../services/billing.service";
import { isGoogleApiConfigured } from "../lib/env.server";
import { checkRateLimit } from "../lib/rate-limit.server";
import {
  loadSampleReviewsForDev,
  syncShop,
} from "../services/sync.service";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await getShopDashboardContext(session.shop);
  const plan = getPlanDefinition(shop.plan);
  const hasApiKey = isGoogleApiConfigured(shop.connection?.apiKeyCipher);

  const visibleCount = shop.reviews.filter((r) => !r.isHidden).length;
  const hiddenCount = shop.reviews.length - visibleCount;

  return {
    shopDomain: shop.domain,
    plan,
    hasApiKey,
    connection: shop.connection
      ? {
          placeId: shop.connection.placeId,
          placeName: shop.connection.placeName,
          formattedAddress: shop.connection.formattedAddress,
          googleMapsUri: shop.connection.googleMapsUri,
          rating: shop.connection.rating,
          totalRatings: shop.connection.totalRatings,
          status: shop.connection.status,
          lastSyncedAt: shop.connection.lastSyncedAt?.toISOString() ?? null,
          nextSyncAt: shop.connection.nextSyncAt?.toISOString() ?? null,
          lastError: shop.connection.lastError,
          failureCount: shop.connection.failureCount,
        }
      : null,
    widgetEnabled: shop.settings?.widgetEnabled ?? false,
    layout: shop.settings?.layout ?? "carousel",
    reviewStats: {
      total: shop.reviews.length,
      visible: visibleCount,
      hidden: hiddenCount,
    },
    syncLogs: shop.syncLogs.map((l) => ({
      id: l.id,
      status: l.status,
      source: l.source,
      fetched: l.fetched,
      created: l.created,
      updated: l.updated,
      removed: l.removed,
      durationMs: l.durationMs,
      error: l.error,
      createdAt: l.createdAt.toISOString(),
    })),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await getShopDashboardContext(session.shop);
  const plan = getPlanDefinition(shop.plan);
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "sync");

  if (intent === "load_sample") {
    try {
      const count = await loadSampleReviewsForDev(shop.id);
      return { ok: true, intent: "load_sample", count };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error ? err.message : "Failed to load sample reviews",
      };
    }
  }

  const limit = checkRateLimit(
    `manual-sync:${shop.id}`,
    plan.manualSyncsPerHour,
    3600_000,
  );
  if (!limit.allowed) {
    return {
      ok: false,
      error: `Manual sync rate limit reached. Try again in ${limit.retryAfterSec}s.`,
    };
  }

  try {
    const result = await syncShop(shop.id, "manual");
    return { ok: true, intent: "sync", result };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to sync reviews",
    };
  }
};

export default function DashboardPage() {
  const data = useLoaderData<typeof loader>();
  const syncFetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();

  const isSyncing =
    ["loading", "submitting"].includes(syncFetcher.state) &&
    syncFetcher.formMethod === "POST";

  useEffect(() => {
    if (!syncFetcher.data) return;
    if (syncFetcher.data.ok && "count" in syncFetcher.data) {
      shopify.toast.show(
        `Loaded ${syncFetcher.data.count} sample reviews for storefront testing`,
      );
    } else if (
      syncFetcher.data.ok &&
      "result" in syncFetcher.data &&
      syncFetcher.data.result
    ) {
      shopify.toast.show(
        `Synced ${syncFetcher.data.result.fetched} Google reviews`,
      );
    } else if (!syncFetcher.data.ok && "error" in syncFetcher.data && syncFetcher.data.error) {
      shopify.toast.show(syncFetcher.data.error, { isError: true });
    }
  }, [syncFetcher.data, shopify]);

  const step1Done = Boolean(data.connection);
  const step2Done = Boolean(data.connection && data.widgetEnabled);
  const themeEditorUrl = `https://${data.shopDomain}/admin/themes/current/editor`;

  return (
    <s-page heading="Google Reviews">
      {data.connection && (
        <s-button
          slot="primary-action"
          variant="primary"
          onClick={() => syncFetcher.submit({}, { method: "POST" })}
          {...(isSyncing ? { loading: true } : {})}
        >
          Sync now
        </s-button>
      )}

      {!data.hasApiKey && (
        <s-banner
          heading="Google Maps API key needed for live syncing"
          tone="warning"
        >
          Set <code>GOOGLE_MAPS_API_KEY</code> in your <code>.env</code> file
          (with Places API New enabled) and restart the dev server.
        </s-banner>
      )}

      {data.connection?.status === "error" && data.connection.lastError && (
        <s-banner heading="Review sync needs attention" tone="critical">
          {data.connection.lastError}
        </s-banner>
      )}

      {data.connection &&
        (data.connection.totalRatings ?? 0) > 0 &&
        data.reviewStats.total === 0 && (
          <s-banner
            heading="Google returned 0 individual reviews for this API key"
            tone="warning"
          >
            <s-stack direction="block" gap="small-200">
              <s-paragraph>
                Google returned the overall rating (
                {data.connection.rating?.toFixed(1) ?? "—"} across{" "}
                {data.connection.totalRatings} reviews), but omitted the{" "}
                <code>reviews</code> list. This happens with demo or unbilled
                Google Cloud keys when the Places API (New){" "}
                <strong>Enterprise + Atmosphere</strong> tier is not active.
              </s-paragraph>
              <s-stack direction="inline" gap="small-200">
                <s-button
                  variant="secondary"
                  onClick={() =>
                    syncFetcher.submit(
                      { intent: "load_sample" },
                      { method: "POST" },
                    )
                  }
                  {...(isSyncing ? { loading: true } : {})}
                >
                  Load sample reviews (dev test)
                </s-button>
              </s-stack>
            </s-stack>
          </s-banner>
        )}

      <s-section heading="Setup checklist">
        <s-stack direction="block" gap="base">
          <s-box
            padding="base"
            borderWidth="base"
            borderRadius="base"
            background={step1Done ? "subdued" : "base"}
          >
            <s-grid gridTemplateColumns="1fr auto" gap="base" alignItems="center">
              <s-stack direction="block" gap="small-100">
                <s-stack direction="inline" gap="small-200" alignItems="center">
                  <s-badge tone={step1Done ? "success" : "info"}>
                    {step1Done ? "Done" : "Step 1"}
                  </s-badge>
                  <s-heading>Connect your Google Business Profile</s-heading>
                </s-stack>
                <s-paragraph color="subdued">
                  Search by business name and city, or paste your Google Place
                  ID. Places API returns up to 5 top relevant reviews.
                </s-paragraph>
              </s-stack>
              <s-button href="/app/connect" variant={step1Done ? "secondary" : "primary"}>
                {step1Done ? "Manage place" : "Connect place"}
              </s-button>
            </s-grid>
          </s-box>

          <s-box
            padding="base"
            borderWidth="base"
            borderRadius="base"
            background={step2Done ? "subdued" : "base"}
          >
            <s-grid gridTemplateColumns="1fr auto" gap="base" alignItems="center">
              <s-stack direction="block" gap="small-100">
                <s-stack direction="inline" gap="small-200" alignItems="center">
                  <s-badge tone={step2Done ? "success" : "info"}>
                    {step2Done ? "Done" : "Step 2"}
                  </s-badge>
                  <s-heading>Customize &amp; preview your widget</s-heading>
                </s-stack>
                <s-paragraph color="subdued">
                  Pick carousel, grid, or star badge layout, match your brand
                  accent color, and set your auto-sync schedule.
                </s-paragraph>
              </s-stack>
              <s-button href="/app/widget" variant={step1Done && !step2Done ? "primary" : "secondary"}>
                Open widget builder
              </s-button>
            </s-grid>
          </s-box>

          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-grid gridTemplateColumns="1fr auto" gap="base" alignItems="center">
              <s-stack direction="block" gap="small-100">
                <s-stack direction="inline" gap="small-200" alignItems="center">
                  <s-badge tone="info">Step 3</s-badge>
                  <s-heading>Add the Google Reviews block to your theme</s-heading>
                </s-stack>
                <s-paragraph color="subdued">
                  Open your development store Theme Editor and add the Google
                  Reviews app block or enable the Floating Badge app embed.
                </s-paragraph>
              </s-stack>
              <s-button href={themeEditorUrl} target="_blank" variant="secondary">
                Open theme editor
              </s-button>
            </s-grid>
          </s-box>
        </s-stack>
      </s-section>

      <s-section heading="Connection health">
        {data.connection ? (
          <s-stack direction="block" gap="base">
            <s-grid gridTemplateColumns="1fr auto" gap="base" alignItems="center">
              <s-stack direction="block" gap="small-100">
                <s-stack direction="inline" gap="small-200" alignItems="center">
                  <s-heading>{data.connection.placeName}</s-heading>
                  <s-badge
                    tone={
                      data.connection.status === "active"
                        ? "success"
                        : data.connection.status === "error"
                          ? "critical"
                          : "neutral"
                    }
                  >
                    {data.connection.status}
                  </s-badge>
                </s-stack>
                {data.connection.formattedAddress && (
                  <s-text color="subdued">
                    {data.connection.formattedAddress}
                  </s-text>
                )}
              </s-stack>
              {data.connection.googleMapsUri && (
                <s-link href={data.connection.googleMapsUri} target="_blank">
                  View on Google Maps
                </s-link>
              )}
            </s-grid>

            <s-grid gridTemplateColumns="repeat(4, 1fr)" gap="base">
              <s-box padding="base" background="subdued" borderRadius="base">
                <s-text color="subdued">Google Rating</s-text>
                <s-heading>
                  {data.connection.rating !== null
                    ? `${data.connection.rating.toFixed(1)} / 5`
                    : "—"}
                </s-heading>
              </s-box>
              <s-box padding="base" background="subdued" borderRadius="base">
                <s-text color="subdued">Total on Google</s-text>
                <s-heading>{data.connection.totalRatings ?? 0}</s-heading>
              </s-box>
              <s-box padding="base" background="subdued" borderRadius="base">
                <s-text color="subdued">Cached Visible</s-text>
                <s-heading>
                  {data.reviewStats.visible} / {data.reviewStats.total}
                </s-heading>
              </s-box>
              <s-box padding="base" background="subdued" borderRadius="base">
                <s-text color="subdued">Last Sync</s-text>
                <s-text type="strong">
                  {data.connection.lastSyncedAt
                    ? new Date(data.connection.lastSyncedAt).toLocaleString()
                    : "Never"}
                </s-text>
              </s-box>
            </s-grid>

            {data.reviewStats.total === 0 && (
              <s-stack direction="inline" gap="small-200" alignItems="center">
                <s-button
                  variant="secondary"
                  onClick={() =>
                    syncFetcher.submit(
                      { intent: "load_sample" },
                      { method: "POST" },
                    )
                  }
                  {...(isSyncing ? { loading: true } : {})}
                >
                  Load sample reviews (dev test)
                </s-button>
                <s-text color="subdued">
                  Google returned 0 individual review items for the current API
                  key.
                </s-text>
              </s-stack>
            )}
          </s-stack>
        ) : (
          <s-stack direction="block" gap="base">
            <s-paragraph color="subdued">
              No Google Business location is connected yet.
            </s-paragraph>
            <s-button href="/app/connect" variant="primary">
              Connect Google Place
            </s-button>
          </s-stack>
        )}
      </s-section>

      <s-section heading="Recent sync logs">
        {data.syncLogs.length === 0 ? (
          <s-paragraph color="subdued">
            Sync runs will appear here once you connect a Google Place.
          </s-paragraph>
        ) : (
          <s-table variant="auto">
            <s-table-header-row>
              <s-table-header listSlot="primary">Time</s-table-header>
              <s-table-header>Source</s-table-header>
              <s-table-header>Status</s-table-header>
              <s-table-header>Fetched</s-table-header>
              <s-table-header>Changes</s-table-header>
              <s-table-header>Duration</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {data.syncLogs.map((log) => (
                <s-table-row key={log.id}>
                  <s-table-cell>
                    {new Date(log.createdAt).toLocaleString()}
                  </s-table-cell>
                  <s-table-cell>{log.source}</s-table-cell>
                  <s-table-cell>
                    <s-badge
                      tone={log.status === "success" ? "success" : "critical"}
                    >
                      {log.status}
                    </s-badge>
                  </s-table-cell>
                  <s-table-cell>{log.fetched}</s-table-cell>
                  <s-table-cell>
                    +{log.created} / ~{log.updated} / -{log.removed}
                  </s-table-cell>
                  <s-table-cell>
                    {log.durationMs ? `${log.durationMs}ms` : "—"}
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>

      <s-section slot="aside" heading="Plan &amp; Storefront">
        <s-stack direction="block" gap="small-200">
          <s-stack direction="inline" gap="small-200" alignItems="center">
            <s-text>Current plan:</s-text>
            <s-badge tone={data.plan.id === "pro" ? "success" : "neutral"}>
              {data.plan.name}
            </s-badge>
          </s-stack>
          <s-text color="subdued">
            Storefront proxy endpoint: <code>/apps/reviews</code>
          </s-text>
          <s-text color="subdued">
            Reviews are cached up to 30 days max per Google Places Terms and
            auto-purged when stale.
          </s-text>
          <s-link href="/app/billing">Manage plan &amp; limits</s-link>
        </s-stack>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
