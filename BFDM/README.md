# BFDM — BotForge Data Management

BFDM mirrors selected BotForge account, published-app, and staff-directory events into the BotForge Discord server.

## Requirements
- Node.js 20 or newer
- A Discord bot token
- View Channels, Send Messages, Read Message History, and Attach Files permissions
- The BotForge API Worker configured with the BFDM_API_SECRET secret

## Install
1. Run npm install inside BFDM.
2. Add the values from .env.example to your hosting provider's environment settings.
3. Set DISCORD_BOT_TOKEN.
4. Set BOTFORGE_API_SECRET to exactly the same value as the API Worker secret BFDM_API_SECRET.
5. Start with npm start.

Never commit a real .env file or secret values.

## Features
- Account sign-up and subsequent login messages.
- Sequential five-character account IDs, independent of app IDs.
- Unique five-character seeds for all published apps, including existing published apps.
- Components V2 app cards with a readable 4×4 BPS path map.
- Rasterizes each generated BPS image to a 256×256 PNG, then extracts sixteen real 64×64 PNG chunks in row-major order.
- Stores the sixteen lossless PNG chunks as two Discord messages with eight PNG attachments each.
- Persists the two Discord message IDs in D1 and exposes an authenticated chunk-reference endpoint.
- Exports retrieveBpsPng(seed, appChannel) to retrieve the Discord attachments and reconstruct the original 256×256 PNG.
- One staff-directory card and one live BFDM status dashboard in the staff channel.
- Persistent message markers and delivery records to reduce duplicate messages after restarts.

## Protected API
- GET /api/bfdm/sync
- POST /api/bfdm/ack
- GET /api/bfdm/chunks/:seed

All endpoints require Authorization: Bearer <BFDM_API_SECRET>.

Discord attachment access is performed by BFDM using its bot permissions. The API returns message references, not public attachment URLs.
