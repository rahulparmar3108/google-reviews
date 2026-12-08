export function StarRating({
  rating,
  size = 16,
  color = "#fbbc04",
}: {
  rating: number;
  size?: number;
  color?: string;
}) {
  const rounded = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span
      aria-label={`${rating} out of 5 stars`}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "2px",
        lineHeight: 1,
      }}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <svg
          key={star}
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill={star <= rounded ? color : "#e0e0e0"}
          aria-hidden="true"
        >
          <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
        </svg>
      ))}
    </span>
  );
}
