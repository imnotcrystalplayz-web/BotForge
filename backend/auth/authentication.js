/* Discord OAuth, session lifecycle, and role authorization. */
import { DEFAULT_SESSION_DAYS } from "../core/config.js";
import { COOKIE_NAME, json, redirect, unauthorized, forbidden, readJSON, cleanText, now, randomToken, hashToken, parseCookies, sessionCookie, expiredSessionCookie, safeDiscordAvatar, publicUser } from "../core/http.js";


/* ============================================================
   DISCORD OAUTH
============================================================ */

export async function discordLogin(request, env) {
    if (!env.DISCORD_CLIENT_ID || !env.DISCORD_REDIRECT_URI) {
        return json({
            error: "Discord OAuth has not been configured."
        }, 503, request, env);
    }

    const state = randomToken(24);

    await env.DB.prepare(`
        INSERT INTO oauth_states (state, expires_at)
        VALUES (?, ?)
    `).bind(
        state,
        now() + 600
    ).run();

    const params = new URLSearchParams({
        client_id: env.DISCORD_CLIENT_ID,
        redirect_uri: env.DISCORD_REDIRECT_URI,
        response_type: "code",
        scope: "identify",
        state
    });

    return redirect(
        `https://discord.com/oauth2/authorize?${params.toString()}`
    );
}
export async function discordCallback(request, env) {
    const url = new URL(request.url);

    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const oauthError = url.searchParams.get("error");

    const frontend = env.FRONTEND_URL ||
        "https://botforgesite.pages.dev";

    if (oauthError || !code || !state) {
        return redirect(`${frontend}/?login=failed`);
    }

    const stateRecord = await env.DB.prepare(`
        SELECT state
        FROM oauth_states
        WHERE state = ?
        AND expires_at > ?
    `).bind(
        state,
        now()
    ).first();

    if (!stateRecord) {
        return redirect(`${frontend}/?login=invalid_state`);
    }

    await env.DB.prepare(`
        DELETE FROM oauth_states
        WHERE state = ?
    `).bind(state).run();

    const tokenResponse = await fetch(
        "https://discord.com/api/oauth2/token",
        {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded"
            },
            body: new URLSearchParams({
                client_id: env.DISCORD_CLIENT_ID,
                client_secret: env.DISCORD_CLIENT_SECRET,
                grant_type: "authorization_code",
                code,
                redirect_uri: env.DISCORD_REDIRECT_URI
            })
        }
    );

    if (!tokenResponse.ok) {
        console.error(
            "Discord token exchange failed:",
            tokenResponse.status
        );

        return redirect(`${frontend}/?login=failed`);
    }

    const tokenData = await tokenResponse.json();

    const discordResponse = await fetch(
        "https://discord.com/api/users/@me",
        {
            headers: {
                Authorization: `Bearer ${tokenData.access_token}`
            }
        }
    );

    if (!discordResponse.ok) {
        return redirect(`${frontend}/?login=failed`);
    }

    const discordUser = await discordResponse.json();

    if (!discordUser.id || !discordUser.username) {
        return redirect(`${frontend}/?login=failed`);
    }

    const timestamp = now();

    await env.DB.prepare(`
        INSERT INTO users (
            id,
            discord_id,
            username,
            global_name,
            avatar,
            display_name,
            profile_visibility,
            show_online,
            created_at,
            updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, 'public', 1, ?, ?)
        ON CONFLICT(discord_id) DO UPDATE SET
            username = excluded.username,
            global_name = excluded.global_name,
            avatar = excluded.avatar,
            updated_at = excluded.updated_at
    `).bind(
        discordUser.id,
        discordUser.id,
        discordUser.username,
        discordUser.global_name || null,
        discordUser.avatar || null,
        discordUser.global_name || discordUser.username,
        timestamp,
        timestamp
    ).run();

    const user = await env.DB.prepare(`
        SELECT *
        FROM users
        WHERE discord_id = ?
    `).bind(discordUser.id).first();

    if (!user) {
        return redirect(`${frontend}/?login=failed`);
    }

    const token = randomToken(32);
    const tokenHash = await hashToken(token);

    const durationDays = Math.min(
        Math.max(
            Number(env.SESSION_DURATION_DAYS) || DEFAULT_SESSION_DAYS,
            1
        ),
        90
    );

    const expiresAt = timestamp + durationDays * 86400;

    await env.DB.prepare(`
        INSERT INTO sessions (
            token_hash,
            user_id,
            expires_at,
            created_at
        )
        VALUES (?, ?, ?, ?)
    `).bind(
        tokenHash,
        user.id,
        expiresAt,
        timestamp
    ).run();

    // Return the opaque session token in the URL fragment. Fragments are not
    // sent to the server or in referrers; the frontend stores it and uses a
    // Bearer header to avoid cross-site cookie restrictions on pages.dev/workers.dev.
    return redirect(
        `${frontend}/?login=success#session=${encodeURIComponent(token)}`,
        302,
        { "Set-Cookie": sessionCookie(token, durationDays * 86400) }
    );
}

/* ============================================================
   SESSION MANAGEMENT
============================================================ */

