import { getEnv } from "../lib/env.server";

const PLACES_BASE = "https://places.googleapis.com/v1";

export type PlacesErrorCode =
  | "missing_key"
  | "invalid_key"
  | "quota_exceeded"
  | "not_found"
  | "network"
  | "unknown";

export class PlacesError extends Error {
  readonly code: PlacesErrorCode;
  readonly status: number;
  readonly retryable: boolean;

  constructor(
    message: string,
    status: number,
    code?: PlacesErrorCode,
    retryable?: boolean,
  ) {
    super(message);
    this.name = "PlacesError";
    this.status = status;
    this.code = code ?? mapStatusToCode(status, message);
    this.retryable =
      retryable ??
      (this.code === "quota_exceeded" ||
        this.code === "network" ||
        status >= 500);
  }
}

function mapStatusToCode(status: number, message: string): PlacesErrorCode {
  const lower = message.toLowerCase();
  if (status === 401 || status === 403 || lower.includes("api key")) {
    return "invalid_key";
  }
  if (status === 429 || lower.includes("quota") || lower.includes("rate")) {
    return "quota_exceeded";
  }
  if (status === 404 || (status === 400 && lower.includes("not found"))) {
    return "not_found";
  }
  return "unknown";
}

export interface PlaceCandidate {
  id: string;
  displayName?: { text?: string; languageCode?: string };
  formattedAddress?: string;
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
}

export interface GooglePlaceReview {
  name: string;
  relativePublishTimeDescription?: string;
  rating?: number;
  text?: { text?: string; languageCode?: string };
  originalText?: { text?: string; languageCode?: string };
  authorAttribution?: {
    displayName?: string;
    uri?: string;
    photoUri?: string;
  };
  publishTime?: string;
}

export interface PlaceDetailsResponse {
  id: string;
  displayName?: { text?: string; languageCode?: string };
  formattedAddress?: string;
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  reviews?: GooglePlaceReview[];
}

export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
}

function resolveApiKey(apiKeyOverride?: string | null): string {
  const key = apiKeyOverride?.trim() || getEnv().GOOGLE_MAPS_API_KEY.trim();
  if (!key) {
    throw new PlacesError(
      "Google Maps API key is not configured. Add GOOGLE_MAPS_API_KEY in .env or provide a custom key in Connect.",
      400,
      "missing_key",
      false,
    );
  }
  return key;
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 400;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const isRetryable =
        err instanceof PlacesError
          ? err.retryable
          : err instanceof TypeError; // fetch network errors
      if (!isRetryable || attempt >= maxAttempts) {
        if (err instanceof PlacesError) throw err;
        throw new PlacesError(
          err instanceof Error ? err.message : "Network error calling Google Places API",
          503,
          "network",
          true,
        );
      }
      const jitter = Math.floor(Math.random() * 150);
      const delay = baseDelayMs * Math.pow(2, attempt - 1) + jitter;
      await sleep(delay);
    }
  }

  throw lastError;
}

async function readPlacesErrorMessage(
  res: Response,
  fallback: string,
): Promise<string> {
  const raw = await res.text();
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed.error?.message) return parsed.error.message;
  } catch {
    // Plain text error body
  }
  return raw;
}

export async function searchPlaces(
  query: string,
  apiKeyOverride?: string | null,
  retryOptions?: RetryOptions,
): Promise<PlaceCandidate[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const apiKey = resolveApiKey(apiKeyOverride);
  const languageCode = getEnv().GOOGLE_PLACES_LOCALE || "en";

  return withRetry(async () => {
    const res = await fetch(`${PLACES_BASE}/places:searchText`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask":
          "places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.googleMapsUri",
      },
      body: JSON.stringify({
        textQuery: trimmed,
        maxResultCount: 5,
        languageCode,
      }),
    });

    if (!res.ok) {
      const msg = await readPlacesErrorMessage(
        res,
        `Places search failed (${res.status})`,
      );
      throw new PlacesError(msg, res.status);
    }

    const data = (await res.json()) as { places?: PlaceCandidate[] };
    return data.places ?? [];
  }, retryOptions);
}

export async function getPlaceDetails(
  placeId: string,
  apiKeyOverride?: string | null,
  retryOptions?: RetryOptions,
): Promise<PlaceDetailsResponse> {
  const cleanId = placeId.trim();
  if (!cleanId) {
    throw new PlacesError("Place ID is required", 400, "not_found", false);
  }

  const apiKey = resolveApiKey(apiKeyOverride);
  const languageCode = getEnv().GOOGLE_PLACES_LOCALE || "en";
  const fields = [
    "id",
    "displayName",
    "formattedAddress",
    "rating",
    "userRatingCount",
    "googleMapsUri",
    "reviews",
  ].join(",");

  return withRetry(async () => {
    const res = await fetch(
      `${PLACES_BASE}/places/${encodeURIComponent(cleanId)}?languageCode=${encodeURIComponent(languageCode)}`,
      {
        headers: {
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": fields,
        },
        cache: "no-store",
      },
    );

    if (!res.ok) {
      const msg = await readPlacesErrorMessage(
        res,
        `Place details failed (${res.status})`,
      );
      throw new PlacesError(msg, res.status);
    }

    return (await res.json()) as PlaceDetailsResponse;
  }, retryOptions);
}
