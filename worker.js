/**
 * ============================================================
 * BOTFORGE - CLOUDFLARE WORKER
 * ============================================================
 *
 * Backend for:
 * https://botforgesite.pages.dev
 *
 * Runtime:
 * Cloudflare Workers
 *
 * Database:
 * Cloudflare D1
 *
 * Required D1 binding:
 * DB
 *
 * Required secrets:
 * DISCORD_CLIENT_ID
 * DISCORD_CLIENT_SECRET
 * DISCORD_REDIRECT_URI
 * OWNER_ID
 *
 * Optional variables:
 * FRONTEND_URL
 * COMMUNITY_INVITE
 * SESSION_DURATION_DAYS
 *
 * IMPORTANT:
 * Run schema.sql before deploying this Worker.
 * ============================================================
 */

const DEFAULT_SESSION_DAYS = 30;

const ALLOWED_CATEGORIES = [
          "fun",
          "moderation",
          "ai",
          "utility",
          "gaming",
          "music",
          "economy",
          "management",
          "productivity",
          "automation",
          "tickets",
          "developer-tools",
          "administration",
          "analytics",
          "announcements",
          "anti-raid",
          "anti-spam",
          "appeals",
          "applications",
          "archiving",
          "art",
          "artificial-intelligence",
          "assistant",
          "authentication",
          "auto-moderation",
          "backup",
          "badges",
          "banking",
          "birthday",
          "boosting",
          "business",
          "calendar",
          "captcha",
          "chat",
          "chatbot",
          "chess",
          "clan",
          "cleaning",
          "commands",
          "community",
          "configuration",
          "content-creation",
          "counting",
          "currency",
          "custom-commands",
          "dashboard",
          "database",
          "dating",
          "development",
          "documentation",
          "education",
          "embeds",
          "entertainment",
          "events",
          "faq",
          "filters",
          "finance",
          "forms",
          "forums",
          "funny",
          "giveaways",
          "graphics",
          "greetings",
          "guard",
          "helpdesk",
          "homework",
          "image-tools",
          "information",
          "integration",
          "inventory",
          "invite-tracking",
          "leaderboards",
          "leveling",
          "logging",
          "lookup",
          "marketplace",
          "media",
          "memes",
          "minecraft",
          "moderation-tools",
          "monitoring",
          "movie",
          "multi-language",
          "news",
          "notifications",
          "nsfw-filter",
          "polls",
          "points",
          "premium",
          "profiles",
          "psychology",
          "quiz",
          "quotes",
          "radio",
          "reaction-roles",
          "reminders",
          "reports",
          "reputation",
          "role-management",
          "roles",
          "rss",
          "schedule",
          "search",
          "security",
          "self-roles",
          "server-backup",
          "server-management",
          "server-stats",
          "shop",
          "shortcuts",
          "social",
          "soundboard",
          "sports",
          "starboard",
          "statistics",
          "status",
          "streaming",
          "suggestions",
          "support",
          "surveys",
          "tags",
          "team-management",
          "templates",
          "text-to-speech",
          "time",
          "timers",
          "translation",
          "trivia",
          "twitch",
          "twitter",
          "updates",
          "verification",
          "video",
          "voice",
          "voice-channels",
          "welcome",
          "weather",
          "webhooks",
          "youtube",
          "accounting",
          "achievements",
          "adventure",
          "agriculture",
          "alerts",
          "anime",
          "api",
          "app-store",
          "arcade",
          "server",
          "creative",
          "audio",
          "automotive",
          "avatars",
          "battle",
          "books",
          "bot-development",
          "budgeting",
          "business-tools",
          "caching",
          "calculators",
          "camera",
          "career",
          "catalog",
          "charity",
          "cinema",
          "clubs",
          "collaboration",
          "collectibles",
          "comics",
          "competitions",
          "converters",
          "cooking",
          "crafting",
          "crypto",
          "customer-service",
          "data",
          "data-visualization",
          "design",
          "devops",
          "dice",
          "directory",
          "discovery",
          "economics",
          "email",
          "emojis",
          "engineering",
          "environment",
          "esports",
          "fashion",
          "file-sharing",
          "fitness",
          "food",
          "fundraising",
          "gallery",
          "geography",
          "health",
          "history",
          "hobbies",
          "hosting",
          "human-resources",
          "image-processing",
          "infrastructure",
          "inspiration",
          "language",
          "learning",
          "library",
          "lifestyle",
          "literature",
          "location",
          "maps",
          "math",
          "meetings",
          "mobile",
          "moderation-logs",
          "money",
          "museum",
          "nature",
          "navigation",
          "networking",
          "notepad",
          "open-source",
          "organizer",
          "parenting",
          "pets",
          "photography",
          "planning",
          "plugins",
          "programming",
          "project-management",
          "property",
          "public-relations",
          "puzzles",
          "recipes",
          "recruitment",
          "research",
          "resources",
          "reviews",
          "robotics",
          "science",
          "school",
          "screenshots",
          "simulation",
          "space",
          "spreadsheets",
          "stream",
          "study",
          "technology",
          "text-editing",
          "tools",
          "other"
];


const ALLOWED_ROLES = [
    "ADMIN",
    "MOD"
];

const COOKIE_NAME = "botforge_session";

