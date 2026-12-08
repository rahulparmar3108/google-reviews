import { useEffect, useState } from "react";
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
import {
  PlanLimitError,
  updateWidgetSettings,
} from "../services/settings.service";
import { WidgetPreview } from "../components/WidgetPreview";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await getShopDashboardContext(session.shop);
  const plan = getPlanDefinition(shop.plan);

  return {
    plan,
    settings: shop.settings!,
    connection: shop.connection
      ? {
          placeName: shop.connection.placeName,
          rating: shop.connection.rating,
          totalRatings: shop.connection.totalRatings,
          googleMapsUri: shop.connection.googleMapsUri,
        }
      : null,
    reviews: shop.reviews
      .filter((r) => !r.isHidden)
      .map((r) => ({
        id: r.id,
        author: r.authorName,
        photo: r.authorPhotoUrl,
        rating: r.rating,
        text: r.text,
        relativeTime: r.relativeTime,
        googleUrl: r.authorUri ?? shop.connection?.googleMapsUri ?? null,
        isPinned: r.isPinned,
      })),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await getShopDashboardContext(session.shop);
  const formData = await request.formData();

  const payload = {
    layout: String(formData.get("layout") ?? "carousel"),
    accentColor: String(formData.get("accentColor") ?? "#008060"),
    maxReviews: Number(formData.get("maxReviews") ?? 5),
    minRating: Number(formData.get("minRating") ?? 1),
    showPhotos: formData.get("showPhotos") === "true",
    autoplay: formData.get("autoplay") === "true",
    autoplaySpeed: Number(formData.get("autoplaySpeed") ?? 5000),
    showGoogleLogo: formData.get("showGoogleLogo") === "true",
    syncIntervalH: Number(formData.get("syncIntervalH") ?? 12),
    widgetEnabled: formData.get("widgetEnabled") === "true",
  };

  try {
    const saved = await updateWidgetSettings(shop.id, payload, shop.plan);
    return { ok: true, settings: saved };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof PlanLimitError || err instanceof Error
          ? err.message
          : "Failed to save settings",
    };
  }
};

