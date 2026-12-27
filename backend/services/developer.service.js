/* Developer applications, role authorization, and request-spam controls. */
import { json, readJSON, cleanText, now, randomToken } from "../core/http.js";
import { getRole, canReview } from "../auth/authentication.js";
import { audit } from "./audit.service.js";
import { createNotification } from "./notifications.service.js";

const STAFF_ROLES = ["OWNER", "ADMIN", "MOD"];

async function activeBlock(env, userId) {
  const block = await env.DB.prepare(`
    SELECT expires_at FROM developer_request_blocks
    WHERE user_id = ? AND expires_at > ?
  `).bind(userId, now()).first();
  return block || null;
}

export async function getDeveloperRequestStatus(request, env, user) {
  const role = await getRole(user, env);
  const block = await activeBlock(env, user.id);
  const latest = await env.DB.prepare(`
    SELECT id, full_name, reason, skills, status, created_at, reviewed_at, review_message
    FROM developer_requests WHERE user_id = ?
    ORDER BY created_at DESC LIMIT 1
  `).bind(user.id).first();
  const auth = await env.DB.prepare(`
    SELECT authorized_at FROM developer_role_authorizations WHERE user_id = ?
  `).bind(user.id).first();
  return json({
    role,
    isDeveloper: ["DEVELOPER", ...STAFF_ROLES].includes(role),
    request: latest ? {
      id: latest.id, fullName: latest.full_name, reason: latest.reason,
      skills: latest.skills, status: latest.status, createdAt: latest.created_at,
      reviewedAt: latest.reviewed_at, reviewMessage: latest.review_message || ""
    } : null,
    blocked: Boolean(block),
    blockExpiresAt: block?.expires_at || null,
    developerRoleAuthorized: Boolean(auth),
    developerRoleAuthorizedAt: auth?.authorized_at || null,
    authorizationConfigured: Boolean(env.DEVELOPER_ROLE_CLIENT_ID && env.DEVELOPER_ROLE_CLIENT_SECRET && env.DEVELOPER_ROLE_REDIRECT_URI)
  }, 200, request, env);
}

export async function submitDeveloperRequest(request, env, user) {
  const role = await getRole(user, env);
  if (["DEVELOPER", ...STAFF_ROLES].includes(role)) {
    return json({ error: "Your account already has Developer access." }, 409, request, env);
  }
  const block = await activeBlock(env, user.id);
  if (block) {
    return json({
      error: "CS Team has blocked you from requesting more developer requests. Will be removed in 7 days.",
      blockedUntil: block.expires_at
    }, 403, request, env);
  }
  const existing = await env.DB.prepare(`
    SELECT id FROM developer_requests WHERE user_id = ? AND status = 'pending' LIMIT 1
  `).bind(user.id).first();
  if (existing) return json({ error: "You already have a Development Request awaiting review." }, 409, request, env);
  const body = await readJSON(request);
  if (!body) return json({ error: "Invalid request body." }, 400, request, env);
  const fullName = cleanText(body.fullName, 100);
  const reason = cleanText(body.reason, 2000);
  const skills = cleanText(body.skills, 2000);
  if (fullName.length < 2 || reason.length < 20 || skills.length < 20) {
    return json({ error: "Enter your full name and provide at least 20 characters for each description." }, 400, request, env);
  }
  const id = crypto.randomUUID();
  const timestamp = now();
  await env.DB.prepare(`
    INSERT INTO developer_requests (id, user_id, full_name, reason, skills, status, created_at)
    VALUES (?, ?, ?, ?, ?, 'pending', ?)
  `).bind(id, user.id, fullName, reason, skills, timestamp).run();
  await audit(env, user.id, "DEVELOPER_REQUEST_CREATED", id, {});
  await createNotification(env, user.id, "Development Request submitted", "Your Development Request has been sent to the CS Team for review.");
  return json({ success: true, request: { id, fullName, status: "pending", createdAt: timestamp } }, 201, request, env);
}

export async function listDeveloperRequests(request, env, user, role) {
  if (!canReview(role)) return json({ error: "You do not have permission to review developer requests." }, 403, request, env);
  const status = cleanText(new URL(request.url).searchParams.get("status") || "pending", 20);
  const allowed = ["pending", "accepted", "declined", "all"];
  if (!allowed.includes(status)) return json({ error: "Invalid request status." }, 400, request, env);
  const query = `
    SELECT r.*, u.username, u.global_name, u.display_name, u.discord_id
    FROM developer_requests r JOIN users u ON u.id = r.user_id
    ${status === "all" ? "" : "WHERE r.status = ?"}
    ORDER BY r.created_at DESC LIMIT 300
  `;
  const result = status === "all" ? await env.DB.prepare(query).all() : await env.DB.prepare(query).bind(status).all();
  const requests = (result.results || []).map(row => ({
    id: row.id, userId: row.user_id, fullName: row.full_name,
    reason: row.reason, skills: row.skills, status: row.status,
    createdAt: row.created_at, reviewedAt: row.reviewed_at,
    reviewMessage: row.review_message || "",
    user: { username: row.username, displayName: row.display_name || row.global_name || row.username, discordId: row.discord_id }
  }));
  return json({ requests }, 200, request, env);
}

