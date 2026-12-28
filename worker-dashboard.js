/* Extracted from worker.js; original declaration bodies preserved. */
const __bf = (() => {
async function getAppAnalytics(request, env, user) {
    const url = new URL(request.url);
    const selectedId = url.searchParams.get("app");

    const result = await env.DB.prepare(`
        SELECT
            id,
            name,
            invite_clicks
        FROM apps
        WHERE owner_id = ?
        AND status = 'published'
        ORDER BY created_at DESC
    `).bind(user.id).all();

    let likesByApp = new Map();

    // Older production databases may not have the optional likes table yet.
    // Keep analytics available and report zero likes until that table exists.
    try {
        const likesResult = await env.DB.prepare(`
            SELECT app_id, COUNT(*) AS likes
            FROM app_likes
            GROUP BY app_id
        `).all();

        likesByApp = new Map(
            (likesResult.results || []).map(item => [
                item.app_id,
                Number(item.likes || 0)
            ])
        );
    } catch (error) {
        console.warn("APP likes are unavailable in this database:", error?.message || error);
    }

    const apps = (result.results || []).map(app => ({
        id: app.id,
        name: app.name,
        inviteClicks: Number(app.invite_clicks || 0),
        likes: likesByApp.get(app.id) || 0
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
return { getAppAnalytics, dashboard, mySubmissions };
})();
Object.assign(globalThis, __bf);
