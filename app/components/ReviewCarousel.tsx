import { useState } from "react";
import { ReviewCard, type PreviewReview } from "./ReviewCard";

export function ReviewCarousel({
  reviews,
  showPhotos,
  accentColor,
}: {
  reviews: PreviewReview[];
  showPhotos: boolean;
  accentColor: string;
}) {
  const [index, setIndex] = useState(0);
  const safeIndex = Math.min(index, Math.max(0, reviews.length - 1));
  const current = reviews[safeIndex];

  if (!current) {
    return null;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      <ReviewCard
        review={current}
        showPhotos={showPhotos}
        accentColor={accentColor}
      />
      {reviews.length > 1 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <button
            type="button"
            onClick={() =>
              setIndex((prev) => (prev - 1 + reviews.length) % reviews.length)
            }
            style={{
              border: "1px solid #d1d5db",
              background: "#ffffff",
              borderRadius: "6px",
              padding: "4px 10px",
              cursor: "pointer",
              fontSize: "12px",
            }}
          >
            Prev
          </button>
          <div style={{ display: "flex", gap: "6px" }}>
            {reviews.map((r, i) => (
              <button
                key={r.id}
                type="button"
                aria-label={`Slide ${i + 1}`}
                onClick={() => setIndex(i)}
                style={{
                  width: "8px",
                  height: "8px",
                  borderRadius: "50%",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  background: i === safeIndex ? accentColor : "#d1d5db",
                }}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => setIndex((prev) => (prev + 1) % reviews.length)}
            style={{
              border: "1px solid #d1d5db",
              background: "#ffffff",
              borderRadius: "6px",
              padding: "4px 10px",
              cursor: "pointer",
              fontSize: "12px",
            }}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
