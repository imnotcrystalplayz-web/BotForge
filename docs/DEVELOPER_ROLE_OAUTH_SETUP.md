# BotForge Developer Role OAuth setup

The Developer Menu requires a separate Discord OAuth application named **BotForge Developer Role**.

Configure these Worker variables/secrets:
- `DEVELOPER_ROLE_CLIENT_ID` — OAuth application client ID (variable).
- `DEVELOPER_ROLE_CLIENT_SECRET` — OAuth application client secret (secret).
- `DEVELOPER_ROLE_REDIRECT_URI` — exact callback URL: `https://botforge-api.imnotcrystalplayz.workers.dev/api/developer-role/callback`.

Add that exact callback URL to the Discord application's OAuth2 redirect URLs and grant the `identify` scope. The callback verifies that the Discord account authorizing the separate app is the same BotForge account that was approved for Developer access.

Apply `migrations/0002_developer_access.sql` to the existing BotForge D1 database before deploying the Worker. From the repository root, run: `npx wrangler d1 execute botforge --remote --file=migrations/0002_developer_access.sql`. The migration is additive and does not delete existing data.
