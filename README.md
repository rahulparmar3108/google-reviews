# Google Reviews Shopify App (Development Store Build)

Embedded Shopify React Router app + Theme App Extension to import and display Google Business Profile reviews via **Google Places API (New)**.

## Features Implemented

- **Embedded Admin UI (Polaris Web Components + App Bridge)**
  - **Dashboard (`/app`)**: 3-step onboarding checklist, connection health card, manual "Sync now" (rate-limited), and recent sync logs.
  - **Connect Place (`/app/connect`)**: Debounced business search (`places:searchText`) + direct Place ID connect + optional encrypted custom API key (`AES-256-GCM`) + disconnect.
  - **Widget Builder (`/app/widget`)**: Layout (`carousel` / `grid` / `badge`), accent color, max reviews (1–5), min star rating, avatar toggle, autoplay speed, Google attribution toggle, auto-sync interval (6/12/24h), and live interactive preview.
  - **Reviews Moderation (`/app/reviews`)**: Filter, pin/unpin, and hide/restore synced reviews.
  - **Plans & Billing (`/app/billing`)**: Free vs Pro plan limits enforced server-side, supporting Shopify Test Billing (`isTest: true`) and an instant dev-store plan toggle.
- **Google Places Integration & Auto-Sync**
  - Server-side Places API (New) client with field masks, error taxonomy, and exponential backoff retry.
  - Idempotent upsert + removal of reviews no longer returned + automated 30-day cache purge.
  - `node-cron` background scheduler (`*/15 * * * *`) with per-shop locking and staggered execution, plus `POST /api/cron/sync`.
- **Storefront Theme App Extension (`extensions/google-reviews/`)**
  - App blocks: **Google Reviews Carousel**, **Google Reviews Grid**, **Google Rating Badge**
  - App embed: **Google Floating Badge**
  - App Proxy (`/apps/reviews` → `/proxy/reviews`) with HMAC signature verification, `ETag`, `Cache-Control`, rate limiting, and proxied avatars (`/apps/reviews/avatar`).

## Quick Start (Shopify Development Store)

1. Copy `.env.example` to `.env` and add your Google Places API (New) key:
   ```bash
   GOOGLE_MAPS_API_KEY=your_google_places_api_key
   ```
   *(Or enter a custom key directly inside the app's **Connect Place** page.)*
2. Link your Shopify app (if not already linked) and start the dev server:
   ```bash
   npm run config:link
   npm run dev
   ```
3. Press `p` in the CLI to install the app on your development store.
4. In Shopify Admin → **Online Store → Themes → Customize**, add one of the **Google Reviews** app blocks or enable the **Google Floating Badge** app embed.

## Useful Scripts

- `npm run dev` — Start Shopify CLI + React Router dev server with Prisma generate/migrate
- `npm run db:seed` — Seed demo shop and 5 sample reviews into SQLite (`prisma/dev.sqlite`)
- `npm test` — Run Vitest unit & integration tests
- `npm run typecheck` — Generate React Router types and run `tsc --noEmit`
- `npm run lint` — Run ESLint
- `npm run build` — Build production bundle
