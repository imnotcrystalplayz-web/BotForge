/* Shared HTTP, response, cookie, and primitive helpers for the Worker. */
export const COOKIE_NAME = "botforge_session";

/* ============================================================
   RESPONSE HELPERS
============================================================ */

export function corsHeaders(request, env) {
    const origin = request.headers.get("Origin");

    const allowedOrigin =
        env.FRONTEND_URL ||
        "https://botforgesite.pages.dev";

    const headers = {
        "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Allow-Credentials": "true",
        "Vary": "Origin"
    };

    if (origin === allowedOrigin) {
        headers["Access-Control-Allow-Origin"] = origin;
    }

    return headers;
}

export function json(data, status = 200, request, env) {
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

export function redirect(url, status = 302, headers = {}) {
    return new Response(null, {
        status,
        headers: {
            Location: url,
            ...headers
        }
    });
}

export function unauthorized(request, env) {
    return json({
        error: "Authentication required."
    }, 401, request, env);
}

export function forbidden(request, env) {
    return json({
        error: "You do not have permission to perform this action."
    }, 403, request, env);
}

export async function readJSON(request) {
    try {
        return await request.json();
    } catch {
        return null;
    }
}

export function cleanText(value, maxLength = 500) {
    if (typeof value !== "string") return "";

    return value
        .trim()
        .slice(0, maxLength);
}

export function now() {
    return Math.floor(Date.now() / 1000);
}

export function randomToken(length = 32) {
    const bytes = crypto.getRandomValues(
        new Uint8Array(length)
    );

    return Array.from(bytes)
        .map(byte => byte.toString(16).padStart(2, "0"))
        .join("");
}

export async function hashToken(token) {
    const data = new TextEncoder().encode(token);

    const digest = await crypto.subtle.digest(
        "SHA-256",
        data
    );

    return Array.from(new Uint8Array(digest))
        .map(byte => byte.toString(16).padStart(2, "0"))
        .join("");
}

export function parseCookies(request) {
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

export function sessionCookie(token, maxAge) {
    return [
        `${COOKIE_NAME}=${encodeURIComponent(token)}`,
        "HttpOnly",
        "Secure",
        "SameSite=None",
        "Path=/",
        `Max-Age=${maxAge}`
    ].join("; ");
}

export function expiredSessionCookie() {
    return [
        `${COOKIE_NAME}=`,
        "HttpOnly",
        "Secure",
        "SameSite=None",
        "Path=/",
        "Max-Age=0"
    ].join("; ");
}

export function safeDiscordAvatar(discordId, avatar) {
    if (!discordId || !avatar) return "";

    return `https://cdn.discordapp.com/avatars/${encodeURIComponent(discordId)}/${encodeURIComponent(avatar)}.png?size=128`;
}

export function publicUser(user) {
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
