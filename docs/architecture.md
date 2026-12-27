# BotForge architecture

## Overview

This branch converts the original large stylesheet and Worker implementation into ordered, feature-focused modules while preserving the existing production entry points.

The migration is intentionally incremental: the public pages still load `style.css` and `script.js`, and Wrangler still starts from the root `worker.js`. The entry points now delegate work to smaller files.

## Frontend

### Stylesheets

`style.css` is now an ordered import manifest for `css/modules/`.

| Module | Responsibility |
| --- | --- |
| `01-theme.css` | Theme variables and base visual tokens |
| `02-layout-navigation.css` | Main layout, header, and navigation |
| `03-controls-loading.css` | Buttons, sound controls, and loading screen |
| `04-directory.css` | Directory, cards, status, pagination, and detail modal |
| `05-publishing.css` | Publishing form |
| `06-dashboard-submissions.css` | Dashboard and submission views |
| `07-staff-profile-community.css` | Staff, profile, and community sections |
| `08-notifications-footer-animation.css` | Toasts, footer, and animation rules |
| `09-settings.css` | Settings page |
| `10-responsive-tablet.css` | Tablet breakpoints |
| `11-responsive-mobile.css` | Mobile breakpoints |
| `12-accessibility.css` | Accessibility preferences and overrides |
| `13-account-dashboard-overrides.css` | Account menu and dashboard refinements |
| `14-staff-overrides.css` | Staff dashboard refinements |
| `15-app-discussions.css` | App discussion UI |

The modules retain the original stylesheet order. A whitespace-normalized comparison confirms that the extracted modules contain the original stylesheet rules.

### JavaScript modules

The eight HTML pages load shared scripts in this order:

1. `js/core/runtime.js`
2. `js/core/notifications.js`
3. `js/core/api.js`
4. `js/core/page-effects.js`
5. `js/features/settings/settings.js`
6. `script.js`

The shared scripts register functions on `window.BotForgeModules`. The main controller calls the page-effects and settings initializers after the DOM is ready. The API client and toast service are shared by the controller.

`script.js` remains the compatibility controller for the remaining page-specific flows. It has been reduced from roughly 2,900 lines to about 2,170 lines; further feature extraction can continue without changing the page entry-point contract.

## Backend

Wrangler continues to use the root `worker.js`. That file is now a compact request router and imports feature handlers from these modules:

- `backend/core/config.js` — categories, roles, and default settings
- `backend/core/http.js` — CORS, JSON responses, cookies, request parsing, and common primitives
- `backend/auth/authentication.js` — Discord OAuth, session lifecycle, and role authorization
- `backend/services/apps.service.js` — directory queries, app details, and invite tracking
- `backend/services/discussions.service.js` — comments, discussions, and votes
- `backend/services/publishing.service.js` — submission validation and BPS image storage
- `backend/services/dashboard.service.js` — dashboard summaries and analytics
- `backend/services/notifications.service.js` — user and staff notifications
- `backend/services/users.service.js` — profiles and account deletion requests
- `backend/services/staff-admin.service.js` — staff review and role administration
- `backend/services/owner-settings.service.js` — owner-controlled site settings
- `backend/services/audit.service.js` — audit logging and JSON parsing

The modules use explicit imports, so dependencies are visible and can be tested independently.

## Deployment and migration rules

- Do not change `wrangler.jsonc` to point at `backend/worker.js` until the modular Worker is verified in a separate deployment test.
- Keep the root `worker.js` and `script.js` as stable entry points during this migration.
- Keep CSS import order stable; the cascade depends on it.
- Load the frontend shared scripts before `script.js` on every HTML page.
- Run syntax and import checks after moving a feature.
- This branch has not been deployed to production. Syntax checks and static import checks are not substitutes for browser and Cloudflare runtime testing.
