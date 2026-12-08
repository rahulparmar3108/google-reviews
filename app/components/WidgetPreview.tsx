import { ReviewCard, type PreviewReview } from "./ReviewCard";
import { ReviewCarousel } from "./ReviewCarousel";
import { StarRating } from "./StarRating";

export interface WidgetPreviewProps {
  placeName: string;
  rating: number | null;
  totalRatings: number | null;
  mapsUrl: string | null;
  settings: {
    layout: string;
    accentColor: string;
    maxReviews: number;
    minRating: number;
    showPhotos: boolean;
    showGoogleLogo: boolean;
    widgetEnabled: boolean;
  };
  reviews: PreviewReview[];
}

const SAMPLE_PREVIEW_REVIEWS: PreviewReview[] = [
  {
    id: "sample-1",
    author: "Ava Martinez",
    photo: null,
    rating: 5,
    text: "Fantastic quality and super fast delivery. Looks even better in person!",
    relativeTime: "2 weeks ago",
    googleUrl: "https://maps.google.com",
    isPinned: true,
  },
  {
    id: "sample-2",
    author: "Liam Chen",
    photo: null,
    rating: 5,
    text: "Helpful customer support and seamless checkout experience.",
    relativeTime: "1 month ago",
    googleUrl: "https://maps.google.com",
  },
  {
    id: "sample-3",
    author: "Priya Nair",
    photo: null,
    rating: 4,
    text: "Great packaging and clear communication from start to finish.",
    relativeTime: "1 month ago",
    googleUrl: "https://maps.google.com",
  },
];

export function WidgetPreview({
  placeName,
  rating,
  totalRatings,
  mapsUrl,
  settings,
  reviews,
}: WidgetPreviewProps) {
  const sourceReviews =
    reviews.length > 0 ? reviews : SAMPLE_PREVIEW_REVIEWS;
  const filtered = sourceReviews
    .filter((r) => r.rating >= settings.minRating)
    .slice(0, settings.maxReviews);

  const displayRating = rating ?? 4.8;
  const displayTotal = totalRatings ?? 128;

  return (
    <div
      style={{
        background: "#f9fafb",
        border: "1px solid #e5e7eb",
        borderRadius: "12px",
        padding: "16px",
        opacity: settings.widgetEnabled ? 1 : 0.6,
      }}
    >
      {!settings.widgetEnabled && (
        <div
          style={{
            marginBottom: "10px",
            padding: "6px 10px",
            background: "#fef3c7",
            color: "#92400e",
            borderRadius: "6px",
            fontSize: "12px",
            fontWeight: 500,
          }}
        >
          Widget is currently disabled on storefront
        </div>
      )}

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          marginBottom: "14px",
        }}
      >
        <div>
          <div style={{ fontWeight: 700, fontSize: "15px", color: "#111827" }}>
            {placeName || "Your Google Business"}
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              marginTop: "2px",
            }}
          >
            <span style={{ fontWeight: 700, fontSize: "14px" }}>
              {displayRating.toFixed(1)}
            </span>
            <StarRating rating={displayRating} size={15} />
            <span style={{ fontSize: "12px", color: "#6b7280" }}>
              ({displayTotal} Google reviews)
            </span>
          </div>
        </div>
        {mapsUrl && (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noreferrer"
            style={{
              fontSize: "12px",
              fontWeight: 600,
              color: settings.accentColor,
              textDecoration: "none",
            }}
          >
            View all on Google →
          </a>
        )}
      </div>

      {settings.layout === "badge" ? (
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "10px",
            background: "#ffffff",
            border: `2px solid ${settings.accentColor}`,
            borderRadius: "999px",
            padding: "8px 14px",
          }}
        >
          <span style={{ fontWeight: 700, fontSize: "14px" }}>G</span>
          <StarRating rating={displayRating} size={14} />
          <span style={{ fontSize: "13px", fontWeight: 600 }}>
            {displayRating.toFixed(1)} ({displayTotal})
          </span>
        </div>
      ) : filtered.length === 0 ? (
        <div
          style={{
            padding: "20px",
            textAlign: "center",
            background: "#ffffff",
            borderRadius: "8px",
            color: "#6b7280",
            fontSize: "13px",
          }}
        >
          No reviews match the minimum {settings.minRating}-star filter.
        </div>
      ) : settings.layout === "grid" ? (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: "12px",
          }}
        >
          {filtered.map((r) => (
            <ReviewCard
              key={r.id}
              review={r}
              showPhotos={settings.showPhotos}
              accentColor={settings.accentColor}
            />
          ))}
        </div>
      ) : (
        <ReviewCarousel
          reviews={filtered}
          showPhotos={settings.showPhotos}
          accentColor={settings.accentColor}
        />
      )}

      {settings.showGoogleLogo && (
        <div
          style={{
            marginTop: "12px",
            fontSize: "11px",
            color: "#6b7280",
            display: "flex",
            justifyContent: "flex-end",
          }}
        >
          Powered by Google
        </div>
      )}
    </div>
  );
}
