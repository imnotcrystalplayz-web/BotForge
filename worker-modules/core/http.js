/* Extracted from worker.js; original declaration bodies preserved. */
const __bf = (() => {
function corsHeaders(request, env) {
    const origin = request.headers.get("Origin");
    const headers = {
        "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Max-Age": "86400",
        "Vary": "Origin"
    };

    const allowedOrigins = new Set([
        "https://botforgesite.pages.dev"
    ]);

    for (const configuredOrigin of String(env?.FRONTEND_URL || "").split(",")) {
        const value = configuredOrigin.trim();
        if (!value) continue;

        try {
            allowedOrigins.add(new URL(value).origin);
        } catch {
            // Ignore invalid optional origin entries.
        }
    }

    if (origin) {
        try {
            const normalizedOrigin = new URL(origin).origin;
            if (allowedOrigins.has(normalizedOrigin)) {
                headers["Access-Control-Allow-Origin"] = normalizedOrigin;
            }
        } catch {
            // Invalid Origin headers receive no CORS permission.
        }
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

function parseJSON(value) {
    if (!value) return {};

    try {
        return JSON.parse(value);
    } catch {
        return {};
    }
}
return { corsHeaders, json, redirect, unauthorized, forbidden, readJSON, cleanText, now, randomToken, hashToken, parseCookies, sessionCookie, expiredSessionCookie, safeDiscordAvatar, publicUser, parseJSON };
})();
Object.assign(globalThis, __bf);
