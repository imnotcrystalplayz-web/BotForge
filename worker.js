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

import "./worker-modules/core/ids-bps.js";
import "./worker-modules/core/config.js";
import "./worker-modules/developer/developer.js";
import "./worker-modules/core/http.js";
import "./worker-modules/auth/auth.js";
import "./worker-modules/auth/roles.js";
import "./worker-modules/apps/apps.js";
import "./worker-modules/dashboard/dashboard.js";
import "./worker-modules/notifications/notifications.js";
import "./worker-modules/profiles/profiles.js";
import "./worker-modules/staff/staff.js";
import "./worker-modules/settings/settings.js";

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

            if (url.pathname === "/bps/generate" && method === "GET") {
                return bpsImageResponse(url.searchParams.get("seed"), request, env);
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
            console.error("BotForge API error:", {
                name: error?.name ?? null,
                message: error?.message ?? String(error),
                stack: error?.stack ?? null,
                path: url.pathname,
                method,
                colo: request.cf?.colo ?? null,
                ray: request.headers.get("cf-ray")
            });

            // Fix A: keep the error response path from throwing again.
            try {
                return json({
                    error: "An internal server error occurred."
                }, 500, request, env);
            } catch (handlerError) {
                console.error("BotForge API error handler failed:", handlerError?.stack || handlerError);
                return new Response(JSON.stringify({
                    error: "An internal server error occurred."
                }), {
                    status: 500,
                    headers: { "Content-Type": "application/json" }
                });
            }
        }
    }
};

/* ============================================================
   RESPONSE HELPERS
============================================================ */