export async function getCurrentUser(request, env) {
    const cookies = parseCookies(request);
    const authorization = request.headers.get("Authorization") || "";
    const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1] || "";
    const token = bearer || cookies[COOKIE_NAME];

    if (!token) return null;

    const tokenHash = await hashToken(token);

    const user = await env.DB.prepare(`
        SELECT
            users.*,
            sessions.expires_at
        FROM sessions
        JOIN users
            ON users.id = sessions.user_id
        WHERE sessions.token_hash = ?
        AND sessions.expires_at > ?
        LIMIT 1
    `).bind(
        tokenHash,
        now()
    ).first();

    if (!user) return null;

    user.role = await getRole(user, env);

    return user;
}

/*
 * Return the signed-in user's active sessions.
 * The session token itself is never exposed.
 * The SHA-256 token hash is used only as a revocation identifier.
 */

export async function listSessions(request, env, user) {
    const cookies = parseCookies(request);
    const authorization = request.headers.get("Authorization") || "";
    const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1] || "";
    const currentToken = bearer || cookies[COOKIE_NAME];

    const currentTokenHash = currentToken
        ? await hashToken(currentToken)
        : null;

    const result = await env.DB.prepare(`
        SELECT
            token_hash,
            created_at,
            expires_at
        FROM sessions
        WHERE user_id = ?
        AND expires_at > ?
        ORDER BY created_at DESC
        LIMIT 50
    `).bind(
        user.id,
        now()
    ).all();

    const sessions = (result.results || []).map(session => ({
        id: session.token_hash,
        current: session.token_hash === currentTokenHash,
        createdAt: session.created_at,
        expiresAt: session.expires_at
    }));

    return json({
        success: true,
        sessions,
        total: sessions.length
    }, 200, request, env);
}

/*
 * Revoke one of the signed-in user's sessions.
 * A user cannot revoke another user's session.
 */

export async function revokeSession(sessionId, request, env, user) {
    if (
        typeof sessionId !== "string" ||
        !/^[a-f0-9]{64}$/i.test(sessionId)
    ) {
        return json({
            error: "Invalid session ID."
        }, 400, request, env);
    }

    const session = await env.DB.prepare(`
        SELECT token_hash
        FROM sessions
        WHERE token_hash = ?
        AND user_id = ?
        LIMIT 1
    `).bind(
        sessionId,
        user.id
    ).first();

    if (!session) {
        return json({
            error: "Session not found."
        }, 404, request, env);
    }

    await env.DB.prepare(`
        DELETE FROM sessions
        WHERE token_hash = ?
        AND user_id = ?
    `).bind(
        sessionId,
        user.id
    ).run();

    const cookies = parseCookies(request);
    const authorization = request.headers.get("Authorization") || "";
    const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1] || "";
    const currentToken = bearer || cookies[COOKIE_NAME];

    const isCurrentSession = currentToken
        ? await hashToken(currentToken) === sessionId
        : false;

    const responseEnv = isCurrentSession
        ? envWithCookie(env, expiredSessionCookie())
        : env;

    return json({
        success: true,
        revoked: true,
        currentSession: isCurrentSession,
        message: isCurrentSession
            ? "This session has been revoked. You have been signed out."
            : "Session revoked successfully."
    }, 200, request, responseEnv);
}

export async function logout(request, env) {
    const cookies = parseCookies(request);
    const authorization = request.headers.get("Authorization") || "";
    const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1] || "";
    const token = bearer || cookies[COOKIE_NAME];

    if (token) {
        const tokenHash = await hashToken(token);

        await env.DB.prepare(`
            DELETE FROM sessions
            WHERE token_hash = ?
        `).bind(tokenHash).run();
    }

    return json({
        success: true,
        message: "You have been signed out."
    }, 200, request, envWithCookie(env, expiredSessionCookie()));
}

/*
 * Helper for responses that need to set a cookie.
 */

export function envWithCookie(env, cookie) {
    return {
        ...env,
        __cookie: cookie
    };
}

/* ============================================================
   PERMISSIONS
============================================================ */

export async function getRole(user, env) {
    if (!user) return null;

    if (
        env.OWNER_ID &&
        user.discord_id === String(env.OWNER_ID)
    ) {
        return "OWNER";
    }

    const record = await env.DB.prepare(`
        SELECT role FROM roles WHERE user_id = ? LIMIT 1
    `).bind(user.id).first();
    if (record?.role) return record.role;

    try {
        const developer = await env.DB.prepare(`
            SELECT user_id FROM developer_roles WHERE user_id = ? LIMIT 1
        `).bind(user.id).first();
        return developer ? "DEVELOPER" : "USER";
    } catch (error) {
        console.warn("Developer role table is not available yet:", error);
        return "USER";
    }
}

export function roleLevel(role) {
    const levels = {
        USER: 0,
        DEVELOPER: 1,
        MOD: 2,
        ADMIN: 3,
        OWNER: 4
    };

    return levels[role] ?? 0;
}

export function canReview(role) {
    return ["OWNER", "MOD", "ADMIN"].includes(role);
}

export function canManageStaff(role, targetRole) {
    if (role === "OWNER") {
        return ["ADMIN", "MOD"].includes(targetRole);
    }

    if (role === "MOD") {
        return targetRole === "ADMIN";
    }

    return false;
}

export async function requireRole(user, env, allowedRoles) {
    const role = await getRole(user, env);

    return allowedRoles.includes(role);
}