let developerSchemaPromise = null;
async function ensureDeveloperSchema(env) {
    if (!developerSchemaPromise) {
        developerSchemaPromise = Promise.all([
            env.DB.prepare("CREATE TABLE IF NOT EXISTS developer_requests (id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE, full_name TEXT NOT NULL, reason TEXT NOT NULL, capabilities TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', review_message TEXT, created_at INTEGER NOT NULL, reviewed_at INTEGER, reviewed_by TEXT)").run(),
            env.DB.prepare("CREATE TABLE IF NOT EXISTS developer_blocks (user_id TEXT PRIMARY KEY, blocked_until INTEGER NOT NULL, blocked_by TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL)").run(),
            env.DB.prepare("CREATE TABLE IF NOT EXISTS developer_oauth_states (state TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL)").run(),
            env.DB.prepare("CREATE TABLE IF NOT EXISTS developer_authorizations (user_id TEXT PRIMARY KEY, discord_user_id TEXT NOT NULL, access_token_encrypted TEXT NOT NULL, expires_at INTEGER NOT NULL, authorized_at INTEGER NOT NULL)").run()
        ]).catch(error => { developerSchemaPromise = null; throw error; });
    }
    return developerSchemaPromise;
}
function isDeveloperOrHigher(role) { return ["DEVELOPER", "MOD", "ADMIN", "OWNER"].includes(role); }
async function submitDeveloperRequest(request, env, user) {
    await ensureDeveloperSchema(env);
    if (isDeveloperOrHigher(await getRole(user, env))) return json({ error: "Your account already has Developer access." }, 409, request, env);
    const block = await env.DB.prepare("SELECT blocked_until FROM developer_blocks WHERE user_id = ?").bind(user.id).first();
    if (block && Number(block.blocked_until) > now()) return json({ error: "CS Team has blocked you from requesting more developer requests. Will be removed in 7 days.", blocked: true, blockedUntil: block.blocked_until }, 403, request, env);
    if (block) await env.DB.prepare("DELETE FROM developer_blocks WHERE user_id = ?").bind(user.id).run();
    const body = await readJSON(request);
    if (!body) return json({ error: "Invalid request body." }, 400, request, env);
    const fullName = cleanText(body.fullName, 100);
    const reason = cleanText(body.reason, 2000);
    const capabilities = cleanText(body.capabilities, 2000);
    if (fullName.length < 2 || reason.length < 20 || capabilities.length < 20) return json({ error: "Enter your full name and provide at least 20 characters for each description." }, 400, request, env);
    const old = await env.DB.prepare("SELECT id, status FROM developer_requests WHERE user_id = ?").bind(user.id).first();
    if (old && old.status === "pending") return json({ error: "Your Developer Request is already pending." }, 409, request, env);
    if (old && old.status === "accepted") return json({ error: "Your Developer Request has already been accepted." }, 409, request, env);
    const id = crypto.randomUUID(); const timestamp = now();
    if (old) await env.DB.prepare("UPDATE developer_requests SET id = ?, full_name = ?, reason = ?, capabilities = ?, status = 'pending', review_message = NULL, created_at = ?, reviewed_at = NULL, reviewed_by = NULL WHERE user_id = ?").bind(id, fullName, reason, capabilities, timestamp, user.id).run();
    else await env.DB.prepare("INSERT INTO developer_requests (id, user_id, full_name, reason, capabilities, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)").bind(id, user.id, fullName, reason, capabilities, timestamp).run();
    await createStaffNotifications(env, "New Developer Request", (user.display_name || user.username) + " submitted a Developer Request.");
    return json({ success: true, application: { id, fullName, reason, capabilities, status: "pending", createdAt: timestamp } }, 201, request, env);
}
async function listDeveloperRequests(request, env, user, role) {
    if (!canReview(role)) return forbidden(request, env);
    await ensureDeveloperSchema(env);
    const status = cleanText(new URL(request.url).searchParams.get("status") || "pending", 20);
    if (!["pending", "accepted", "rejected", "all"].includes(status)) return json({ error: "Invalid status." }, 400, request, env);
    const query = "SELECT d.*, u.username, u.global_name, u.display_name, u.discord_id FROM developer_requests d JOIN users u ON u.id = d.user_id " + (status === "all" ? "" : "WHERE d.status = ? ") + "ORDER BY d.created_at DESC LIMIT 200";
    const result = status === "all" ? await env.DB.prepare(query).all() : await env.DB.prepare(query).bind(status).all();
    return json({ requests: (result.results || []).map(x => ({ id: x.id, userId: x.user_id, username: x.username, displayName: x.display_name || x.global_name || x.username, discordId: x.discord_id, fullName: x.full_name, reason: x.reason, capabilities: x.capabilities, status: x.status, reviewMessage: x.review_message || "", createdAt: x.created_at })) }, 200, request, env);
}
async function reviewDeveloperRequest(id, request, env, user, role) {
    if (!canReview(role)) return forbidden(request, env);
    await ensureDeveloperSchema(env);
    const body = await readJSON(request); if (!body) return json({ error: "Invalid request body." }, 400, request, env);
    const item = await env.DB.prepare("SELECT * FROM developer_requests WHERE id = ?").bind(id).first();
    if (!item) return json({ error: "Developer Request not found." }, 404, request, env);
    const action = cleanText(body.action, 20).toLowerCase(); const message = cleanText(body.message || "", 1000); const timestamp = now();
    if (action === "block") {
        await env.DB.prepare("INSERT INTO developer_blocks (user_id, blocked_until, blocked_by, reason, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET blocked_until = excluded.blocked_until, blocked_by = excluded.blocked_by, reason = excluded.reason, created_at = excluded.created_at").bind(item.user_id, timestamp + 604800, user.id, message, timestamp).run();
        await env.DB.prepare("DELETE FROM developer_requests WHERE user_id = ?").bind(item.user_id).run();
        await env.DB.prepare("DELETE FROM developer_authorizations WHERE user_id = ?").bind(item.user_id).run();
        await audit(env, user.id, "DEVELOPER_REQUEST_SPAM_BLOCKED", item.user_id, { reason: message });
        await createNotification(env, item.user_id, "Developer Requests blocked", "CS Team has blocked you from requesting more developer requests. Will be removed in 7 days.");
        return json({ success: true, action: "block", blockedUntil: timestamp + 604800 }, 200, request, env);
    }
    if (!["accept", "reject"].includes(action)) return json({ error: "Action must be accept, reject or block." }, 400, request, env);
    if (item.status !== "pending") return json({ error: "This Developer Request has already been reviewed." }, 409, request, env);
    const status = action === "accept" ? "accepted" : "rejected";
    await env.DB.prepare("UPDATE developer_requests SET status = ?, review_message = ?, reviewed_at = ?, reviewed_by = ? WHERE id = ?").bind(status, message, timestamp, user.id, id).run();
    await audit(env, user.id, "DEVELOPER_REQUEST_" + status.toUpperCase(), item.user_id, { message: message });
    await createNotification(env, item.user_id, status === "accepted" ? "Developer Request accepted" : "Developer Request rejected", status === "accepted" ? "Your Developer Request has been accepted. Your Developer Menu is now available." : "Your Developer Request was rejected. You may submit another request.");
    return json({ success: true, status: status }, 200, request, env);
}
async function listDeveloperBlocks(request, env, user, role) {
    if (!canReview(role)) return forbidden(request, env); await ensureDeveloperSchema(env);
    await env.DB.prepare("DELETE FROM developer_blocks WHERE blocked_until <= ?").bind(now()).run();
    const result = await env.DB.prepare("SELECT b.user_id, b.blocked_until, b.reason, u.username, u.display_name, u.discord_id FROM developer_blocks b JOIN users u ON u.id = b.user_id ORDER BY b.blocked_until DESC").all();
    return json({ blocks: result.results || [] }, 200, request, env);
}
async function unblockDeveloperUser(targetId, request, env, user, role) {
    if (!canReview(role)) return forbidden(request, env); await ensureDeveloperSchema(env);
    const result = await env.DB.prepare("DELETE FROM developer_blocks WHERE user_id = ?").bind(targetId).run();
    if (!result.meta || !result.meta.changes) return json({ error: "Block not found." }, 404, request, env);
    await audit(env, user.id, "DEVELOPER_REQUEST_SPAM_UNBLOCKED", targetId, {});
    await createNotification(env, targetId, "Developer Request block removed", "CS Team has removed your Developer Request block. You may submit a new request.");
    return json({ success: true }, 200, request, env);
}
async function getDeveloperMenu(request, env, user) {
    await ensureDeveloperSchema(env);
    const role = await getRole(user, env);
    if (!isDeveloperOrHigher(role)) return forbidden(request, env);
    const configured = Boolean(env.DEVELOPER_DISCORD_CLIENT_ID && env.DEVELOPER_DISCORD_CLIENT_SECRET);
    if (!configured) return json({ role: role, authorized: false, configured: false }, 200, request, env);
    const record = await env.DB.prepare("SELECT * FROM developer_authorizations WHERE user_id = ?").bind(user.id).first();
    if (!record || Number(record.expires_at) <= now() || record.discord_user_id !== user.discord_id) return json({ role: role, authorized: false, configured: true }, 200, request, env);
    try {
        const token = await decryptDeveloperToken(record.access_token_encrypted, env.DEVELOPER_DISCORD_CLIENT_SECRET);
        const response = await fetch("https://discord.com/api/users/@me", { headers: { Authorization: "Bearer " + token } });
        if (!response.ok) throw new Error("Authorization expired");
        const identity = await response.json();
        if (identity.id !== user.discord_id) throw new Error("Discord account mismatch");
        return json({ role: role, authorized: true, configured: true, discordUsername: identity.username, authorizedAt: record.authorized_at }, 200, request, env);
    } catch (error) {
        await env.DB.prepare("DELETE FROM developer_authorizations WHERE user_id = ?").bind(user.id).run();
        return json({ role: role, authorized: false, configured: true }, 200, request, env);
    }
}
function tokenBytesToBase64(bytes) { let value = ""; for (const byte of bytes) value += String.fromCharCode(byte); return btoa(value); }
function tokenBase64ToBytes(value) { return Uint8Array.from(atob(value), c => c.charCodeAt(0)); }
async function developerTokenKey(secret) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
    return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function encryptDeveloperToken(token, secret) {
    const key = await developerTokenKey(secret); const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, new TextEncoder().encode(token));
    return tokenBytesToBase64(iv) + "." + tokenBytesToBase64(new Uint8Array(cipher));
}
async function decryptDeveloperToken(value, secret) {
    const parts = String(value).split("."); const key = await developerTokenKey(secret);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: tokenBase64ToBytes(parts[0]) }, key, tokenBase64ToBytes(parts[1]));
    return new TextDecoder().decode(plain);
}
async function developerAuthorize(request, env, user) {
    await ensureDeveloperSchema(env);
    if (!isDeveloperOrHigher(await getRole(user, env))) return forbidden(request, env);
    if (!env.DEVELOPER_DISCORD_CLIENT_ID || !env.DEVELOPER_DISCORD_CLIENT_SECRET) return redirect((env.FRONTEND_URL || "https://botforgesite.pages.dev") + "/devmenu?authorization=unconfigured");
    const redirectUri = env.DEVELOPER_DISCORD_REDIRECT_URI || "https://botforge-api.imnotcrystalplayz.workers.dev/api/auth/developer/callback";
    const state = randomToken(24);
    await env.DB.prepare("INSERT INTO developer_oauth_states (state, user_id, expires_at) VALUES (?, ?, ?)").bind(state, user.id, now() + 600).run();
    const params = new URLSearchParams({ client_id: env.DEVELOPER_DISCORD_CLIENT_ID, redirect_uri: redirectUri, response_type: "code", scope: "identify", state: state });
    return redirect("https://discord.com/oauth2/authorize?" + params.toString());
}
async function developerOAuthCallback(request, env, user) {
    const frontend = env.FRONTEND_URL || "https://botforgesite.pages.dev"; const url = new URL(request.url);
    const code = url.searchParams.get("code"); const state = url.searchParams.get("state");
    if (!user || !code || !state) return redirect(frontend + "/devmenu?authorization=failed");
    await ensureDeveloperSchema(env);
    const stateRow = await env.DB.prepare("SELECT user_id FROM developer_oauth_states WHERE state = ? AND expires_at > ?").bind(state, now()).first();
    await env.DB.prepare("DELETE FROM developer_oauth_states WHERE state = ?").bind(state).run();
    if (!stateRow || stateRow.user_id !== user.id) return redirect(frontend + "/devmenu?authorization=invalid");
    const redirectUri = env.DEVELOPER_DISCORD_REDIRECT_URI || "https://botforge-api.imnotcrystalplayz.workers.dev/api/auth/developer/callback";
    const tokenResponse = await fetch("https://discord.com/api/oauth2/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: env.DEVELOPER_DISCORD_CLIENT_ID, client_secret: env.DEVELOPER_DISCORD_CLIENT_SECRET, grant_type: "authorization_code", code: code, redirect_uri: redirectUri }) });
    if (!tokenResponse.ok) return redirect(frontend + "/devmenu?authorization=failed");
    const tokenData = await tokenResponse.json();
    const identityResponse = await fetch("https://discord.com/api/users/@me", { headers: { Authorization: "Bearer " + tokenData.access_token } });
    if (!identityResponse.ok) return redirect(frontend + "/devmenu?authorization=failed");
    const identity = await identityResponse.json();
    if (identity.id !== user.discord_id) return redirect(frontend + "/devmenu?authorization=wrong_account");
    const encrypted = await encryptDeveloperToken(tokenData.access_token, env.DEVELOPER_DISCORD_CLIENT_SECRET);
    await env.DB.prepare("INSERT INTO developer_authorizations (user_id, discord_user_id, access_token_encrypted, expires_at, authorized_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET discord_user_id = excluded.discord_user_id, access_token_encrypted = excluded.access_token_encrypted, expires_at = excluded.expires_at, authorized_at = excluded.authorized_at").bind(user.id, identity.id, encrypted, now() + Number(tokenData.expires_in || 0), now()).run();
    return redirect(frontend + "/devmenu?authorization=success");
}

async function getDeveloperRequest(request, env, user) {
    await ensureDeveloperSchema(env);
    const block = await env.DB.prepare("SELECT blocked_until FROM developer_blocks WHERE user_id = ?").bind(user.id).first();
    if (block && Number(block.blocked_until) <= now()) await env.DB.prepare("DELETE FROM developer_blocks WHERE user_id = ?").bind(user.id).run();
    const active = block && Number(block.blocked_until) > now() ? block : null;
    const application = await env.DB.prepare("SELECT id, full_name, reason, capabilities, status, review_message, created_at FROM developer_requests WHERE user_id = ?").bind(user.id).first();
    return json({ application: application || null, blocked: Boolean(active), blockedUntil: active ? active.blocked_until : null, blockMessage: active ? "CS Team has blocked you from requesting more developer requests. Will be removed in 7 days." : "" }, 200, request, env);
}

const DEFAULT_SETTINGS = {
    maintenance: false,
    submissionsEnabled: true,
    directoryEnabled: true,
    communityInvite: "",
    announcement: ""
};

/* ============================================================
   MAIN WORKER
============================================================ */

export default {
    async fetch(request, env, ctx) {
        const url = new URL(request.url);
        const method = request.method.toUpperCase();

        try {
            if (method === "OPTIONS") {
                return new Response(null, {
                    status: 204,
                    headers: corsHeaders(request, env)
                });
            }

            if (!url.pathname.startsWith("/api/")) {
                return json({
                    error: "API endpoint not found."
                }, 404, request, env);
            }

            if (url.pathname === "/api/health") {
                return json({
                    success: true,
                    service: "BotForge API",
                    status: "online",
                    timestamp: new Date().toISOString()
                }, 200, request, env);
            }

            if (url.pathname === "/api/public/community-invite" &&method === "GET") {
                return json({
                    communityInvite: env.COMMUNITY_INVITE || ""
                }, 200, request, env);
            }

            if (!env.DB) {
                return json({
                    error: "Database binding DB is not configured."
                }, 500, request, env);
            }

            /* Discord authentication */

            if (url.pathname === "/api/auth/discord" && method === "GET") {
                return discordLogin(request, env);
            }

            if (url.pathname === "/api/auth/callback" && method === "GET") {
                return discordCallback(request, env);
            }

            if (url.pathname === "/api/auth/logout" && method === "POST") {
                return logout(request, env);
            }

            if (url.pathname === "/api/auth/me" && method === "GET") {
                const user = await getCurrentUser(request, env);

                return json({
                    authenticated: Boolean(user),
                    user: user ? publicUser(user) : null
                }, 200, request, env);
            }

            /* Current user */

            const user = await getCurrentUser(request, env);

            /* Account session management */

            if (
                url.pathname === "/api/auth/sessions" &&
                method === "GET"
            ) {
                if (!user) return unauthorized(request, env);

                return listSessions(request, env, user);
            }

            if (
                url.pathname.startsWith("/api/auth/sessions/") &&
                method === "DELETE"
            ) {
                if (!user) return unauthorized(request, env);

                const sessionId = url.pathname.split("/")[4];

                return revokeSession(
                    sessionId,
                    request,
                    env,
                    user
                );
            }

            if (url.pathname.startsWith("/api/me/") && !user) {
                return json({
                    error: "You must sign in first."
                }, 401, request, env);
            }

            /* Account deletion request */
            
            if (url.pathname === "/api/me/account-deletion-request" &&
                method === "POST"
               ) {
                return requestAccountDeletion(request, env, user);
            }

            /* Public directory */

            if (url.pathname === "/api/apps" && method === "GET") {
                return listApps(request, env);
            }

            /* Track APP invitation clicks */

if (
    url.pathname.startsWith("/api/apps/") &&
    url.pathname.endsWith("/invite") &&
    method === "GET"
) {
    const parts = url.pathname.split("/");
    const id = parts[3];

    if (id) {
        return trackAppInvite(id, request, env);
    }
}

/* Public APP details */

/* Public APP details by slug */

if (
    url.pathname.startsWith("/api/apps/slug/") &&
    method === "GET"
) {
    const slug = decodeURIComponent(
        url.pathname.split("/")[4] || ""
    );

    if (slug) {
        return getAppBySlug(slug, request, env);
    }
}


/* APP discussions */

if (
    url.pathname.startsWith("/api/apps/") &&
    url.pathname.endsWith("/comments") &&
    method === "GET"
) {
    const appId = url.pathname.split("/")[3];
    return getAppComments(appId, request, env, user);
}

if (
    url.pathname.startsWith("/api/apps/") &&
    url.pathname.endsWith("/comments") &&
    method === "POST"
) {
    if (!user) return unauthorized(request, env);

    const appId = url.pathname.split("/")[3];
    return createAppComment(appId, request, env, user);
}

/* Edit or delete a comment */

if (
    url.pathname.startsWith("/api/comments/") &&
    method === "PATCH"
) {
    if (!user) return unauthorized(request, env);

    const commentId = url.pathname.split("/")[3];
    return editAppComment(commentId, request, env, user);
}

if (
    url.pathname.startsWith("/api/comments/") &&
    method === "DELETE"
) {
    if (!user) return unauthorized(request, env);

    const commentId = url.pathname.split("/")[3];
    return deleteAppComment(commentId, request, env, user);
}

/* Comment voting */

if (
    url.pathname.startsWith("/api/comments/") &&
    url.pathname.endsWith("/vote") &&
    method === "POST"
) {
    if (!user) return unauthorized(request, env);

    const commentId = url.pathname.split("/")[3];
    return voteAppComment(commentId, request, env, user);
}

            
// APP IMAGE DELIVERY

if (
    url.pathname.startsWith("/api/apps/") &&
    method === "GET"
) {
    const parts = url.pathname.split("/");

    // /api/apps/{id}/images/{kind}
    if (parts[4] === "images" && parts[5]) {
        const id = parts[3];
        const kind = parts[5];

        return getAppImage(id, kind, request, env);
    }

    // /api/apps/{id}
    const id = parts[3];

    if (id) {
        return getApp(id, request, env);
    }
}

            /* APP submissions */

            if (url.pathname === "/api/apps/submissions" && method === "POST") {
                if (!user) {
                    return unauthorized(request, env);
                }

                return createSubmission(request, env, user);
            }

            if (url.pathname === "/api/me/dashboard" && method === "GET") {
                if (!user) return unauthorized(request, env);
                return dashboard(request, env, user);
            }

            if (url.pathname === "/api/me/submissions" && method === "GET") {
                if (!user) return unauthorized(request, env);
                return mySubmissions(request, env, user);
            }

            if (url.pathname === "/api/me/apps-analytics" && method === "GET") {
                if (!user) return unauthorized(request, env);
                return getAppAnalytics(request, env, user);
            }


            if (url.pathname === "/api/me/notifications" && method === "GET") {
                if (!user) return unauthorized(request, env);
                return getNotifications(request, env, user);
            }

            if (
                url.pathname.startsWith("/api/me/notifications/") &&
                method === "POST"
            ) {
                if (!user) return unauthorized(request, env);

                const id = url.pathname.split("/")[4];

                if (id === "read-all") {
                    return markAllNotificationsRead(request, env, user);
                }

                return markNotificationRead(id, request, env, user);
            }

            if (url.pathname === "/api/me/profile" && method === "GET") {
                if (!user) return unauthorized(request, env);
                return getProfile(request, env, user);
            }

            if (url.pathname === "/api/me/profile" && method === "PATCH") {
                if (!user) return unauthorized(request, env);
                return updateProfile(request, env, user);
            }

            /* Developer role routes */
            if (url.pathname === "/api/developer/request" && method === "GET") {
                if (!user) return unauthorized(request, env);
                return getDeveloperRequest(request, env, user);
            }
            if (url.pathname === "/api/developer/request" && method === "POST") {
                if (!user) return unauthorized(request, env);
                return submitDeveloperRequest(request, env, user);
            }
            if (url.pathname === "/api/developer/menu" && method === "GET") {
                if (!user) return unauthorized(request, env);
                return getDeveloperMenu(request, env, user);
            }
            if (url.pathname === "/api/auth/developer/authorize" && method === "GET") {
                if (!user) return unauthorized(request, env);
                return developerAuthorize(request, env, user);
            }
            if (url.pathname === "/api/auth/developer/callback" && method === "GET") return developerOAuthCallback(request, env, user);

            /* Staff and owner routes */

            if (url.pathname.startsWith("/api/admin/")) {
                if (!user) return unauthorized(request, env);

                const role = await getRole(user, env);

                if (!role) {
                    return forbidden(request, env);
                }

                if (url.pathname === "/api/admin/developer-requests" && method === "GET") return listDeveloperRequests(request, env, user, role);
                if (url.pathname.startsWith("/api/admin/developer-requests/") && method === "POST") return reviewDeveloperRequest(url.pathname.split("/")[4], request, env, user, role);
                if (url.pathname === "/api/admin/developer-blocks" && method === "GET") return listDeveloperBlocks(request, env, user, role);
                if (url.pathname.startsWith("/api/admin/developer-blocks/") && method === "DELETE") return unblockDeveloperUser(url.pathname.split("/")[4], request, env, user, role);

                if (
                    url.pathname === "/api/admin/submissions" &&
                    method === "GET"
                ) {
                    return staffSubmissions(request, env, user, role);
                }

                if (
                    url.pathname.startsWith("/api/admin/submissions/") &&
                    method === "POST"
                ) {
                    const id = url.pathname.split("/")[4];

                    return reviewSubmission(
                        id,
                        request,
                        env,
                        user,
                        role
                    );
                }

                if (
                    url.pathname === "/api/admin/history" &&
                    method === "GET"
                ) {
                    return staffHistory(request, env, user, role);
                }

                if (
                    url.pathname === "/api/admin/staff" &&
                    method === "GET"
                ) {
                    return listStaff(request, env, user, role);
                }

                if (
                    url.pathname === "/api/admin/staff" &&
                    method === "POST"
                ) {
                    return assignStaff(request, env, user, role);
                }

                if (
                    url.pathname.startsWith("/api/admin/staff/") &&
                    method === "DELETE"
                ) {
                    const targetId = url.pathname.split("/")[4];

                    return removeStaff(
                        targetId,
                        request,
                        env,
                        user,
                        role
                    );
                }
            }

            /* Owner-only website settings */

            if (url.pathname === "/api/owner/settings") {
                if (!user) return unauthorized(request, env);

                const role = await getRole(user, env);

                if (role !== "OWNER") {
                    return forbidden(request, env);
                }

                if (method === "GET") {
                    return getOwnerSettings(request, env);
                }

                if (method === "PATCH") {
                    return updateOwnerSettings(
                        request,
                        env,
                        user
                    );
                }
            }

            return json({
                error: "API endpoint not found."
            }, 404, request, env);

        } catch (error) {
            console.error("BotForge API error:", error);

            return json({
                error: "An internal server error occurred."
            }, 500, request, env);
        }
    }
};

/* ============================================================
   RESPONSE HELPERS
============================================================ */

function corsHeaders(request, env) {
    const origin = request.headers.get("Origin");

    const allowedOrigin =
        env.FRONTEND_URL ||
        "https://botforgesite.pages.dev";

    const headers = {
        "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Credentials": "true",
        "Vary": "Origin"
    };

    if (origin === allowedOrigin) {
        headers["Access-Control-Allow-Origin"] = origin;
    }

    return headers;
}

function json(data, status = 200, request, env) {
    const headers = {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        ...corsHeaders(request, env)
    };

    /* Allow logout and session revocation to clear the cookie. */
    if (env?.__cookie) {
        headers["Set-Cookie"] = env.__cookie;
    }

    return new Response(JSON.stringify(data), {
        status,
        headers
    });
}

function redirect(url, status = 302, headers = {}) {
    return new Response(null, {
        status,
        headers: {
            Location: url,
            ...headers
        }
    });
}

function unauthorized(request, env) {
    return json({
        error: "Authentication required."
    }, 401, request, env);
}

function forbidden(request, env) {
    return json({
        error: "You do not have permission to perform this action."
    }, 403, request, env);
}

async function readJSON(request) {
    try {
        return await request.json();
    } catch {
        return null;
    }
}

function cleanText(value, maxLength = 500) {
    if (typeof value !== "string") return "";

    return value
        .trim()
        .slice(0, maxLength);
}

function now() {
    return Math.floor(Date.now() / 1000);
}

function randomToken(length = 32) {
    const bytes = crypto.getRandomValues(
        new Uint8Array(length)
    );

    return Array.from(bytes)
        .map(byte => byte.toString(16).padStart(2, "0"))
        .join("");
}

async function hashToken(token) {
    const data = new TextEncoder().encode(token);

    const digest = await crypto.subtle.digest(
        "SHA-256",
        data
    );

    return Array.from(new Uint8Array(digest))
        .map(byte => byte.toString(16).padStart(2, "0"))
        .join("");
}

function parseCookies(request) {
    const cookieHeader = request.headers.get("Cookie") || "";

    const cookies = {};

    for (const item of cookieHeader.split(";")) {
        const separator = item.indexOf("=");

        if (separator < 0) continue;

        const key = item.slice(0, separator).trim();
        const value = item.slice(separator + 1).trim();

        cookies[key] = decodeURIComponent(value);
    }

    return cookies;
}

function sessionCookie(token, maxAge) {
    return [
        `${COOKIE_NAME}=${encodeURIComponent(token)}`,
        "HttpOnly",
        "Secure",
        "SameSite=None",
        "Path=/",
        `Max-Age=${maxAge}`
    ].join("; ");
}

function expiredSessionCookie() {
    return [
        `${COOKIE_NAME}=`,
        "HttpOnly",
        "Secure",
        "SameSite=None",
        "Path=/",
        "Max-Age=0"
    ].join("; ");
}

function safeDiscordAvatar(discordId, avatar) {
    if (!discordId || !avatar) return "";

    return `https://cdn.discordapp.com/avatars/${encodeURIComponent(discordId)}/${encodeURIComponent(avatar)}.png?size=128`;
}

function publicUser(user) {
    return {
        id: user.id,
        discordId: user.discord_id,
        username: user.username,
        globalName: user.global_name,
        avatar: safeDiscordAvatar(
            user.discord_id,
            user.avatar
        ),
        displayName: user.display_name || user.global_name || user.username,
        role: user.role || "USER",
        profileVisibility: user.profile_visibility,
        showOnline: Boolean(user.show_online),
        createdAt: user.created_at
    };
}

/* ============================================================
   DISCORD OAUTH
============================================================ */

async function discordLogin(request, env) {
    if (!env.DISCORD_CLIENT_ID || !env.DISCORD_REDIRECT_URI) {
        return json({
            error: "Discord OAuth has not been configured."
        }, 503, request, env);
    }

    const state = randomToken(24);

    await env.DB.prepare(`
        INSERT INTO oauth_states (state, expires_at)
        VALUES (?, ?)
    `).bind(
        state,
        now() + 600
    ).run();

    const params = new URLSearchParams({
        client_id: env.DISCORD_CLIENT_ID,
        redirect_uri: env.DISCORD_REDIRECT_URI,
        response_type: "code",
        scope: "identify",
        state
    });

    return redirect(
        `https://discord.com/oauth2/authorize?${params.toString()}`
    );
}
async function discordCallback(request, env) {
    const url = new URL(request.url);

    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const oauthError = url.searchParams.get("error");

    const frontend = env.FRONTEND_URL ||
        "https://botforgesite.pages.dev";

    if (oauthError || !code || !state) {
        return redirect(`${frontend}/?login=failed`);
    }

    const stateRecord = await env.DB.prepare(`
        SELECT state
        FROM oauth_states
        WHERE state = ?
        AND expires_at > ?
    `).bind(
        state,
        now()
    ).first();

    if (!stateRecord) {
        return redirect(`${frontend}/?login=invalid_state`);
    }

    await env.DB.prepare(`
        DELETE FROM oauth_states
        WHERE state = ?
    `).bind(state).run();

    const tokenResponse = await fetch(
        "https://discord.com/api/oauth2/token",
        {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded"
            },
            body: new URLSearchParams({
                client_id: env.DISCORD_CLIENT_ID,
                client_secret: env.DISCORD_CLIENT_SECRET,
                grant_type: "authorization_code",
                code,
                redirect_uri: env.DISCORD_REDIRECT_URI
            })
        }
    );

    if (!tokenResponse.ok) {
        console.error(
            "Discord token exchange failed:",
            tokenResponse.status
        );

        return redirect(`${frontend}/?login=failed`);
    }

    const tokenData = await tokenResponse.json();

    const discordResponse = await fetch(
        "https://discord.com/api/users/@me",
        {
            headers: {
                Authorization: `Bearer ${tokenData.access_token}`
            }
        }
    );

    if (!discordResponse.ok) {
        return redirect(`${frontend}/?login=failed`);
    }

    const discordUser = await discordResponse.json();

    if (!discordUser.id || !discordUser.username) {
        return redirect(`${frontend}/?login=failed`);
    }

    const timestamp = now();

    await env.DB.prepare(`
        INSERT INTO users (
            id,
            discord_id,
            username,
            global_name,
            avatar,
            display_name,
            profile_visibility,
            show_online,
            created_at,
            updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, 'public', 1, ?, ?)
        ON CONFLICT(discord_id) DO UPDATE SET
            username = excluded.username,
            global_name = excluded.global_name,
            avatar = excluded.avatar,
            updated_at = excluded.updated_at
    `).bind(
        discordUser.id,
        discordUser.id,
        discordUser.username,
        discordUser.global_name || null,
        discordUser.avatar || null,
        discordUser.global_name || discordUser.username,
        timestamp,
        timestamp
    ).run();

    const user = await env.DB.prepare(`
        SELECT *
        FROM users
        WHERE discord_id = ?
    `).bind(discordUser.id).first();

    if (!user) {
        return redirect(`${frontend}/?login=failed`);
    }

    const token = randomToken(32);
    const tokenHash = await hashToken(token);

    const durationDays = Math.min(
        Math.max(
            Number(env.SESSION_DURATION_DAYS) || DEFAULT_SESSION_DAYS,
            1
        ),
        90
    );

    const expiresAt = timestamp + durationDays * 86400;

    await env.DB.prepare(`
        INSERT INTO sessions (
            token_hash,
            user_id,
            expires_at,
            created_at
        )
        VALUES (?, ?, ?, ?)
    `).bind(
        tokenHash,
        user.id,
        expiresAt,
        timestamp
    ).run();

    return redirect(
        `${frontend}/?login=success`,
        302,
        {
            "Set-Cookie": sessionCookie(
                token,
                durationDays * 86400
            )
        }
    );
}

