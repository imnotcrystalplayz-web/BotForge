/* User dashboard analytics and submission summaries. */
import { json, now } from "../core/http.js";
import { getRole, canReview, roleLevel } from "../auth/authentication.js";
import { publicUser } from "../core/http.js";
import { parseJSON } from "./audit.service.js";

/* ============================================================
   USER DASHBOARD
============================================================ */


export async function getAppAnalytics(request, env, user) {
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

export async function dashboard(request, env, user) {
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
            canSubmit: roleLevel(role) >= roleLevel("DEVELOPER"),
            canReview: canReview(role),
            canManageStaff: ["OWNER", "MOD"].includes(role),
            isOwner: role === "OWNER"
        }
    }, 200, request, env);
}

export async function mySubmissions(request, env, user) {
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
