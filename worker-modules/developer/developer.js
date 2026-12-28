/* Extracted from worker.js; original declaration bodies preserved. */
const __bf = (() => {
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
    const id = randomCompactId(); const timestamp = now();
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
return { developerSchemaPromise, ensureDeveloperSchema, isDeveloperOrHigher, submitDeveloperRequest, listDeveloperRequests, reviewDeveloperRequest, listDeveloperBlocks, unblockDeveloperUser, getDeveloperMenu, tokenBytesToBase64, tokenBase64ToBytes, developerTokenKey, encryptDeveloperToken, decryptDeveloperToken, developerAuthorize, developerOAuthCallback, getDeveloperRequest };
})();
Object.assign(globalThis, __bf);