/* ============================================================
   SESSION MANAGEMENT
============================================================ */

async function getCurrentUser(request, env) {
    const cookies = parseCookies(request);
    const token = cookies[COOKIE_NAME];

    if (!token) return null;

    const tokenHash = await hashToken(token);

    const user = await env.DB.prepare(`
        SELECT
            users.*,
            sessions.expires_at
        FROM sessions
        JOIN users
            ON users.id = sessions.user_id
        WHERE sessions.token_hash = ?
        AND sessions.expires_at > ?
        LIMIT 1
    `).bind(
        tokenHash,
        now()
    ).first();

    if (!user) return null;

    user.role = await getRole(user, env);

    return user;
}

/*
 * Return the signed-in user's active sessions.
 * The session token itself is never exposed.
 * The SHA-256 token hash is used only as a revocation identifier.
 */

async function listSessions(request, env, user) {
    const cookies = parseCookies(request);
    const currentToken = cookies[COOKIE_NAME];

    const currentTokenHash = currentToken
        ? await hashToken(currentToken)
        : null;

    const result = await env.DB.prepare(`
        SELECT
            token_hash,
            created_at,
            expires_at
        FROM sessions
        WHERE user_id = ?
        AND expires_at > ?
        ORDER BY created_at DESC
        LIMIT 50
    `).bind(
        user.id,
        now()
    ).all();

    const sessions = (result.results || []).map(session => ({
        id: session.token_hash,
        current: session.token_hash === currentTokenHash,
        createdAt: session.created_at,
        expiresAt: session.expires_at
    }));

    return json({
        success: true,
        sessions,
        total: sessions.length
    }, 200, request, env);
}

