import { ALLOWED_CATEGORIES, ALLOWED_ROLES, DEFAULT_SETTINGS } from "./backend/core/config.js";
import { getAppComments, createAppComment, editAppComment, deleteAppComment, voteAppComment } from "./backend/services/discussions.service.js";
import { validDiscordInvite, validateBpsImagePayload, storeBpsImage, createSubmission } from "./backend/services/publishing.service.js";
import { listApps, trackAppInvite, getAppImage, getApp, getAppBySlug, publicApp } from "./backend/services/apps.service.js";
import { createNotification, createStaffNotifications, getNotifications, markNotificationRead, markAllNotificationsRead } from "./backend/services/notifications.service.js";
import { audit, parseJSON } from "./backend/services/audit.service.js";
import { discordLogin, discordCallback, getCurrentUser, listSessions, revokeSession, logout, envWithCookie, getRole, roleLevel, canReview, canManageStaff, requireRole } from "./backend/auth/authentication.js";
import {
  corsHeaders,
  json,
  redirect,
  unauthorized,
  forbidden,
  readJSON,
  cleanText,
  now,
  randomToken,
  hashToken,
  parseCookies,
  sessionCookie,
  expiredSessionCookie,
  safeDiscordAvatar,
  publicUser
} from "./backend/core/http.js";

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

            /* Staff and owner routes */

            if (url.pathname.startsWith("/api/admin/")) {
                if (!user) return unauthorized(request, env);

                const role = await getRole(user, env);

                if (!role) {
                    return forbidden(request, env);
                }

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
            canSubmit: true,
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

