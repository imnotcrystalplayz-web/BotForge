/* Staff submission review, history, and role administration. */
import { ALLOWED_ROLES } from "../core/config.js";
import { json, forbidden, readJSON, cleanText, now } from "../core/http.js";
import { canReview, canManageStaff, getRole } from "../auth/authentication.js";
import { audit, parseJSON } from "./audit.service.js";
import { createNotification } from "./notifications.service.js";

/* ============================================================
   STAFF: SUBMISSION QUEUE
============================================================ */

export async function staffSubmissions(request, env, user, role) {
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

export async function reviewSubmission(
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

export async function staffHistory(request, env, user, role) {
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

export async function listStaff(request, env, user, role) {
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

export async function assignStaff(request, env, user, role) {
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

export async function removeStaff(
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