/*
 * Revoke one of the signed-in user's sessions.
 * A user cannot revoke another user's session.
 */

async function revokeSession(sessionId, request, env, user) {
    if (
        typeof sessionId !== "string" ||
        !/^[a-f0-9]{64}$/i.test(sessionId)
    ) {
        return json({
            error: "Invalid session ID."
        }, 400, request, env);
    }

    const session = await env.DB.prepare(`
        SELECT token_hash
        FROM sessions
        WHERE token_hash = ?
        AND user_id = ?
        LIMIT 1
    `).bind(
        sessionId,
        user.id
    ).first();

    if (!session) {
        return json({
            error: "Session not found."
        }, 404, request, env);
    }

    await env.DB.prepare(`
        DELETE FROM sessions
        WHERE token_hash = ?
        AND user_id = ?
    `).bind(
        sessionId,
        user.id
    ).run();

    const cookies = parseCookies(request);
    const currentToken = cookies[COOKIE_NAME];

    const isCurrentSession = currentToken
        ? await hashToken(currentToken) === sessionId
        : false;

    const responseEnv = isCurrentSession
        ? envWithCookie(env, expiredSessionCookie())
        : env;

    return json({
        success: true,
        revoked: true,
        currentSession: isCurrentSession,
        message: isCurrentSession
            ? "This session has been revoked. You have been signed out."
            : "Session revoked successfully."
    }, 200, request, responseEnv);
}

async function logout(request, env) {
    const cookies = parseCookies(request);
    const token = cookies[COOKIE_NAME];

    if (token) {
        const tokenHash = await hashToken(token);

        await env.DB.prepare(`
            DELETE FROM sessions
            WHERE token_hash = ?
        `).bind(tokenHash).run();
    }

    return json({
        success: true,
        message: "You have been signed out."
    }, 200, request, envWithCookie(env, expiredSessionCookie()));
}

/*
 * Helper for responses that need to set a cookie.
 */

function envWithCookie(env, cookie) {
    return {
        ...env,
        __cookie: cookie
    };
}

/* ============================================================
   PERMISSIONS
============================================================ */

async function getRole(user, env) {
    if (!user) return null;
    await ensureDeveloperSchema(env);

    if (
        env.OWNER_ID &&
        user.discord_id === String(env.OWNER_ID)
    ) {
        return "OWNER";
    }

    const record = await env.DB.prepare(`
        SELECT role
        FROM roles
        WHERE user_id = ?
        LIMIT 1
    `).bind(user.id).first();

    if (record?.role) return record.role;
    const developer = await env.DB.prepare("SELECT status FROM developer_requests WHERE user_id = ? AND status = 'accepted' LIMIT 1").bind(user.id).first();
    return developer ? "DEVELOPER" : "USER";
}

function roleLevel(role) {
    const levels = {
        USER: 0,
        DEVELOPER: 1,
        MOD: 2,
        ADMIN: 3,
        OWNER: 4
    };

    return levels[role] ?? 0;
}

function canReview(role) {
    return ["OWNER", "MOD", "ADMIN"].includes(role);
}

function canManageStaff(role, targetRole) {
    if (role === "OWNER") {
        return ["ADMIN", "MOD"].includes(targetRole);
    }

    if (role === "MOD") {
        return targetRole === "ADMIN";
    }

    return false;
}

async function requireRole(user, env, allowedRoles) {
    const role = await getRole(user, env);

    return allowedRoles.includes(role);
}
/* ============================================================
   APP DIRECTORY
============================================================ */

