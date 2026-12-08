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
import db from "../db.server";
import { getShopDashboardContext } from "../services/shop.service";
import { getPlanDefinition } from "../services/billing.service";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await getShopDashboardContext(session.shop);
  const plan = getPlanDefinition(shop.plan);

  return {
    plan,
    placeName: shop.connection?.placeName ?? null,
    reviews: shop.reviews.map((r) => ({
      id: r.id,
      authorName: r.authorName,
      rating: r.rating,
      text: r.text,
      relativeTime: r.relativeTime,
      isHidden: r.isHidden,
      isPinned: r.isPinned,
      authorUri: r.authorUri,
      fetchedAt: r.fetchedAt.toISOString(),
    })),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await getShopDashboardContext(session.shop);
  const plan = getPlanDefinition(shop.plan);
  const formData = await request.formData();

  const reviewId = String(formData.get("reviewId") ?? "");
  const operation = String(formData.get("operation") ?? "");

  const existing = await db.review.findFirst({
    where: { id: reviewId, shopId: shop.id },
  });
  if (!existing) {
    return { ok: false, error: "Review not found" };
  }

  if (operation === "toggle_hide") {
    await db.review.update({
      where: { id: existing.id },
      data: { isHidden: !existing.isHidden },
    });
    return {
      ok: true,
      message: existing.isHidden ? "Review restored" : "Review hidden from storefront",
    };
  }

  if (operation === "toggle_pin") {
    if (!existing.isPinned && !plan.allowPinning) {
      return {
        ok: false,
        error: "Pinning reviews requires the Pro plan.",
      };
    }
    await db.review.update({
      where: { id: existing.id },
      data: { isPinned: !existing.isPinned },
    });
    return {
      ok: true,
      message: existing.isPinned ? "Review unpinned" : "Review pinned to top",
    };
  }

  return { ok: false, error: "Unsupported operation" };
};

export default function ReviewsModerationPage() {
  const data = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();
  const [filter, setFilter] = useState<"all" | "visible" | "hidden" | "pinned">(
    "all",
  );

  useEffect(() => {
    if (!fetcher.data) return;
    if (fetcher.data.ok && "message" in fetcher.data && fetcher.data.message) {
      shopify.toast.show(fetcher.data.message);
    } else if (!fetcher.data.ok && "error" in fetcher.data && fetcher.data.error) {
      shopify.toast.show(fetcher.data.error, { isError: true });
    }
  }, [fetcher.data, shopify]);

  const filtered = data.reviews.filter((r) => {
    if (filter === "visible") return !r.isHidden;
    if (filter === "hidden") return r.isHidden;
    if (filter === "pinned") return r.isPinned;
    return true;
  });

  const runOperation = (reviewId: string, operation: "toggle_hide" | "toggle_pin") => {
    fetcher.submit({ reviewId, operation }, { method: "POST" });
  };

  return (
    <s-page heading="Reviews Moderation">
      <s-section heading={data.placeName ? `Reviews for ${data.placeName}` : "Synced Google Reviews"}>
        <s-stack direction="block" gap="base">
          <s-stack direction="inline" gap="small-200">
            {(["all", "visible", "hidden", "pinned"] as const).map((tab) => (
              <s-button
                key={tab}
                variant={filter === tab ? "primary" : "secondary"}
                onClick={() => setFilter(tab)}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </s-button>
            ))}
          </s-stack>

          {filtered.length === 0 ? (
            <s-paragraph color="subdued">
              {data.reviews.length === 0
                ? "No reviews synced yet. Connect a Google Place first."
                : "No reviews match this filter."}
            </s-paragraph>
          ) : (
            <s-table variant="auto">
              <s-table-header-row>
                <s-table-header listSlot="primary">Author</s-table-header>
                <s-table-header>Rating</s-table-header>
                <s-table-header>Review</s-table-header>
                <s-table-header>Status</s-table-header>
                <s-table-header>Actions</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {filtered.map((review) => (
                  <s-table-row key={review.id}>
                    <s-table-cell>
                      <s-stack direction="block" gap="small-100">
                        <s-text type="strong">{review.authorName}</s-text>
                        <s-text color="subdued">
                          {review.relativeTime ?? "Recent"}
                        </s-text>
                      </s-stack>
                    </s-table-cell>
                    <s-table-cell>{review.rating} / 5</s-table-cell>
                    <s-table-cell>
                      <s-text>
                        {review.text.length > 140
                          ? `${review.text.slice(0, 140)}…`
                          : review.text || "—"}
                      </s-text>
                    </s-table-cell>
                    <s-table-cell>
                      <s-stack direction="inline" gap="small-100">
                        <s-badge tone={review.isHidden ? "neutral" : "success"}>
                          {review.isHidden ? "Hidden" : "Visible"}
                        </s-badge>
                        {review.isPinned && (
                          <s-badge tone="info">Pinned</s-badge>
                        )}
                      </s-stack>
                    </s-table-cell>
                    <s-table-cell>
                      <s-stack direction="inline" gap="small-100">
                        <s-button
                          variant="secondary"
                          onClick={() => runOperation(review.id, "toggle_pin")}
                        >
                          {review.isPinned ? "Unpin" : "Pin"}
                        </s-button>
                        <s-button
                          variant={review.isHidden ? "primary" : "tertiary"}
                          onClick={() => runOperation(review.id, "toggle_hide")}
                        >
                          {review.isHidden ? "Restore" : "Hide"}
                        </s-button>
                      </s-stack>
                    </s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          )}
        </s-stack>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
