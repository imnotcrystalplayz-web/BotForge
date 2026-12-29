# BFDM — BotForge Data Management

BFDM mirrors selected BotForge account, published-app, and staff-directory events into the BotForge Discord server.

## Requirements
- Node.js 20 or newer
- A Discord bot token
- View Channels, Send Messages, Read Message History permissions
- The BotForge API Worker configured with the \`BFDM_API_SECRET\` secret

## Install
1. Install dependencies with \`npm install\`.
2. Add the values from \`.env.example\` to your hosting provider's environment settings.
3. Set \`DISCORD_BOT_TOKEN\`.
4. Set \`BOTFORGE_API_SECRET\` to exactly the same value as the API Worker secret \`BFDM_API_SECRET\`.
5. Start with \`npm start\`.

Never commit a real \`.env\` file or secret values.

## Features
- Account sign-up and subsequent login messages.
- Sequential five-character account IDs, independent of app IDs.
- Unique five-character seeds for all published apps, including existing published apps.
- One accepted-app message per app with sixteen 4×4 BPS chunk paths.
- One staff-directory message refreshed every five minutes.
- Persistent delivery records and message markers to reduce duplicate messages after restarts.
- API polling every fifteen seconds by default.

## Protected API
- \`GET /api/bfdm/sync\`
- \`POST /api/bfdm/ack\`

Both require \`Authorization: Bearer <BFDM_API_SECRET>\`.

The sixteen chunk paths are references; this bot does not itself upload or store image bytes. Actual BPS chunk transport/storage must be provided by the BPS service.
