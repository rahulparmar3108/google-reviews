(() => {
  const MAX_TEXT_LENGTH = 180;
  const shopPayloadPromises = new Map();

  function fetchShopReviews(shopDomain) {
    if (!shopPayloadPromises.has(shopDomain)) {
      const url = `/apps/reviews?shop=${encodeURIComponent(shopDomain)}`;
      const promise = fetch(url, {
        headers: { Accept: "application/json" },
      }).then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      });
      shopPayloadPromises.set(shopDomain, promise);
    }
    return shopPayloadPromises.get(shopDomain);
  }

  function createStars(rating) {
    const wrap = document.createElement("span");
    wrap.className = "gr-stars";
    wrap.setAttribute("aria-label", `${rating} out of 5 stars`);
    const filledCount = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));

    for (let i = 1; i <= 5; i += 1) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute(
        "class",
        i <= filledCount ? "gr-star gr-star--filled" : "gr-star",
      );
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute(
        "d",
        "M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z",
      );
      svg.appendChild(path);
      wrap.appendChild(svg);
    }
    return wrap;
  }

  function getInitials(name) {
    const parts = String(name || "G")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2);
    return parts.map((p) => p[0].toUpperCase()).join("") || "G";
  }

  function createAvatarFallback(name) {
    const fallback = document.createElement("div");
    fallback.className = "gr-avatar-fallback";
    fallback.setAttribute("aria-hidden", "true");
    fallback.textContent = getInitials(name);
    return fallback;
  }

  function createReviewCard(review, showPhotos) {
    const card = document.createElement("article");
    card.className = "gr-card";

    const header = document.createElement("div");
    header.className = "gr-card-header";

    if (showPhotos) {
      if (review.photo) {
        const img = document.createElement("img");
        img.className = "gr-avatar";
        img.src = review.photo;
        img.alt = review.author || "Reviewer avatar";
        img.width = 38;
        img.height = 38;
        img.loading = "lazy";
        img.addEventListener("error", () => {
          img.replaceWith(createAvatarFallback(review.author));
        });
        header.appendChild(img);
      } else {
        header.appendChild(createAvatarFallback(review.author));
      }
    }

    const meta = document.createElement("div");
    meta.className = "gr-author-meta";

    const author = document.createElement("div");
    author.className = "gr-author-name";
    author.setAttribute("dir", "auto");
    author.textContent = review.author || "Google user";
    meta.appendChild(author);

    if (review.relativeTime) {
      const date = document.createElement("div");
      date.className = "gr-date";
      date.textContent = review.relativeTime;
      meta.appendChild(date);
    }

    header.appendChild(meta);
    card.appendChild(header);
    card.appendChild(createStars(review.rating));

    const fullText = String(review.text || "").trim();
    const textEl = document.createElement("p");
    textEl.className = "gr-text";
    textEl.setAttribute("dir", "auto");

    if (fullText.length > MAX_TEXT_LENGTH) {
      let expanded = false;
      const truncated = `${fullText.slice(0, MAX_TEXT_LENGTH).trimEnd()}…`;
      textEl.textContent = truncated;
      card.appendChild(textEl);

      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "gr-read-more";
      toggleBtn.textContent = "Read more";
      toggleBtn.setAttribute("aria-expanded", "false");
      toggleBtn.addEventListener("click", () => {
        expanded = !expanded;
        textEl.textContent = expanded ? fullText : truncated;
        toggleBtn.textContent = expanded ? "Show less" : "Read more";
        toggleBtn.setAttribute("aria-expanded", String(expanded));
      });
      card.appendChild(toggleBtn);
    } else {
      textEl.textContent = fullText || "Rated without a written comment.";
      card.appendChild(textEl);
    }

    return card;
  }

  function renderSummary(summaryEl, place) {
    if (!summaryEl || !place) return;
    summaryEl.textContent = "";

    const left = document.createElement("div");
    left.className = "gr-summary-left";

    if (typeof place.rating === "number") {
      const score = document.createElement("span");
      score.className = "gr-score";
      score.textContent = place.rating.toFixed(1);
      left.appendChild(score);
      left.appendChild(createStars(place.rating));
    }

    if (typeof place.totalRatings === "number") {
      const total = document.createElement("span");
      total.className = "gr-total";
      total.textContent = `(${place.totalRatings} Google reviews)`;
      left.appendChild(total);
    }

    summaryEl.appendChild(left);

    if (place.mapsUrl) {
      const link = document.createElement("a");
      link.className = "gr-google-link";
      link.href = place.mapsUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "View all on Google";
      summaryEl.appendChild(link);
    }
  }

  function renderBadge(trackEl, place) {
    trackEl.textContent = "";
    const pill = document.createElement("a");
    pill.className = "gr-badge-pill";
    if (place?.mapsUrl) {
      pill.href = place.mapsUrl;
      pill.target = "_blank";
      pill.rel = "noopener noreferrer";
    } else {
      pill.href = "#";
    }

    const mark = document.createElement("span");
    mark.className = "gr-google-mark";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = "G";
    pill.appendChild(mark);

    const ratingVal = typeof place?.rating === "number" ? place.rating : 5;
    pill.appendChild(createStars(ratingVal));

    const label = document.createElement("span");
    const countText =
      typeof place?.totalRatings === "number" ? ` (${place.totalRatings})` : "";
    label.textContent = `${ratingVal.toFixed(1)}${countText}`;
    pill.appendChild(label);

    trackEl.appendChild(pill);
  }

  function renderCarousel(trackEl, reviews, showPhotos, autoplay, autoplaySpeed) {
    trackEl.textContent = "";
    const container = document.createElement("div");
    container.className = "gr-carousel";
    container.tabIndex = 0;
    container.setAttribute("role", "region");
    container.setAttribute("aria-roledescription", "carousel");
    container.setAttribute("aria-label", "Google customer reviews");

    const stage = document.createElement("div");
    container.appendChild(stage);

    let index = 0;
    let timerId = null;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const dots = [];

    function updateSlide(nextIndex) {
      index = (nextIndex + reviews.length) % reviews.length;
      stage.textContent = "";
      stage.appendChild(createReviewCard(reviews[index], showPhotos));
      dots.forEach((dot, i) => {
        dot.setAttribute("aria-selected", String(i === index));
      });
    }

    if (reviews.length > 1) {
      const controls = document.createElement("div");
      controls.className = "gr-carousel-controls";

      const prevBtn = document.createElement("button");
      prevBtn.type = "button";
      prevBtn.className = "gr-nav-btn";
      prevBtn.setAttribute("aria-label", "Previous review");
      prevBtn.textContent = "Prev";
      prevBtn.addEventListener("click", () => updateSlide(index - 1));

      const dotsWrap = document.createElement("div");
      dotsWrap.className = "gr-dots";
      dotsWrap.setAttribute("role", "tablist");
      reviews.forEach((r, i) => {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = "gr-dot";
        dot.setAttribute("role", "tab");
        dot.setAttribute("aria-label", `Review ${i + 1}`);
        dot.addEventListener("click", () => updateSlide(i));
        dots.push(dot);
        dotsWrap.appendChild(dot);
      });

      const nextBtn = document.createElement("button");
      nextBtn.type = "button";
      nextBtn.className = "gr-nav-btn";
      nextBtn.setAttribute("aria-label", "Next review");
      nextBtn.textContent = "Next";
      nextBtn.addEventListener("click", () => updateSlide(index + 1));

      controls.appendChild(prevBtn);
      controls.appendChild(dotsWrap);
      controls.appendChild(nextBtn);
      container.appendChild(controls);

      container.addEventListener("keydown", (e) => {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          updateSlide(index - 1);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          updateSlide(index + 1);
        }
      });

      let touchStartX = 0;
      stage.addEventListener(
        "touchstart",
        (e) => {
          touchStartX = e.changedTouches[0]?.clientX ?? 0;
        },
        { passive: true },
      );
      stage.addEventListener(
        "touchend",
        (e) => {
          const deltaX = (e.changedTouches[0]?.clientX ?? 0) - touchStartX;
          if (Math.abs(deltaX) > 40) {
            updateSlide(deltaX < 0 ? index + 1 : index - 1);
          }
        },
        { passive: true },
      );

      const startAutoplay = () => {
        if (!autoplay || reducedMotion || timerId !== null) return;
        timerId = window.setInterval(
          () => updateSlide(index + 1),
          autoplaySpeed || 5000,
        );
      };
      const stopAutoplay = () => {
        if (timerId !== null) {
          window.clearInterval(timerId);
          timerId = null;
        }
      };

      container.addEventListener("mouseenter", stopAutoplay);
      container.addEventListener("mouseleave", startAutoplay);
      container.addEventListener("focusin", stopAutoplay);
      container.addEventListener("focusout", startAutoplay);
      startAutoplay();
    }

    updateSlide(0);
    trackEl.appendChild(container);
  }

  function renderWidget(el, data) {
    const trackEl = el.querySelector("[data-gr-track]");
    const summaryEl = el.querySelector("[data-gr-summary]");
    const footerEl = el.querySelector("[data-gr-footer]");
    if (!trackEl) return;

    if (!data?.enabled || !data?.place) {
      el.hidden = true;
      return;
    }

    const mode = el.dataset.grMode || data.settings?.layout || "carousel";
    if (footerEl && data.settings?.showGoogleLogo === false) {
      footerEl.hidden = true;
    }

    if (mode === "badge" || mode === "floating") {
      renderBadge(trackEl, data.place);
      return;
    }

    renderSummary(summaryEl, data.place);

    const minRating = Number(el.dataset.minRating || data.settings?.minRating || 1);
    const maxReviews = Number(el.dataset.maxReviews || data.settings?.maxReviews || 5);
    const showPhotos = data.settings?.showPhotos !== false;
    const autoplay =
      el.dataset.autoplay !== "false" && data.settings?.autoplay !== false;
    const autoplaySpeed = Number(data.settings?.autoplaySpeed || 5000);

    const reviews = (data.reviews || [])
      .filter((r) => Number(r.rating) >= minRating)
      .slice(0, maxReviews);

    if (reviews.length === 0) {
      trackEl.textContent = "";
      const empty = document.createElement("div");
      empty.className = "gr-empty";
      empty.textContent = "No reviews available to display yet.";
      trackEl.appendChild(empty);
      return;
    }

    if (mode === "grid") {
      trackEl.textContent = "";
      const grid = document.createElement("div");
      grid.className = "gr-grid";
      reviews.forEach((r) => grid.appendChild(createReviewCard(r, showPhotos)));
      trackEl.appendChild(grid);
      return;
    }

    renderCarousel(trackEl, reviews, showPhotos, autoplay, autoplaySpeed);
  }

  function initWidget(el) {
    if (el.dataset.grInitialized === "true") return;
    el.dataset.grInitialized = "true";

    const shop = el.dataset.shop;
    if (!shop) return;

    const load = () => {
      fetchShopReviews(shop)
        .then((data) => renderWidget(el, data))
        .catch(() => {
          el.hidden = true;
        });
    };

    if (
      el.dataset.grMode === "floating" ||
      typeof IntersectionObserver === "undefined"
    ) {
      load();
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          io.disconnect();
          load();
        }
      },
      { rootMargin: "150px" },
    );
    io.observe(el);
  }

  document.querySelectorAll("[data-gr-widget]").forEach(initWidget);
})();
