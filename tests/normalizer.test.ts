import { describe, expect, it } from "vitest";
import { normalizeReview } from "../app/services/google-reviews.normalizer";

describe("normalizeReview", () => {
  it("maps Google Places review fields into internal Review shape", () => {
    const normalized = normalizeReview({
      name: "places/abc/reviews/rev-1",
      rating: 5,
      text: { text: "  Great coffee!  ", languageCode: "en" },
      relativePublishTimeDescription: "2 weeks ago",
      publishTime: "2026-11-18T10:12:00Z",
      authorAttribution: {
        displayName: "Ava M.",
        photoUri: "https://lh3.googleusercontent.com/a/avatar.jpg",
        uri: "https://www.google.com/maps/contrib/123",
      },
    });

    expect(normalized).toEqual({
      googleReviewId: "places/abc/reviews/rev-1",
      authorName: "Ava M.",
      authorPhotoUrl: "https://lh3.googleusercontent.com/a/avatar.jpg",
      authorUri: "https://www.google.com/maps/contrib/123",
      rating: 5,
      text: "Great coffee!",
      language: "en",
      relativeTime: "2 weeks ago",
      publishTime: new Date("2026-11-18T10:12:00Z"),
    });
  });

  it("handles missing author attribution, invalid date, and out-of-range rating", () => {
    const normalized = normalizeReview({
      name: "places/abc/reviews/rev-2",
      rating: 8,
      originalText: { text: "Translated text", languageCode: "es" },
      publishTime: "not-a-date",
    });

    expect(normalized.authorName).toBe("Google user");
    expect(normalized.rating).toBe(5);
    expect(normalized.text).toBe("Translated text");
    expect(normalized.language).toBe("es");
    expect(normalized.publishTime).toBeNull();
  });
});