export async function reviewDeveloperRequest(id, request, env, user, role) {
  if (!canReview(role)) return json({ error: "You do not have permission to review developer requests." }, 403, request, env);
  const body = await readJSON(request);
  if (!body) return json({ error: "Invalid request body." }, 400, request, env);
  const action = cleanText(body.action, 20).toLowerCase();
  const reviewMessage = cleanText(body.message, 1000);
  if (!["accept", "decline"].includes(action)) return json({ error: "Choose accept or decline." }, 400, request, env);
  const record = await env.DB.prepare("SELECT * FROM developer_requests WHERE id = ?").bind(id).first();
  if (!record || record.status !== "pending") return json({ error: "Pending developer request not found." }, 404, request, env);
  const timestamp = now();
  const status = action === "accept" ? "accepted" : "declined";
  await env.DB.prepare(`
    UPDATE developer_requests SET status = ?, reviewed_by = ?, reviewed_at = ?, review_message = ? WHERE id = ?
  `).bind(status, user.id, timestamp, reviewMessage, id).run();
  if (action === "accept") {
    await env.DB.prepare(`
      INSERT INTO developer_roles (user_id, assigned_by, created_at)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET assigned_by = excluded.assigned_by, created_at = excluded.created_at
    `).bind(record.user_id, user.id, timestamp).run();
  }
  await createNotification(env, record.user_id,
    action === "accept" ? "Developer Request accepted" : "Developer Request declined",
    reviewMessage || (action === "accept" ? "Your Developer Request was accepted. You now have the Developer role." : "Your Developer Request was declined. You may submit another request."));
  await audit(env, user.id, action === "accept" ? "DEVELOPER_REQUEST_ACCEPTED" : "DEVELOPER_REQUEST_DECLINED", id, { reviewMessage });
  return json({ success: true, status, role: action === "accept" ? "DEVELOPER" : undefined }, 200, request, env);
}

export async function blockDeveloperRequestSpam(id, request, env, user, role) {
  if (!canReview(role)) return json({ error: "You do not have permission to block developer requests." }, 403, request, env);
  const record = await env.DB.prepare("SELECT user_id FROM developer_requests WHERE id = ?").bind(id).first();
  if (!record) return json({ error: "Developer request not found." }, 404, request, env);
  const timestamp = now();
  const expiresAt = timestamp + 7 * 86400;
  await env.DB.prepare(`
    INSERT INTO developer_request_blocks (user_id, blocked_by, created_at, expires_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET blocked_by = excluded.blocked_by, created_at = excluded.created_at, expires_at = excluded.expires_at
  `).bind(record.user_id, user.id, timestamp, expiresAt).run();
  await env.DB.prepare("DELETE FROM developer_requests WHERE user_id = ?").bind(record.user_id).run();
  await createNotification(env, record.user_id, "Development Requests blocked", "CS Team has blocked you from requesting more developer requests. Will be removed in 7 days.");
  await audit(env, user.id, "DEVELOPER_REQUEST_SPAM_BLOCKED", record.user_id, { expiresAt });
  return json({ success: true, expiresAt }, 200, request, env);
}

export async function listDeveloperBlocks(request, env, user, role) {
  if (!canReview(role)) return json({ error: "You do not have permission to view request blocks." }, 403, request, env);
  const query = cleanText(new URL(request.url).searchParams.get("search"), 80);
  await env.DB.prepare("DELETE FROM developer_request_blocks WHERE expires_at <= ?").bind(now()).run();
  const pattern = `%${query.replace(/[%_\\]/g, "")}%`;
  const result = await env.DB.prepare(`
    SELECT b.user_id, b.created_at, b.expires_at, u.username, u.global_name, u.display_name, u.discord_id
    FROM developer_request_blocks b JOIN users u ON u.id = b.user_id
    WHERE (? = '' OR u.username LIKE ? OR u.global_name LIKE ? OR u.display_name LIKE ? OR u.discord_id LIKE ?)
    ORDER BY b.expires_at ASC LIMIT 200
  `).bind(query, pattern, pattern, pattern, pattern).all();
  return json({ blocks: (result.results || []).map(row => ({
    userId: row.user_id, username: row.username,
    displayName: row.display_name || row.global_name || row.username,
    discordId: row.discord_id, createdAt: row.created_at, expiresAt: row.expires_at
  })) }, 200, request, env);
}

