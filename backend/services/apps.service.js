/* Public app directory queries, details, and invite tracking. */
import { ALLOWED_CATEGORIES } from "../core/config.js";
import { json, cleanText, now } from "../core/http.js";

/* ============================================================
   APP DIRECTORY
============================================================ */

export async function listApps(request, env) {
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

export async function trackAppInvite(id, request, env) {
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

export async function getAppImage(id, kind, request, env) {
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

export async function getApp(id, request, env) {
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

export async function getAppBySlug(slug, request, env) {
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

export function publicApp(app) {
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
