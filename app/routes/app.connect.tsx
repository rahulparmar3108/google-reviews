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
import { isGoogleApiConfigured } from "../lib/env.server";
import { searchPlaces, type PlaceCandidate } from "../services/places.server";
import { connectPlace, disconnectPlace } from "../services/sync.service";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await getShopDashboardContext(session.shop);

  return {
    hasServerApiKey: isGoogleApiConfigured(null),
    connection: shop.connection
      ? {
        placeId: shop.connection.placeId,
        placeName: shop.connection.placeName,
        formattedAddress: shop.connection.formattedAddress,
        rating: shop.connection.rating,
        totalRatings: shop.connection.totalRatings,
        lastSyncedAt: shop.connection.lastSyncedAt?.toISOString() ?? null,
      }
      : null,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await getShopDashboardContext(session.shop);
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");

  if (intent === "search") {
    const query = String(formData.get("query") ?? "");
    try {
      const candidates = await searchPlaces(query);
      return { intent: "search", ok: true, candidates };
    } catch (err) {
      return {
        intent: "search",
        ok: false,
        error: err instanceof Error ? err.message : "Place search failed",
        candidates: [] as PlaceCandidate[],
      };
    }
  }

  if (intent === "connect") {
    const placeId = String(formData.get("placeId") ?? "").trim();
    if (!placeId) {
      return { intent: "connect", ok: false, error: "Place ID is required" };
    }
    try {
      const result = await connectPlace(shop.id, placeId);
      return { intent: "connect", ok: true, result };
    } catch (err) {
      return {
        intent: "connect",
        ok: false,
        error: err instanceof Error ? err.message : "Failed to connect place",
      };
    }
  }

  if (intent === "disconnect") {
    await disconnectPlace(shop.id);
    return { intent: "disconnect", ok: true };
  }

  return { intent, ok: false, error: "Unknown action" };
};