async function listApps(request, env) {
    const url = new URL(request.url);

    const search = cleanText(
        url.searchParams.get("search") || "",
        100
    );

    const category = cleanText(
        url.searchParams.get("category") || "",
        40
    ).toLowerCase();

    const sort = cleanText(
        url.searchParams.get("sort") || "newest",
        30
    );

    const page = Math.max(
        1,
        Math.min(
            Number(url.searchParams.get("page")) || 1,
            10000
        )
    );

    const limit = 12;
    const offset = (page - 1) * limit;

    const settings = await readSettings(env);

    if (settings.directoryEnabled === false) {
        return json({
            apps: [],
            items: [],
            total: 0,
            page,
            limit,
            disabled: true
        }, 200, request, env);
    }

    const conditions = ["status = 'published'"];
    const bindings = [];

    if (search) {
        conditions.push(`
            (
                name LIKE ?
                OR description LIKE ?
                OR category LIKE ?
            )
        `);

        const term = `%${search}%`;

        bindings.push(term, term, term);
    }

    if (
        category &&
        category !== "all" &&
        /^[a-z0-9_-]{1,40}$/.test(category)
    ) {
        conditions.push(`(
            category = ?
            OR (',' || REPLACE(COALESCE(optional_category, ''), ' ', '') || ',') LIKE ?
        )`);
        bindings.push(category, `%,${category},%`);
    }

    const where = conditions.join(" AND ");

    const order = {
        newest: "created_at DESC",
        oldest: "created_at ASC",
        name: "name COLLATE NOCASE ASC",
        popular: "created_at DESC"
    }[sort] || "created_at DESC";

    const count = await env.DB.prepare(`
        SELECT COUNT(*) AS total
        FROM apps
        WHERE ${where}
    `).bind(...bindings).first();

    const result = await env.DB.prepare(`
        SELECT
            apps.*,
            users.display_name AS owner_name,
            users.username AS owner_username
        FROM apps
        LEFT JOIN users
            ON users.id = apps.owner_id
        WHERE ${where}
        ORDER BY ${order}
        LIMIT ?
        OFFSET ?
    `).bind(
        ...bindings,
        limit,
        offset
    ).all();

    const apps = (result.results || []).map(publicApp);

    return json({
        apps,
        items: apps,
        total: count?.total || 0,
        page,
        limit,
        totalPages: Math.ceil((count?.total || 0) / limit)
    }, 200, request, env);
}

async function trackAppInvite(id, request, env) {
    const app = await env.DB.prepare(`
        SELECT invite_url
        FROM apps
        WHERE id = ?
        AND status = 'published'
    `).bind(id).first();

    if (!app || !app.invite_url) {
        return json({
            error: "APP invitation not found."
        }, 404, request, env);
    }

    await env.DB.prepare(`
        INSERT INTO app_invite_clicks (
            id,
            app_id,
            created_at
        )
        VALUES (?, ?, ?)
    `).bind(
        crypto.randomUUID(),
        id,
        now()
    ).run();

    return Response.redirect(app.invite_url, 302);
}

async function getAppImage(id, kind, request, env) {
    const imageConfig = {
        botcon: {
            table: "botcon_images",
            chunks: "botcon_image_chunks"
        },
        showcase: {
            table: "showcase_images",
            chunks: "showcase_image_chunks"
        }
    };

    const config = imageConfig[kind];

    if (!config) {
        return json({ error: "Invalid image type." }, 400, request, env);
    }

    const image = await env.DB.prepare(`
        SELECT *
        FROM ${config.table}
        WHERE submission_id = ?
    `).bind(id).first();

    if (!image) {
        return json({ error: "Image not found." }, 404, request, env);
    }

    // BotCon without an uploaded image uses the creator's profile picture.
    if (kind === "botcon" && image.source_type === "pfpic") {
        if (!image.avatar_url) {
            return json({ error: "Profile picture unavailable." }, 404, request, env);
        }

        return Response.redirect(image.avatar_url, 302);
    }

    const result = await env.DB.prepare(`
        SELECT chunk_index, data
        FROM ${config.chunks}
        WHERE image_id = ?
        ORDER BY chunk_index ASC
    `).bind(image.id).all();

    const chunks = result.results || [];

    if (!chunks.length) {
        return json({ error: "Image data unavailable." }, 404, request, env);
    }

    const base64 = chunks.map(chunk => chunk.data).join("");

    let binary;

    try {
        binary = atob(base64);
    } catch {
        return json({ error: "Invalid stored image data." }, 500, request, env);
    }

    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }

    return new Response(bytes, {
        status: 200,
        headers: {
            "Content-Type": "image/png",
            "Content-Length": String(bytes.length),
            "Cache-Control": "public, max-age=86400",
            "X-Content-Type-Options": "nosniff"
        }
    });
}

async function getApp(id, request, env) {
    const app = await env.DB.prepare(`
        SELECT
            apps.*,
            users.display_name AS owner_name,
            users.username AS owner_username
        FROM apps
        LEFT JOIN users
            ON users.id = apps.owner_id
        WHERE apps.id = ?
        AND apps.status = 'published'
    `).bind(id).first();

    if (!app) {
        return json({
            error: "APP not found."
        }, 404, request, env);
    }

    return json({
        app: publicApp(app)
    }, 200, request, env);
}

async function getAppBySlug(slug, request, env) {
    const result = await env.DB.prepare(`
        SELECT
            apps.*,
            users.display_name AS owner_name,
            users.username AS owner_username
        FROM apps
        LEFT JOIN users
            ON users.id = apps.owner_id
        WHERE apps.status = 'published'
    `).all();

    const normaliseSlug = (value) =>
        String(value || "")
            .trim()
            .replace(/\s+/g, "_")
            .toLowerCase();

    const matches = (result.results || []).filter(
        app => normaliseSlug(app.name) === normaliseSlug(slug)
    );

    if (matches.length === 0) {
        return json({
            error: "APP not found."
        }, 404, request, env);
    }

    if (matches.length > 1) {
        return json({
            error: "Multiple APPs have this name."
        }, 409, request, env);
    }

    return json({
        app: publicApp(matches[0])
    }, 200, request, env);
}

function publicApp(app) {
    return {
        id: app.id,
        name: app.name,
        description: app.description || "",
        category: app.category,
        optionalCategory: app.optional_category || "",
        appUsage: app.app_usage || "server_bot",
        cost: app.cost,
        botCost: app.cost,
        inviteUrl: app.invite_url || "",
        invite: app.invite_url || "",
        owner: app.owner_name || app.owner_username || "BotForge Developer",
        ownerName: app.owner_name || app.owner_username || "BotForge Developer",
        icon: app.icon || "",
        iconUrl: `/api/apps/${encodeURIComponent(app.id)}/images/botcon`,
        showcaseImageUrl: `/api/apps/${encodeURIComponent(app.id)}/images/showcase`,
        createdAt: app.created_at
    };
}


/* ============================================================
   APP DISCUSSIONS
============================================================ */

async function getAppComments(appId, request, env, user) {
    const app = await env.DB.prepare(`
        SELECT id
        FROM apps
        WHERE id = ?
        AND status = 'published'
    `).bind(appId).first();

    if (!app) {
        return json({
            error: "APP not found."
        }, 404, request, env);
    }

    const result = await env.DB.prepare(`
        SELECT
            c.id,
            c.app_id,
            c.user_id,
            c.parent_comment_id,
            c.content,
            c.created_at,
            c.updated_at,

            u.username,
            u.display_name,
            u.global_name,
            u.avatar,
            u.discord_id,
            u.profile_visibility,

            (
                SELECT COUNT(*)
                FROM app_comment_votes v
                WHERE v.comment_id = c.id
                AND v.vote = 1
            ) AS upvotes,

            (
                SELECT COUNT(*)
                FROM app_comment_votes v
                WHERE v.comment_id = c.id
                AND v.vote = -1
            ) AS downvotes,

            (
                SELECT v.vote
                FROM app_comment_votes v
                WHERE v.comment_id = c.id
                AND v.user_id = ?
            ) AS my_vote

        FROM app_comments c

        JOIN users u
            ON u.id = c.user_id

        WHERE c.app_id = ?

        ORDER BY c.created_at ASC
    `).bind(
        user?.id || "",
        appId
    ).all();

    const comments = (result.results || []).map(item => {
        const isPrivate =
            item.profile_visibility === "private";

        return {
            id: item.id,
            appId: item.app_id,
            userId: item.user_id,
            parentCommentId: item.parent_comment_id,
            content: item.content,
            createdAt: item.created_at,
            updatedAt: item.updated_at,

            author: {
                displayName: isPrivate
                    ? "Private user"
                    : item.display_name ||
                      item.global_name ||
                      item.username,

                username: isPrivate
                    ? ""
                    : item.username,

                avatar: isPrivate
                    ? ""
                    : safeDiscordAvatar(
                        item.discord_id,
                        item.avatar
                    )
            },

            upvotes: Number(item.upvotes || 0),
            downvotes: Number(item.downvotes || 0),
            myVote: Number(item.my_vote || 0),

            isMine: Boolean(
                user && user.id === item.user_id
            )
        };
    });

    return json({
        success: true,
        comments
    }, 200, request, env);
}


async function createAppComment(
    appId,
    request,
    env,
    user
) {
    const app = await env.DB.prepare(`
        SELECT id
        FROM apps
        WHERE id = ?
        AND status = 'published'
    `).bind(appId).first();

    if (!app) {
        return json({
            error: "APP not found."
        }, 404, request, env);
    }

    const body = await readJSON(request);

    if (!body || typeof body.content !== "string") {
        return json({
            error: "Comment content is required."
        }, 400, request, env);
    }

    const content = body.content.trim();

    if (!content || content.length > 3000) {
        return json({
            error: "Comments must contain 1–3000 characters."
        }, 400, request, env);
    }

    const parentCommentId = cleanText(
        body.parentCommentId || "",
        100
    ) || null;

    if (parentCommentId) {
        const parent = await env.DB.prepare(`
            SELECT id
            FROM app_comments
            WHERE id = ?
            AND app_id = ?
        `).bind(
            parentCommentId,
            appId
        ).first();

        if (!parent) {
            return json({
                error: "Parent comment not found."
            }, 404, request, env);
        }
    }

    const id = crypto.randomUUID();
    const timestamp = now();

    await env.DB.prepare(`
        INSERT INTO app_comments (
            id,
            app_id,
            user_id,
            parent_comment_id,
            content,
            created_at
        )
        VALUES (?, ?, ?, ?, ?, ?)
    `).bind(
        id,
        appId,
        user.id,
        parentCommentId,
        content,
        timestamp
    ).run();

    return json({
        success: true,
        commentId: id,
        message: "Comment posted."
    }, 201, request, env);
}


async function editAppComment(
    commentId,
    request,
    env,
    user
) {
    const comment = await env.DB.prepare(`
        SELECT id, user_id
        FROM app_comments
        WHERE id = ?
    `).bind(commentId).first();

    if (!comment) {
        return json({
            error: "Comment not found."
        }, 404, request, env);
    }

    if (comment.user_id !== user.id) {
        return forbidden(request, env);
    }

    const body = await readJSON(request);

    if (!body || typeof body.content !== "string") {
        return json({
            error: "Comment content is required."
        }, 400, request, env);
    }

    const content = body.content.trim();

    if (!content || content.length > 3000) {
        return json({
            error: "Comments must contain 1–3000 characters."
        }, 400, request, env);
    }

    await env.DB.prepare(`
        UPDATE app_comments
        SET
            content = ?,
            updated_at = ?
        WHERE id = ?
        AND user_id = ?
    `).bind(
        content,
        now(),
        commentId,
        user.id
    ).run();

    return json({
        success: true,
        message: "Comment updated."
    }, 200, request, env);
}


