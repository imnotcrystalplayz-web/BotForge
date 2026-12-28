/* Extracted from worker.js; original declaration bodies preserved. */
const __bf = (() => {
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
        UPDATE apps
        SET invite_clicks = invite_clicks + 1
        WHERE id = ?
        AND status = 'published'
        AND invite_url != ''
        RETURNING invite_url
    `).bind(id).first();

    if (!app || !app.invite_url) {
        return json({
            error: "APP invitation not found."
        }, 404, request, env);
    }

    return Response.redirect(app.invite_url, 302);
}

async function getAppImage(id, kind, request, env) {
    if (kind === "botcon") return bpsImageResponse(id, request, env);
    return json({ error: "Showcase images are no longer supported." }, 404, request, env);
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
        icon: "",
        iconUrl: `/bps/generate?seed=${encodeURIComponent(app.id)}`,
        createdAt: app.created_at
    };
}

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

    const id = randomCompactId();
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
            randomCompactId(),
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

    const id = randomCompactId();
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
            optionalCategory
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
return { listApps, trackAppInvite, getAppImage, getApp, getAppBySlug, publicApp, getAppComments, createAppComment, editAppComment, deleteAppComment, voteAppComment, validDiscordInvite, isDiscordInvite, createSubmission };
})();
Object.assign(globalThis, __bf);
