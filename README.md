# Bakala Express — Static Pilot Build (v0.1)

A lightweight, zero-dependency, single-page HTML/CSS/JS pilot built to validate Bakala Express's core neighborhood grocery ordering and tracking workflows before launching the full production platform.

## Files

- `index.html` — Semantic SPA shell, Pilot Build banner, navigation, and accessible feedback/confirmation modals.
- `styles.css` — Responsive, mobile-first styling with zero external CSS or font dependencies.
- `app.js` — Modular vanilla JavaScript covering hash routing, `localStorage` persistence, seed data, input validation, order simulator, and feedback export.

## Core Workflows Included

1. **Browse Nearby Bakalas (`#/shops`, `#/shop/:id`)** — Search across Sector 4B shops and products, filter by category and open status, inspect stock levels, and add items to a single-shop cart.
2. **Cart & Cash-on-Delivery Checkout (`#/cart`)** — Adjust quantities with stock limits, test promo codes (`BAKALA50`, `PILOT10`), validate delivery details (Pakistani mobile format + Sector 4B address), and place a COD order.
3. **Live Order Tracking & Fulfillment Simulator (`#/orders`)** — Track orders across the 6-step Bakala Express lifecycle (`Pending` → `Confirmed` → `Preparing` → `Ready` → `On the Way` → `Delivered`), simulate seller/rider status updates, cancel pending orders, reorder past orders, and submit a 1–5 star rating.

## Marked "Coming in v1" Placeholders

- Seller Panel & Rider App portals
- OTP Phone Login & Saved Addresses
- Saved Favorites & Shop Reviews
- Online Payments (JazzCash / EasyPaisa / Card)
- Live GPS Rider Map & In-Order Shop Chat

## Pilot Tester Controls

- **Leave Feedback / Report Issue** — Slide-over drawer that automatically captures the current route/screen, ISO timestamp, viewport, and browser info; saves locally and exports as **JSON**, **CSV**, or **Copy to Clipboard**.
- **Export JSON** — Downloads a single JSON snapshot containing all feedback notes, orders, cart state, and browser diagnostics.
- **Reset Demo** — Restores seed shops, inventory, default sample orders, and clears local feedback.

## Running Locally or Hosting Statically

- **Instant local preview:** Double-click `pilot/index.html` in any browser, or run `npx serve pilot` / `python -m http.server 8080` from `pilot/`.
- **GitHub Pages:** Point Pages deployment to the `pilot/` folder (or copy its 3 files to the `gh-pages` branch).
- **Netlify / Vercel:** Set the publish/root directory to `pilot` with no build command required.
