/* App discussion threads, comments, and voting. */
import { json, cleanText, now } from "../core/http.js";
import { createNotification } from "./notifications.service.js";
import { audit, parseJSON } from "./audit.service.js";

/* ============================================================
   APP DISCUSSIONS
============================================================ */

export async function getAppComments(appId, request, env, user) {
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


export async function createAppComment(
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

    const id = crypto.randomUUID();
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


export async function editAppComment(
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


export async function deleteAppComment(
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


export async function voteAppComment(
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
            crypto.randomUUID(),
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