async function deleteAppComment(
    commentId,
    request,
    env,
    user
) {
    const comment = await env.DB.prepare(`
        SELECT id, user_id
        FROM app_comments
        WHERE id = ?
    `).bind(commentId).first();

    if (!comment) {
        return json({
            error: "Comment not found."
        }, 404, request, env);
    }

    if (comment.user_id !== user.id) {
        return forbidden(request, env);
    }

    await env.DB.prepare(`
        DELETE FROM app_comments
        WHERE id = ?
        AND user_id = ?
    `).bind(
        commentId,
        user.id
    ).run();

    return json({
        success: true,
        message: "Comment deleted."
    }, 200, request, env);
}


async function voteAppComment(
    commentId,
    request,
    env,
    user
) {
    const comment = await env.DB.prepare(`
        SELECT c.id
        FROM app_comments c
        JOIN apps a
            ON a.id = c.app_id
        WHERE c.id = ?
        AND a.status = 'published'
    `).bind(commentId).first();

    if (!comment) {
        return json({
            error: "Comment not found."
        }, 404, request, env);
    }

    const body = await readJSON(request);

    if (
        !body ||
        ![-1, 0, 1].includes(body.vote)
    ) {
        return json({
            error: "Vote must be 1, -1, or 0."
        }, 400, request, env);
    }

    if (body.vote === 0) {
        await env.DB.prepare(`
            DELETE FROM app_comment_votes
            WHERE comment_id = ?
            AND user_id = ?
        `).bind(
            commentId,
            user.id
        ).run();
    } else {
        await env.DB.prepare(`
            INSERT INTO app_comment_votes (
                id,
                comment_id,
                user_id,
                vote,
                created_at
            )
            VALUES (?, ?, ?, ?, ?)

            ON CONFLICT(comment_id, user_id)
            DO UPDATE SET
                vote = excluded.vote,
                created_at = excluded.created_at
        `).bind(
            crypto.randomUUID(),
            commentId,
            user.id,
            body.vote,
            now()
        ).run();
    }

    return json({
        success: true,
        vote: body.vote,
        message: body.vote === 0
            ? "Vote removed."
            : "Vote saved."
    }, 200, request, env);
}


/* ============================================================
   APP SUBMISSIONS
============================================================ */

function validDiscordInvite(value) {
    try {
        const url = new URL(value);

        if (url.protocol !== "https:") return false;

        const host = url.hostname.toLowerCase();

        if (
            host !== "discord.com" &&
            host !== "www.discord.com" &&
            host !== "discordapp.com" &&
            host !== "www.discordapp.com"
        ) {
            return false;
        }

        if (url.pathname !== "/oauth2/authorize") {
            return false;
        }

        const clientId = url.searchParams.get("client_id");
        const permissions = url.searchParams.get("permissions");
        const scopes = url.searchParams.get("scope") || "";

        if (!clientId || !/^\d{17,20}$/.test(clientId)) {
            return false;
        }

        if (!scopes.split(" ").includes("bot")) {
            return false;
        }

        if (permissions && !/^\d+$/.test(permissions)) {
            return false;
        }

        return true;
    } catch {
        return false;
    }
}


function validateBpsImagePayload(
    payload,
    imageType,
    user
) {
    if (imageType === "showcase" && payload == null) {
        return null;
    }

    if (!payload || typeof payload !== "object") {
        throw new Error(`${imageType} image payload is missing.`);
    }

    const resolution = Number(payload.resolution);

    if (![64, 128, 256, 512].includes(resolution)) {
        throw new Error(`${imageType} image has an unsupported resolution.`);
    }

    if (
        Number(payload.width) !== resolution ||
        Number(payload.height) !== resolution
    ) {
        throw new Error(`${imageType} image dimensions do not match its resolution.`);
    }

    const sourceType = payload.sourceType;

    if (
        imageType === "botcon" &&
        !["upload", "pfpic"].includes(sourceType)
    ) {
        throw new Error("Invalid BotCon image source.");
    }

    if (
        imageType === "showcase" &&
        sourceType !== "upload"
    ) {
        throw new Error("Invalid Showcasing image source.");
    }

    let data = null;

    if (sourceType === "upload") {
        if (
            payload.encoding !== "png-data-url" ||
            payload.mimeType !== "image/png" ||
            typeof payload.dataUrl !== "string"
        ) {
            throw new Error(`${imageType} image must be a prepared PNG image.`);
        }

        const match = payload.dataUrl.match(
            /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/
        );

        if (!match) {
            throw new Error(`${imageType} image data is invalid.`);
        }

        const base64 = match[1];

        if (
            base64.length > 4 * 1024 * 1024 ||
            base64.length % 4 !== 0
        ) {
            throw new Error(`${imageType} image is too large.`);
        }

        data = base64;
    }

    let avatarUrl = "";

    if (imageType === "botcon" && sourceType === "pfpic") {
        if (user.discord_id && user.avatar) {
            avatarUrl =
                `https://cdn.discordapp.com/avatars/` +
                `${encodeURIComponent(user.discord_id)}/` +
                `${encodeURIComponent(user.avatar)}.png?size=512`;
        }
    }

    return {
        sourceType,
        mimeType: sourceType === "upload" ? "image/png" : null,
        resolution,
        width: resolution,
        height: resolution,
        originalName: sourceType === "upload"
            ? cleanText(payload.originalName || "uploaded-image.png", 255)
            : null,
        data,
        byteLength: data
            ? Math.floor(data.length * 3 / 4)
            : 0,
        avatarUrl
    };
}

