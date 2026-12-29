# BFDM — BotForge Data Management

BFDM mirrors selected BotForge account, published-app, and staff-directory events into the BotForge Discord server.

## Cloudflare Worker runtime

The Cloudflare runtime is deployed independently as **bfdm-runner**. Its files are:

- `workerbfdm.js` — Worker entry point and Durable Object Discord Gateway client.
- `wranglerbfdm.jsonc` — standalone Wrangler configuration.

The root `worker.js` and root `wrangler.jsonc` are not used by the BFDM deployment. The existing Node.js implementation in `src/index.js` remains in the repository as the reference implementation; it is not the Cloudflare Worker entry point.

The Worker uses a SQLite-backed Durable Object to hold the outbound Discord Gateway WebSocket connection. Cloudflare's Free plan supports SQLite-backed Durable Objects. A scheduled trigger checks the connection once per minute, and a Durable Object alarm schedules reconnects after Gateway disconnects.

The Free plan has a daily Durable Object compute-duration allowance (13,000 GB-s/day in the current pricing documentation). Keeping a Gateway connection open continuously consumes part of that shared account allowance. If the account exceeds its Free limits, Durable Object operations may stop until the allowance resets; this setup does not require enabling the Paid plan.

## Required secrets

Set these secrets on the **bfdm-runner** Worker after its first deployment. Do not put secret values in this repository.

```sh
npx wrangler secret put DISCORD_BOT_TOKEN --config BFDM/wranglerbfdm.jsonc
npx wrangler secret put BOTFORGE_API_SECRET --config BFDM/wranglerbfdm.jsonc
```

- `DISCORD_BOT_TOKEN`: the BFDM Discord bot token.
- `BOTFORGE_API_SECRET`: must match the `BFDM_API_SECRET` secret on the BotForge API Worker.

Optional: set `BFDM_RUNNER_CONTROL_SECRET` if you want to use the protected manual `POST /start` endpoint. The scheduled trigger starts the bot automatically, so this secret is not needed for normal operation.

The non-secret API URL and Discord channel IDs are configured in `wranglerbfdm.jsonc`.

## Automatic deployment

The dedicated GitHub Actions workflow `.github/workflows/deploy-bfdm-runner.yml` deploys only when BFDM Worker files change on `main`. It uses the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

The root API deployment workflow ignores BFDM-only changes, so a BFDM deployment does not redeploy the root Worker.

## Current Worker functionality

- Maintains the Discord Gateway connection and sets the bot presence to online.
- Reconnects after Gateway disconnections and attempts session resume.
- Publishes account sign-up and login events.
- Publishes app cards with the existing 4×4 BPS path map.
- Maintains the staff directory and live status message.
- Uses stable message markers to avoid duplicate event and app cards.
- Acknowledges delivered account events and app-card message IDs through the existing BotForge API.

**Not yet migrated:** the existing Node.js bot rasterizes BPS SVG images into PNGs and stores sixteen PNG chunks in Discord. That Sharp-based image pipeline is not part of this first Cloudflare Worker version yet. The Worker status card reports apps awaiting BPS PNG storage; the existing API's chunk retrieval format is unchanged.

## Existing Node.js implementation

The original implementation remains at `src/index.js` with its `package.json`. It is retained for reference and is not started by the Cloudflare Worker deployment.

## Protected API

- GET `/api/bfdm/sync`
- POST `/api/bfdm/ack`
- GET `/api/bfdm/chunks/:seed`

All endpoints require `Authorization: Bearer <BFDM_API_SECRET>`.