export default function ConnectPage() {
  const data = useLoaderData<typeof loader>();
  const searchFetcher = useFetcher<typeof action>();
  const connectFetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();

  const [query, setQuery] = useState("");
  const [manualPlaceId, setManualPlaceId] = useState(
    data.connection?.placeId ?? "",
  );

  const isSearching = searchFetcher.state !== "idle";
  const isConnecting = connectFetcher.state !== "idle";

  // Debounced place search when typing >= 3 characters
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3) return;
    const timer = setTimeout(() => {
      searchFetcher.submit(
        { intent: "search", query: trimmed },
        { method: "POST" },
      );
    }, 450);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  useEffect(() => {
    const res = connectFetcher.data;
    if (!res) return;
    if (res.ok && res.intent === "connect" && "result" in res && res.result) {
      if (res.result.fetched === 0) {
        shopify.toast.show(
          "Place connected, but Google returned 0 individual reviews. Check Dashboard to load sample reviews for dev testing.",
        );
      } else {
        shopify.toast.show(
          `Connected! Synced ${res.result.fetched} Google reviews.`,
        );
      }
    } else if (res.ok && res.intent === "disconnect") {
      shopify.toast.show("Disconnected Google Place and cleared reviews.");
    } else if (!res.ok && "error" in res && res.error) {
      shopify.toast.show(res.error, { isError: true });
    }
  }, [connectFetcher.data, shopify]);

  const candidates: PlaceCandidate[] =
    searchFetcher.data &&
      searchFetcher.data.intent === "search" &&
      "candidates" in searchFetcher.data &&
      searchFetcher.data.candidates
      ? searchFetcher.data.candidates
      : [];

  const searchError =
    searchFetcher.data &&
      searchFetcher.data.intent === "search" &&
      !searchFetcher.data.ok &&
      "error" in searchFetcher.data
      ? searchFetcher.data.error
      : null;

  return (
    <s-page heading="Connect Google Place">
      {!data.hasServerApiKey && (
        <s-banner
          heading="No server GOOGLE_MAPS_API_KEY configured"
          tone="warning"
        >
          Add <code>GOOGLE_MAPS_API_KEY</code> in your <code>.env</code> file
          (with Places API New enabled) and restart the dev server.
        </s-banner>
      )}

      {data.connection && (
        <s-section heading="Currently connected business">
          <s-grid gridTemplateColumns="1fr auto" gap="base" alignItems="center">
            <s-stack direction="block" gap="small-100">
              <s-heading>{data.connection.placeName}</s-heading>
              <s-text color="subdued">
                {data.connection.formattedAddress || data.connection.placeId}
              </s-text>
              <s-text>
                Place ID: <code>{data.connection.placeId}</code> • Rating:{" "}
                {data.connection.rating ?? "—"} (
                {data.connection.totalRatings ?? 0} reviews)
              </s-text>
            </s-stack>
            <s-button
              tone="critical"
              variant="secondary"
              onClick={() => {
                setManualPlaceId("");
                connectFetcher.submit(
                  { intent: "disconnect" },
                  { method: "POST" },
                );
              }}
              {...(isConnecting ? { disabled: true } : {})}
            >
              Disconnect
            </s-button>
          </s-grid>
        </s-section>
      )}

      <s-section heading="Option 1: Search your business on Google">
        <s-stack direction="block" gap="base">
          <s-grid gridTemplateColumns="1fr auto" gap="base" alignItems="end">
            <s-text-field
              label="Business name &amp; city"
              name="query"
              value={query}
              placeholder="e.g. Blue Bottle Coffee San Francisco"
              onInput={(e: Event) => {
                const target = e.target as HTMLInputElement;
                setQuery(target.value);
              }}
            ></s-text-field>
            <s-button
              variant="primary"
              onClick={() =>
                searchFetcher.submit(
                  { intent: "search", query },
                  { method: "POST" },
                )
              }
              {...(isSearching ? { loading: true } : {})}
            >
              Search
            </s-button>
          </s-grid>

          {searchError && (
            <s-banner heading="Search failed" tone="critical">
              {searchError}
            </s-banner>
          )}

          {candidates.length > 0 && (
            <s-stack direction="block" gap="small-200">
              {candidates.map((place) => (
                <s-box
                  key={place.id}
                  padding="base"
                  borderWidth="base"
                  borderRadius="base"
                >
                  <s-grid
                    gridTemplateColumns="1fr auto"
                    gap="base"
                    alignItems="center"
                  >
                    <s-stack direction="block" gap="small-100">
                      <s-heading>
                        {place.displayName?.text ?? place.id}
                      </s-heading>
                      <s-text color="subdued">
                        {place.formattedAddress ?? "Address unavailable"}
                      </s-text>
                      <s-text>
                        Rating: {place.rating ?? "—"} (
                        {place.userRatingCount ?? 0} reviews) • ID:{" "}
                        <code>{place.id}</code>
                      </s-text>
                    </s-stack>
                    <s-button
                      variant="primary"
                      onClick={() =>
                        connectFetcher.submit(
                          {
                            intent: "connect",
                            placeId: place.id,
                          },
                          { method: "POST" },
                        )
                      }
                      {...(isConnecting ? { loading: true } : {})}
                    >
                      Connect
                    </s-button>
                  </s-grid>
                </s-box>
              ))}
            </s-stack>
          )}
        </s-stack>
      </s-section>

      <s-section heading="Option 2: Paste Google Place ID directly">
        <s-stack direction="block" gap="base">
          <s-grid gridTemplateColumns="1fr auto" gap="base" alignItems="end">
            <s-text-field
              label="Google Place ID"
              name="placeId"
              value={manualPlaceId}
              placeholder="e.g. ChIJN1t_tDeuEmsRUsoyG83frY4"
              onInput={(e: Event) => {
                const target = e.target as HTMLInputElement;
                setManualPlaceId(target.value);
              }}
            ></s-text-field>
            <s-button
              variant="primary"
              onClick={() =>
                connectFetcher.submit(
                  {
                    intent: "connect",
                    placeId: manualPlaceId,
                  },
                  { method: "POST" },
                )
              }
              {...(isConnecting ? { loading: true } : {})}
            >
              Connect &amp; sync
            </s-button>
          </s-grid>

          <s-text color="subdued">
            Google Places API (New) returns up to 5 top reviews per location.
          </s-text>
        </s-stack>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