export async function unblockDeveloperRequests(targetId, request, env, user, role) {
  if (!canReview(role)) return json({ error: "You do not have permission to unblock developer requests." }, 403, request, env);
  const result = await env.DB.prepare("DELETE FROM developer_request_blocks WHERE user_id = ?").bind(targetId).run();
  await audit(env, user.id, "DEVELOPER_REQUEST_SPAM_UNBLOCKED", targetId, {});
  return json({ success: true, unblocked: Number(result.meta?.changes || 0) > 0 }, 200, request, env);
}

export async function developerRoleAuthorizationStatus(request, env, user) {
  const role = await getRole(user, env);
  if (!["DEVELOPER", ...STAFF_ROLES].includes(role)) return json({ error: "Developer access is required." }, 403, request, env);
  const auth = await env.DB.prepare("SELECT authorized_at FROM developer_role_authorizations WHERE user_id = ?").bind(user.id).first();
  return json({ authorized: Boolean(auth), configured: Boolean(env.DEVELOPER_ROLE_CLIENT_ID && env.DEVELOPER_ROLE_CLIENT_SECRET && env.DEVELOPER_ROLE_REDIRECT_URI), authorizedAt: auth?.authorized_at || null }, 200, request, env);
}

export async function startDeveloperRoleAuthorization(request, env, user) {
  const role = await getRole(user, env);
  if (!["DEVELOPER", ...STAFF_ROLES].includes(role)) return json({ error: "Developer access is required." }, 403, request, env);
  if (!env.DEVELOPER_ROLE_CLIENT_ID || !env.DEVELOPER_ROLE_CLIENT_SECRET || !env.DEVELOPER_ROLE_REDIRECT_URI) {
    return json({ error: "BotForge Developer Role authorization is not configured yet. The CS Team must configure its Discord OAuth application." }, 503, request, env);
  }
  const state = randomToken(24);
  await env.DB.prepare("INSERT INTO developer_role_oauth_states (state, user_id, expires_at) VALUES (?, ?, ?)").bind(state, user.id, now() + 600).run();
  const params = new URLSearchParams({
    client_id: env.DEVELOPER_ROLE_CLIENT_ID,
    redirect_uri: env.DEVELOPER_ROLE_REDIRECT_URI,
    response_type: "code", scope: "identify", state
  });
  return json({ authorizationUrl: `https://discord.com/oauth2/authorize?${params.toString()}` }, 200, request, env);
}

export async function developerRoleAuthorizationCallback(request, env) {
  const url = new URL(request.url);
  const frontend = env.FRONTEND_URL || "https://botforgesite.pages.dev";
  const state = url.searchParams.get("state") || "";
  const code = url.searchParams.get("code") || "";
  if (!state || !code || !env.DEVELOPER_ROLE_CLIENT_ID || !env.DEVELOPER_ROLE_CLIENT_SECRET || !env.DEVELOPER_ROLE_REDIRECT_URI) {
    return Response.redirect(`${frontend}/publish.html?developer_auth=failed`, 302);
  }
  const stateRecord = await env.DB.prepare("SELECT user_id FROM developer_role_oauth_states WHERE state = ? AND expires_at > ?").bind(state, now()).first();
  if (!stateRecord) return Response.redirect(`${frontend}/publish.html?developer_auth=invalid_state`, 302);
  await env.DB.prepare("DELETE FROM developer_role_oauth_states WHERE state = ?").bind(state).run();
  const tokenResponse = await fetch("https://discord.com/api/oauth2/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.DEVELOPER_ROLE_CLIENT_ID,
      client_secret: env.DEVELOPER_ROLE_CLIENT_SECRET,
      grant_type: "authorization_code", code,
      redirect_uri: env.DEVELOPER_ROLE_REDIRECT_URI
    })
  });
  if (!tokenResponse.ok) return Response.redirect(`${frontend}/publish.html?developer_auth=failed`, 302);
  const tokenData = await tokenResponse.json();
  const identityResponse = await fetch("https://discord.com/api/users/@me", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` }
  });
  if (!identityResponse.ok) return Response.redirect(`${frontend}/publish.html?developer_auth=failed`, 302);
  const identity = await identityResponse.json();
  const account = await env.DB.prepare("SELECT discord_id FROM users WHERE id = ?").bind(stateRecord.user_id).first();
  if (!account || identity.id !== account.discord_id) return Response.redirect(`${frontend}/publish.html?developer_auth=account_mismatch`, 302);
  await env.DB.prepare(`
    INSERT INTO developer_role_authorizations (user_id, discord_id, authorized_at)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET discord_id = excluded.discord_id, authorized_at = excluded.authorized_at
  `).bind(stateRecord.user_id, identity.id, now()).run();
  await audit(env, stateRecord.user_id, "DEVELOPER_ROLE_APP_AUTHORIZED", stateRecord.user_id, {});
  return Response.redirect(`${frontend}/publish.html?developer_auth=success`, 302);
}
