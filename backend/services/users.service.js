/* User profile management and account lifecycle requests. */
import { json, readJSON, cleanText, now } from "../core/http.js";
import { audit } from "./audit.service.js";

/* ============================================================
   USER PROFILE
============================================================ */

export async function getProfile(request, env, user) {
    return json({
        profile: {
            displayName: user.display_name || "",
            profileVisibility: user.profile_visibility || "public",
            showOnline: Boolean(user.show_online)
        }
    }, 200, request, env);
}

export async function updateProfile(request, env, user) {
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

export async function requestAccountDeletion(request, env, user) {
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
