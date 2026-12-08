import { StarRating } from "./StarRating";

export interface PreviewReview {
  id: string;
  author: string;
  photo: string | null;
  rating: number;
  text: string;
  relativeTime: string | null;
  googleUrl: string | null;
  isPinned?: boolean;
}

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "G";
}

export function ReviewCard({
  review,
  showPhotos,
  accentColor,
}: {
  review: PreviewReview;
  showPhotos: boolean;
  accentColor: string;
}) {
  return (
    <article
      style={{
        background: "#ffffff",
        border: "1px solid #e5e7eb",
        borderRadius: "12px",
        padding: "16px",
        display: "flex",
        flexDirection: "column",
        gap: "10px",
        boxShadow: "0 1px 2px rgba(0, 0, 0, 0.04)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
        {showPhotos &&
          (review.photo ? (
            <img
              src={review.photo}
              alt={review.author}
              width={36}
              height={36}
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "50%",
                objectFit: "cover",
                flexShrink: 0,
              }}
            />
          ) : (
            <div
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "50%",
                background: accentColor,
                color: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 600,
                fontSize: "13px",
                flexShrink: 0,
              }}
            >
              {getInitials(review.author)}
            </div>
          ))}
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              fontWeight: 600,
              fontSize: "14px",
              color: "#111827",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {review.author}
          </div>
          <div style={{ fontSize: "12px", color: "#6b7280" }}>
            {review.relativeTime ?? "Verified Google review"}
          </div>
        </div>
        {review.isPinned && (
          <span
            style={{
              fontSize: "11px",
              fontWeight: 600,
              padding: "2px 8px",
              borderRadius: "999px",
              background: "#ecfdf5",
              color: accentColor,
            }}
          >
            Pinned
          </span>
        )}
      </div>

      <StarRating rating={review.rating} size={15} />

      <p
        style={{
          margin: 0,
          fontSize: "13px",
          lineHeight: 1.5,
          color: "#374151",
          display: "-webkit-box",
          WebkitLineClamp: 4,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
        }}
      >
        {review.text || "Rated without a written comment."}
      </p>
    </article>
  );
}