export default function WidgetBuilderPage() {
  const data = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();

  const [form, setForm] = useState({
    layout: data.settings.layout,
    accentColor: data.settings.accentColor,
    maxReviews: data.settings.maxReviews,
    minRating: data.settings.minRating,
    showPhotos: data.settings.showPhotos,
    autoplay: data.settings.autoplay,
    autoplaySpeed: data.settings.autoplaySpeed,
    showGoogleLogo: data.settings.showGoogleLogo,
    syncIntervalH: data.settings.syncIntervalH,
    widgetEnabled: data.settings.widgetEnabled,
  });

  const isSaving = fetcher.state !== "idle";

  useEffect(() => {
    if (!fetcher.data) return;
    if (fetcher.data.ok) {
      shopify.toast.show("Widget settings saved");
    } else if ("error" in fetcher.data && fetcher.data.error) {
      shopify.toast.show(fetcher.data.error, { isError: true });
    }
  }, [fetcher.data, shopify]);

  const handleSave = () => {
    fetcher.submit(
      {
        layout: form.layout,
        accentColor: form.accentColor,
        maxReviews: String(form.maxReviews),
        minRating: String(form.minRating),
        showPhotos: String(form.showPhotos),
        autoplay: String(form.autoplay),
        autoplaySpeed: String(form.autoplaySpeed),
        showGoogleLogo: String(form.showGoogleLogo),
        syncIntervalH: String(form.syncIntervalH),
        widgetEnabled: String(form.widgetEnabled),
      },
      { method: "POST" },
    );
  };

  return (
    <s-page heading="Widget Builder">
      <s-button
        slot="primary-action"
        variant="primary"
        onClick={handleSave}
        {...(isSaving ? { loading: true } : {})}
      >
        Save settings
      </s-button>

      {data.plan.id === "free" && (
        <s-banner
          heading="Free plan limits active"
          tone="info"
        >
          Free plan supports Carousel &amp; Badge layouts, up to 3 reviews, and
          24h auto-sync. Switch to Pro in Plans &amp; Billing to unlock Grid
          layout, 5 reviews, and 6h/12h sync.
        </s-banner>
      )}

      <s-grid gridTemplateColumns="1fr 1.2fr" gap="base" alignItems="start">
        <s-section heading="Configuration">
          <s-stack direction="block" gap="base">
            <s-switch
              label="Enable storefront widget"
              name="widgetEnabled"
              checked={form.widgetEnabled}
              onChange={(e: Event) => {
                const target = e.target as HTMLInputElement;
                setForm((prev) => ({ ...prev, widgetEnabled: target.checked }));
              }}
            ></s-switch>

            <s-select
              label="Default layout"
              name="layout"
              value={form.layout}
              onChange={(e: Event) => {
                const target = e.target as HTMLSelectElement;
                setForm((prev) => ({ ...prev, layout: target.value }));
              }}
            >
              <s-option value="carousel">Carousel</s-option>
              <s-option value="grid">
                Grid {data.plan.id === "free" ? "(Pro)" : ""}
              </s-option>
              <s-option value="badge">Star Rating Badge</s-option>
            </s-select>

            <s-color-field
              label="Accent color"
              name="accentColor"
              value={form.accentColor}
              onChange={(e: Event) => {
                const target = e.target as HTMLInputElement;
                setForm((prev) => ({ ...prev, accentColor: target.value }));
              }}
            ></s-color-field>

            <s-select
              label="Max reviews to display"
              name="maxReviews"
              value={String(form.maxReviews)}
              onChange={(e: Event) => {
                const target = e.target as HTMLSelectElement;
                setForm((prev) => ({
                  ...prev,
                  maxReviews: Number(target.value),
                }));
              }}
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <s-option key={n} value={String(n)}>
                  {n} {n === 1 ? "review" : "reviews"}
                  {n > data.plan.maxDisplayedReviews ? " (Pro)" : ""}
                </s-option>
              ))}
            </s-select>

            <s-select
              label="Minimum star rating"
              name="minRating"
              value={String(form.minRating)}
              onChange={(e: Event) => {
                const target = e.target as HTMLSelectElement;
                setForm((prev) => ({
                  ...prev,
                  minRating: Number(target.value),
                }));
              }}
            >
              <s-option value="1">1 star &amp; up (All)</s-option>
              <s-option value="3">3 stars &amp; up</s-option>
              <s-option value="4">4 stars &amp; up</s-option>
              <s-option value="5">5 stars only</s-option>
            </s-select>

            <s-switch
              label="Show reviewer avatars"
              name="showPhotos"
              checked={form.showPhotos}
              onChange={(e: Event) => {
                const target = e.target as HTMLInputElement;
                setForm((prev) => ({ ...prev, showPhotos: target.checked }));
              }}
            ></s-switch>

            <s-switch
              label="Autoplay carousel"
              name="autoplay"
              checked={form.autoplay}
              onChange={(e: Event) => {
                const target = e.target as HTMLInputElement;
                setForm((prev) => ({ ...prev, autoplay: target.checked }));
              }}
            ></s-switch>

            <s-select
              label="Autoplay speed"
              name="autoplaySpeed"
              value={String(form.autoplaySpeed)}
              onChange={(e: Event) => {
                const target = e.target as HTMLSelectElement;
                setForm((prev) => ({
                  ...prev,
                  autoplaySpeed: Number(target.value),
                }));
              }}
            >
              <s-option value="3000">Fast (3s)</s-option>
              <s-option value="5000">Balanced (5s)</s-option>
              <s-option value="8000">Relaxed (8s)</s-option>
            </s-select>

            <s-switch
              label="Show 'Powered by Google' attribution"
              name="showGoogleLogo"
              checked={form.showGoogleLogo}
              onChange={(e: Event) => {
                const target = e.target as HTMLInputElement;
                setForm((prev) => ({
                  ...prev,
                  showGoogleLogo: target.checked,
                }));
              }}
            ></s-switch>

            <s-select
              label="Auto-sync interval"
              name="syncIntervalH"
              value={String(form.syncIntervalH)}
              onChange={(e: Event) => {
                const target = e.target as HTMLSelectElement;
                setForm((prev) => ({
                  ...prev,
                  syncIntervalH: Number(target.value),
                }));
              }}
            >
              <s-option value="6">
                Every 6 hours {data.plan.id === "free" ? "(Pro)" : ""}
              </s-option>
              <s-option value="12">
                Every 12 hours {data.plan.id === "free" ? "(Pro)" : ""}
              </s-option>
              <s-option value="24">Every 24 hours</s-option>
            </s-select>
          </s-stack>
        </s-section>

        <s-section heading="Live Preview">
          <s-stack direction="block" gap="base">
            <WidgetPreview
              placeName={
                data.connection?.placeName ?? "Demo Store Google Profile"
              }
              rating={data.connection?.rating ?? 4.8}
              totalRatings={data.connection?.totalRatings ?? 128}
              mapsUrl={data.connection?.googleMapsUri ?? null}
              settings={form}
              reviews={data.reviews}
            />
            <s-text color="subdued">
              Preview reflects your current moderation rules (hidden &amp;
              pinned reviews) and live unsaved widget settings.
            </s-text>
          </s-stack>
        </s-section>
      </s-grid>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