async function storeBpsImage(
    env,
    submissionId,
    userId,
    imageType,
    image
) {
    if (!image) return;

    const imageId = crypto.randomUUID();
    const timestamp = now();

    const metadataTable = imageType === "botcon"
        ? "botcon_images"
        : "showcase_images";

    const chunksTable = imageType === "botcon"
        ? "botcon_image_chunks"
        : "showcase_image_chunks";

    await env.DB.prepare(`
        INSERT INTO ${metadataTable} (
            id,
            submission_id,
            user_id,
            source_type,
            mime_type,
            resolution,
            width,
            height,
            original_name,
            byte_length,
            avatar_url,
            created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
        imageId,
        submissionId,
        userId,
        image.sourceType,
        image.mimeType,
        image.resolution,
        image.width,
        image.height,
        image.originalName,
        image.byteLength,
        image.avatarUrl || null,
        timestamp
    ).run();

    if (!image.data) return;

    const chunkSize = 48000;
    const statements = [];

    for (
        let offset = 0, chunkIndex = 0;
        offset < image.data.length;
        offset += chunkSize, chunkIndex++
    ) {
        const chunk = image.data.slice(
            offset,
            offset + chunkSize
        );

        statements.push(
            env.DB.prepare(`
                INSERT INTO ${chunksTable} (
                    image_id,
                    chunk_index,
                    data
                )
                VALUES (?, ?, ?)
            `).bind(
                imageId,
                chunkIndex,
                chunk
            )
        );
    }

    try {
        const batchSize = 50;

        for (
            let index = 0;
            index < statements.length;
            index += batchSize
        ) {
            await env.DB.batch(
                statements.slice(index, index + batchSize)
            );
        }
    } catch (error) {
        await env.DB.prepare(`
            DELETE FROM ${metadataTable}
            WHERE id = ?
        `).bind(imageId).run();

        throw error;
    }
}

async function createSubmission(request, env, user) {
    if (!isDeveloperOrHigher(await getRole(user, env))) return json({ error: "Developer access is required to publish or manage APPs." }, 403, request, env);
    const settings = await readSettings(env);

    if (settings.submissionsEnabled === false) {
        return json({
            error: "APP submissions are currently disabled."
        }, 403, request, env);
    }

    const body = await readJSON(request);

    if (!body) {
        return json({
            error: "Invalid request body."
        }, 400, request, env);
    }

    const name = cleanText(body.name, 80);
    const appUsage = cleanText(body.appUsage, 30).toLowerCase();
    const inviteUrl = cleanText(body.inviteUrl || body.invite, 500);
    const description = cleanText(body.description, 1500);
    const category = cleanText(body.category, 40).toLowerCase();
    const optionalCategory = cleanText(body.optionalCategory, 10000);
    const cost = cleanText(body.cost, 30);

    if (name.length < 2) {
        return json({
            error: "APP name must contain at least 2 characters."
        }, 400, request, env);
    }

    if (!["server_bot", "management_app"].includes(appUsage)) {
        return json({
            error: "Please select a valid APP usage."
        }, 400, request, env);
    }

    if (
        appUsage === "server_bot" &&
        !validDiscordInvite(inviteUrl)
    ) {
        return json({
            error: "Please provide a valid Discord bot OAuth invite URL."
        }, 400, request, env);
    }

    if (
        appUsage === "management_app" &&
        inviteUrl
    ) {
        return json({
            error: "Management APPs must not include a bot OAuth invite URL."
        }, 400, request, env);
    }

    if (!ALLOWED_CATEGORIES.includes(category)) {
        return json({
            error: "Please select a valid APP category."
        }, 400, request, env);
    }

    if (!["Free", "Cost"].includes(cost)) {
        return json({
            error: "APP cost must be Free or Cost."
        }, 400, request, env);
    }

    if (body.acknowledgement !== true) {
        return json({
            error: "Please accept the publishing acknowledgement."
        }, 400, request, env);
    }

    let botconImage;
    let showcaseImage;

    try {
        botconImage = validateBpsImagePayload(
            body.botconImage,
            "botcon",
            user
        );

        showcaseImage = validateBpsImagePayload(
            body.showcaseImage,
            "showcase",
            user
        );
    } catch (error) {
        return json({
            error: error.message || "Invalid BPS image payload."
        }, 400, request, env);
    }

    const existing = await env.DB.prepare(`
        SELECT id
        FROM submissions
        WHERE user_id = ?
        AND status = 'pending'
        AND app_usage = ?
        AND (
            (invite_url != '' AND invite_url = ?)
            OR
            (invite_url = '' AND app_name = ?)
        )
        LIMIT 1
    `).bind(
        user.id,
        appUsage,
        inviteUrl,
        name
    ).first();

    if (existing) {
        return json({
            error: "You already have a pending submission for this APP."
        }, 409, request, env);
    }

    const id = crypto.randomUUID();
    const timestamp = now();

    await env.DB.prepare(`
        INSERT INTO submissions (
            id,
            user_id,
            app_name,
            invite_url,
            description,
            category,
            cost,
            app_usage,
            optional_category,
            status,
            created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
    `).bind(
        id,
        user.id,
        name,
        inviteUrl,
        description,
        category,
        cost,
        appUsage,
        optionalCategory,
        timestamp
    ).run();

    try {
        await storeBpsImage(
            env,
            id,
            user.id,
            "botcon",
            botconImage
        );

        await storeBpsImage(
            env,
            id,
            user.id,
            "showcase",
            showcaseImage
        );
    } catch (error) {
        await env.DB.prepare(`
            DELETE FROM submissions
            WHERE id = ?
        `).bind(id).run();

        return json({
            error: "Your APP was not submitted because its images could not be stored. Please try again."
        }, 500, request, env);
    }

    await createStaffNotifications(
        env,
        "New APP submission",
        `${name} has been submitted for review.`
    );

    await audit(
        env,
        user.id,
        "SUBMISSION_CREATED",
        id,
        {
            name,
            category,
            appUsage,
            optionalCategory,
            botconImage: botconImage.sourceType,
            showcaseImage: showcaseImage
                ? showcaseImage.sourceType
                : "default"
        }
    );

    return json({
        success: true,
        message: "Your APP has been submitted for review.",
        submission: {
            id,
            name,
            category,
            optionalCategory,
            appUsage,
            cost,
            status: "pending",
            createdAt: timestamp
        }
    }, 201, request, env);
}

/* ============================================================
   USER DASHBOARD
============================================================ */


async function getAppAnalytics(request, env, user) {
    const url = new URL(request.url);
    const selectedId = url.searchParams.get("app");

    const result = await env.DB.prepare(`
        SELECT
            apps.id,
            apps.name,

            (
                SELECT COUNT(*)
                FROM app_invite_clicks
                WHERE app_invite_clicks.app_id = apps.id
            ) AS invite_clicks,

            (
                SELECT COUNT(*)
                FROM app_likes
                WHERE app_likes.app_id = apps.id
            ) AS likes

        FROM apps
        WHERE apps.owner_id = ?
        AND apps.status = 'published'
        ORDER BY apps.created_at DESC
    `).bind(user.id).all();

    const apps = (result.results || []).map(app => ({
        id: app.id,
        name: app.name,
        inviteClicks: Number(app.invite_clicks || 0),
        likes: Number(app.likes || 0)
    }));

    const totalInviteClicks = apps.reduce(
        (sum, app) => sum + app.inviteClicks,
        0
    );

    const totalLikes = apps.reduce(
        (sum, app) => sum + app.likes,
        0
    );

    const selectedApp =
        apps.find(app => app.id === selectedId) ||
        apps[0] ||
        null;

    return json({
        apps,
        selectedApp,
        selectedStats: {
            inviteClicks: selectedApp?.inviteClicks || 0,
            likes: selectedApp?.likes || 0
        },
        totals: {
            inviteClicks: totalInviteClicks,
            likes: totalLikes
        }
    }, 200, request, env);
}

async function dashboard(request, env, user) {
    const role = await getRole(user, env);

    const [submissions, notifications, published] =
        await Promise.all([
            env.DB.prepare(`
                SELECT COUNT(*) AS total
                FROM submissions
                WHERE user_id = ?
            `).bind(user.id).first(),

            env.DB.prepare(`
                SELECT COUNT(*) AS total
                FROM notifications
                WHERE user_id = ?
                AND is_read = 0
            `).bind(user.id).first(),

            env.DB.prepare(`
                SELECT COUNT(*) AS total
                FROM apps
                WHERE owner_id = ?
            `).bind(user.id).first()
        ]);

    return json({
        user: {
            ...publicUser(user),
            role
        },
        stats: {
            submissions: submissions?.total || 0,
            unreadNotifications: notifications?.total || 0,
            publishedApps: published?.total || 0
        },
        permissions: {
            canSubmit: isDeveloperOrHigher(role),
            canPublish: isDeveloperOrHigher(role),
            isDeveloper: isDeveloperOrHigher(role),
            canReview: canReview(role),
            canManageStaff: ["OWNER", "MOD"].includes(role),
            isOwner: role === "OWNER"
        }
    }, 200, request, env);
}

async function mySubmissions(request, env, user) {
    const result = await env.DB.prepare(`
        SELECT *
        FROM submissions
        WHERE user_id = ?
        ORDER BY created_at DESC
        LIMIT 100
    `).bind(user.id).all();

    const submissions = (result.results || []).map(item => ({
        id: item.id,
        name: item.app_name,
        inviteUrl: item.invite_url,
        description: item.description,
        category: item.category,
        cost: item.cost,
        status: item.status,
        reviewMessage: item.review_message || "",
        createdAt: item.created_at,
        reviewedAt: item.reviewed_at,
        appUsage: item.app_usage || "server_bot",
        optionalCategory: item.optional_category || "",
    }));

    return json({
        submissions,
        items: submissions
    }, 200, request, env);
}
/* ============================================================
   NOTIFICATIONS
============================================================ */

async function createNotification(
    env,
    userId,
    title,
    message
) {
    await env.DB.prepare(`
        INSERT INTO notifications (
            id,
            user_id,
            title,
            message,
            is_read,
            created_at
        )
        VALUES (?, ?, ?, ?, 0, ?)
    `).bind(
        crypto.randomUUID(),
        userId,
        cleanText(title, 100),
        cleanText(message, 1000),
        now()
    ).run();
}

async function createStaffNotifications(env, title, message) {
    const staff = await env.DB.prepare(`
        SELECT users.id
        FROM users
        JOIN roles
            ON roles.user_id = users.id
        WHERE roles.role IN ('ADMIN', 'MOD')
    `).all();

    const tasks = (staff.results || []).map(member =>
        createNotification(
            env,
            member.id,
            title,
            message
        )
    );

    await Promise.all(tasks);
}

async function getNotifications(request, env, user) {
    const result = await env.DB.prepare(`
        SELECT *
        FROM notifications
        WHERE user_id = ?
        ORDER BY created_at DESC
        LIMIT 100
    `).bind(user.id).all();

    const notifications = (result.results || []).map(item => ({
        id: item.id,
        title: item.title,
        message: item.message,
        isRead: Boolean(item.is_read),
        createdAt: item.created_at
    }));

    return json({
        notifications,
        items: notifications
    }, 200, request, env);
}

async function markNotificationRead(id, request, env, user) {
    const result = await env.DB.prepare(`
        UPDATE notifications
        SET is_read = 1
        WHERE id = ?
        AND user_id = ?
    `).bind(
        id,
        user.id
    ).run();

    return json({
        success: true,
        changed: result.meta?.changes || 0
    }, 200, request, env);
}

async function markAllNotificationsRead(request, env, user) {
    await env.DB.prepare(`
        UPDATE notifications
        SET is_read = 1
        WHERE user_id = ?
    `).bind(user.id).run();

    return json({
        success: true
    }, 200, request, env);
}

/* ============================================================
   USER PROFILE
============================================================ */

async function getProfile(request, env, user) {
    return json({
        profile: {
            displayName: user.display_name || "",
            profileVisibility: user.profile_visibility || "public",
            showOnline: Boolean(user.show_online)
        }
    }, 200, request, env);
}

async function updateProfile(request, env, user) {
    const body = await readJSON(request);

    if (!body) {
        return json({
            error: "Invalid request body."
        }, 400, request, env);
    }

    const displayName = cleanText(
        body.displayName,
        32
    );

    const visibility = cleanText(
        body.profileVisibility,
        20
    );

    if (displayName.length < 2) {
        return json({
            error: "Display name must contain at least 2 characters."
        }, 400, request, env);
    }

    if (!["public", "private"].includes(visibility)) {
        return json({
            error: "Invalid profile visibility."
        }, 400, request, env);
    }

    const showOnline = body.showOnline === false ? 0 : 1;

    await env.DB.prepare(`
        UPDATE users
        SET
            display_name = ?,
            profile_visibility = ?,
            show_online = ?,
            updated_at = ?
        WHERE id = ?
    `).bind(
        displayName,
        visibility,
        showOnline,
        now(),
        user.id
    ).run();

    return json({
        success: true,
        message: "Profile updated."
    }, 200, request, env);
}

/* ============================================================
   ACCOUNT DELETION REQUESTS
============================================================ */

async function requestAccountDeletion(request, env, user) {
    const body = await readJSON(request);

    if (!body || typeof body !== "object") {
        return json({
            error: "Invalid request body."
        }, 400, request, env);
    }

    const reason = cleanText(body.reason || "", 500);

    const existing = await env.DB.prepare(`
        SELECT id, created_at
        FROM account_deletion_requests
        WHERE user_id = ?
        AND status = 'pending'
        LIMIT 1
    `).bind(user.id).first();

    if (existing) {
        return json({
            success: true,
            alreadyPending: true,
            request: {
                id: existing.id,
                status: "pending",
                createdAt: existing.created_at
            },
            message: "You already have a pending account deletion request."
        }, 200, request, env);
    }

    const id = crypto.randomUUID();
    const timestamp = now();

    await env.DB.prepare(`
        INSERT INTO account_deletion_requests (
            id,
            user_id,
            reason,
            status,
            created_at
        )
        VALUES (?, ?, ?, 'pending', ?)
    `).bind(
        id,
        user.id,
        reason,
        timestamp
    ).run();

    await audit(
        env,
        user.id,
        "ACCOUNT_DELETION_REQUESTED",
        id,
        { reason }
    );

    return json({
        success: true,
        request: {
            id,
            status: "pending",
            createdAt: timestamp
        },
        message: "Your account deletion request has been submitted for review."
    }, 201, request, env);
}

/* ============================================================
   STAFF: SUBMISSION QUEUE
============================================================ */

async function staffSubmissions(request, env, user, role) {
    if (!canReview(role)) {
        return forbidden(request, env);
    }

    const url = new URL(request.url);

    const status = cleanText(
        url.searchParams.get("status") || "pending",
        20
    );

    const allowedStatuses = [
        "pending",
        "accepted",
        "declined",
        "all"
    ];

    if (!allowedStatuses.includes(status)) {
        return json({
            error: "Invalid submission status."
        }, 400, request, env);
    }

    let query = `
        SELECT
            submissions.*,
            users.username,
            users.display_name,
            users.discord_id
        FROM submissions
        JOIN users
            ON users.id = submissions.user_id
    `;

    if (status !== "all") {
        query += " WHERE submissions.status = ?";
    }

    query += " ORDER BY submissions.created_at DESC LIMIT 200";

    const result = status === "all"
        ? await env.DB.prepare(query).all()
        : await env.DB.prepare(query).bind(status).all();

    const submissions = (result.results || []).map(item => ({
        id: item.id,
        name: item.app_name,
        inviteUrl: item.invite_url,
        description: item.description,
        category: item.category,
        cost: item.cost,
        status: item.status,
        reviewMessage: item.review_message || "",
        createdAt: item.created_at,
        submitter: {
            id: item.user_id,
            username: item.username,
            displayName: item.display_name,
            discordId: item.discord_id
        },
        appUsage: item.app_usage || "server_bot",
        optionalCategory: item.optional_category || "",

    }));

    return json({
        submissions,
        items: submissions
    }, 200, request, env);
}

/* ============================================================
   STAFF: REVIEW SUBMISSIONS
============================================================ */

async function reviewSubmission(
    id,
    request,
    env,
    user,
    role
) {
    if (!canReview(role)) {
        return forbidden(request, env);
    }

    if (!id) {
        return json({
            error: "Submission ID is required."
        }, 400, request, env);
    }

    const body = await readJSON(request);

    if (!body) {
        return json({
            error: "Invalid request body."
        }, 400, request, env);
    }

    const action = cleanText(
        body.action || body.status,
        20
    ).toLowerCase();

    if (!["accept", "decline"].includes(action)) {
        return json({
            error: "Action must be accept or decline."
        }, 400, request, env);
    }

    const submission = await env.DB.prepare(`
        SELECT *
        FROM submissions
        WHERE id = ?
    `).bind(id).first();

    if (!submission) {
        return json({
            error: "Submission not found."
        }, 404, request, env);
    }

    if (submission.status !== "pending") {
        return json({
            error: "This submission has already been reviewed."
        }, 409, request, env);
    }

    const reviewMessage = cleanText(
        body.message || body.reviewMessage || "",
        1000
    );

    const timestamp = now();

    const newStatus = action === "accept"
        ? "accepted"
        : "declined";

    if (action === "accept") {
        await env.DB.prepare(`
            INSERT INTO apps (
                id,
                owner_id,
                name,
                invite_url,
                description,
                category,
                cost,
                app_usage,
                optional_category,
                status,
                created_at,
                updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?)
        `).bind(
            submission.id,
            submission.user_id,
            submission.app_name,
            submission.invite_url,
            submission.description,
            submission.category,
            submission.cost,
            submission.app_usage || "server_bot",
            submission.optional_category || "",
            timestamp,
            timestamp
        ).run();
    }

    await env.DB.prepare(`
        UPDATE submissions
        SET
            status = ?,
            reviewed_by = ?,
            review_message = ?,
            reviewed_at = ?
        WHERE id = ?
    `).bind(
        newStatus,
        user.id,
        reviewMessage,
        timestamp,
        id
    ).run();

    await createNotification(
        env,
        submission.user_id,
        action === "accept"
            ? "APP submission accepted"
            : "APP submission declined",
        reviewMessage ||
            (action === "accept"
                ? "Your APP has been accepted and published to the BotForge directory."
                : "Your APP submission was declined.")
    );

    await audit(
        env,
        user.id,
        action === "accept"
            ? "SUBMISSION_ACCEPTED"
            : "SUBMISSION_DECLINED",
        id,
        { reviewMessage }
    );

    return json({
        success: true,
        status: newStatus,
        message: `Submission ${newStatus}.`
    }, 200, request, env);
}

/* ============================================================
   STAFF: REVIEW HISTORY
============================================================ */

async function staffHistory(request, env, user, role) {
    if (!canReview(role)) {
        return forbidden(request, env);
    }

    const result = await env.DB.prepare(`
        SELECT
            audit_logs.*,
            users.username,
            users.display_name
        FROM audit_logs
        LEFT JOIN users
            ON users.id = audit_logs.actor_id
        WHERE audit_logs.action IN (
            'SUBMISSION_ACCEPTED',
            'SUBMISSION_DECLINED'
        )
        ORDER BY audit_logs.created_at DESC
        LIMIT 200
    `).all();

    const history = (result.results || []).map(item => ({
        id: item.id,
        action: item.action,
        targetId: item.target_id,
        actor: item.display_name || item.username || "Unknown",
        details: parseJSON(item.details),
        createdAt: item.created_at
    }));

    return json({
        history,
        items: history
    }, 200, request, env);
}
/* ============================================================
   STAFF: ROLE MANAGEMENT
============================================================ */

async function listStaff(request, env, user, role) {
    if (!["OWNER", "MOD"].includes(role)) {
        return forbidden(request, env);
    }

    const result = await env.DB.prepare(`
        SELECT
            users.id,
            users.discord_id,
            users.username,
            users.global_name,
            users.display_name,
            roles.role,
            roles.created_at AS assigned_at
        FROM roles
        JOIN users
            ON users.id = roles.user_id
        ORDER BY roles.created_at DESC
    `).all();

    const staff = (result.results || []).map(member => ({
        id: member.id,
        discordId: member.discord_id,
        username: member.username,
        displayName: member.display_name || member.global_name || member.username,
        role: member.role,
        assignedAt: member.assigned_at
    }));

    return json({
        staff,
        members: staff
    }, 200, request, env);
}

async function assignStaff(request, env, user, role) {
    if (!["OWNER", "MOD"].includes(role)) {
        return forbidden(request, env);
    }

    const body = await readJSON(request);

    if (!body) {
        return json({
            error: "Invalid request body."
        }, 400, request, env);
    }

    const discordId = cleanText(
        body.discordId || body.userId,
        30
    );

    const targetRole = cleanText(
        body.role,
        20
    ).toUpperCase();

    if (!/^\d{17,20}$/.test(discordId)) {
        return json({
            error: "A valid Discord user ID is required."
        }, 400, request, env);
    }

    if (!ALLOWED_ROLES.includes(targetRole)) {
        return json({
            error: "Only ADMIN and MOD roles can be assigned."
        }, 400, request, env);
    }

    if (!canManageStaff(role, targetRole)) {
        return forbidden(request, env);
    }

    if (env.OWNER_ID && discordId === String(env.OWNER_ID)) {
        return json({
            error: "The OWNER role cannot be modified here."
        }, 403, request, env);
    }

    const target = await env.DB.prepare(`
        SELECT id, discord_id
        FROM users
        WHERE discord_id = ?
    `).bind(discordId).first();

    if (!target) {
        return json({
            error: "This user must sign in to BotForge before receiving a staff role."
        }, 404, request, env);
    }

    const currentRole = await getRole(target, env);

    if (currentRole === "OWNER") {
        return forbidden(request, env);
    }

    await env.DB.prepare(`
        INSERT INTO roles (
            user_id,
            role,
            assigned_by,
            created_at
        )
        VALUES (?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
            role = excluded.role,
            assigned_by = excluded.assigned_by,
            created_at = excluded.created_at
    `).bind(
        target.id,
        targetRole,
        user.id,
        now()
    ).run();

    await audit(
        env,
        user.id,
        "STAFF_ROLE_ASSIGNED",
        target.id,
        { role: targetRole }
    );

    await createNotification(
        env,
        target.id,
        "BotForge staff role updated",
        `You have been assigned the ${targetRole} role.`
    );

    return json({
        success: true,
        role: targetRole
    }, 200, request, env);
}

async function removeStaff(
    targetId,
    request,
    env,
    user,
    role
) {
    if (!["OWNER", "MOD"].includes(role)) {
        return forbidden(request, env);
    }

    const target = await env.DB.prepare(`
        SELECT *
        FROM users
        WHERE id = ?
    `).bind(targetId).first();

    if (!target) {
        return json({
            error: "User not found."
        }, 404, request, env);
    }

    const targetRole = await getRole(target, env);

    if (targetRole === "OWNER") {
        return forbidden(request, env);
    }

    if (!canManageStaff(role, targetRole)) {
        return forbidden(request, env);
    }

    await env.DB.prepare(`
        DELETE FROM roles
        WHERE user_id = ?
    `).bind(targetId).run();

    await audit(
        env,
        user.id,
        "STAFF_ROLE_REMOVED",
        targetId,
        { previousRole: targetRole }
    );

    await createNotification(
        env,
        targetId,
        "BotForge staff role removed",
        "Your BotForge staff permissions have been removed."
    );

    return json({
        success: true,
        message: "Staff role removed."
    }, 200, request, env);
}

/* ============================================================
   OWNER SETTINGS
============================================================ */

async function readSettings(env) {
    const result = await env.DB.prepare(`
        SELECT setting_key, setting_value
        FROM site_settings
    `).all();

    const settings = { ...DEFAULT_SETTINGS };

    for (const item of result.results || []) {
        try {
            settings[item.setting_key] = JSON.parse(
                item.setting_value
            );
        } catch {
            settings[item.setting_key] = item.setting_value;
        }
    }

    if (env.COMMUNITY_INVITE && !settings.communityInvite) {
        settings.communityInvite = env.COMMUNITY_INVITE;
    }

    return settings;
}

async function getOwnerSettings(request, env) {
    const settings = await readSettings(env);

    return json({
        settings
    }, 200, request, env);
}

async function updateOwnerSettings(request, env, user) {
    const body = await readJSON(request);

    if (!body || typeof body !== "object") {
        return json({
            error: "Invalid request body."
        }, 400, request, env);
    }

    const allowed = [
        "maintenance",
        "submissionsEnabled",
        "directoryEnabled",
        "communityInvite",
        "announcement"
    ];

    const timestamp = now();

    for (const key of allowed) {
        if (!(key in body)) continue;

        let value = body[key];

        if (
            ["maintenance", "submissionsEnabled", "directoryEnabled"].includes(key)
        ) {
            if (typeof value !== "boolean") {
                return json({
                    error: `Invalid value for ${key}.`
                }, 400, request, env);
            }
        }

        if (key === "communityInvite") {
            value = cleanText(value, 300);

            if (value && !isDiscordInvite(value)) {
                return json({
                    error: "Invalid Discord community invite URL."
                }, 400, request, env);
            }
        }

        if (key === "announcement") {
            value = cleanText(value, 1000);
        }

        await env.DB.prepare(`
            INSERT INTO site_settings (
                setting_key,
                setting_value,
                updated_by,
                updated_at
            )
            VALUES (?, ?, ?, ?)
            ON CONFLICT(setting_key) DO UPDATE SET
                setting_value = excluded.setting_value,
                updated_by = excluded.updated_by,
                updated_at = excluded.updated_at
        `).bind(
            key,
            JSON.stringify(value),
            user.id,
            timestamp
        ).run();
    }

    await audit(
        env,
        user.id,
        "OWNER_SETTINGS_UPDATED",
        null,
        { changed: Object.keys(body).filter(key => allowed.includes(key)) }
    );

    return json({
        success: true,
        settings: await readSettings(env)
    }, 200, request, env);
}

function isDiscordInvite(value) {
    try {
        const url = new URL(value);

        return (
            url.protocol === "https:" &&
            [
                "discord.gg",
                "www.discord.gg",
                "discord.com",
                "www.discord.com"
            ].includes(url.hostname.toLowerCase())
        );
    } catch {
        return false;
    }
}

/* ============================================================
   AUDIT LOGGING
============================================================ */

async function audit(
    env,
    actorId,
    action,
    targetId = null,
    details = {}
) {
    await env.DB.prepare(`
        INSERT INTO audit_logs (
            id,
            actor_id,
            action,
            target_id,
            details,
            created_at
        )
        VALUES (?, ?, ?, ?, ?, ?)
    `).bind(
        crypto.randomUUID(),
        actorId,
        action,
        targetId,
        JSON.stringify(details),
        now()
    ).run();
}

function parseJSON(value) {
    if (!value) return {};

    try {
        return JSON.parse(value);
    } catch {
        return {};
    }
}
