/* Submission validation, BPS image handling, and publishing. */
import { ALLOWED_CATEGORIES } from "../core/config.js";
import { json, cleanText, now } from "../core/http.js";
import { createStaffNotifications } from "./notifications.service.js";
import { audit } from "./audit.service.js";
import { getRole, roleLevel } from "../auth/authentication.js";

/* ============================================================
   APP SUBMISSIONS
============================================================ */

export function validDiscordInvite(value) {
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


export function validateBpsImagePayload(
    payload,
    imageType,
    user
) {
    if (imageType === "showcase" && payload == null) {
        return null;
    }

    if (!payload || typeof payload !== "object") {
        throw new Error(`${imageType} image payload is missing.`);
    }

    const resolution = Number(payload.resolution);

    if (![64, 128, 256, 512].includes(resolution)) {
        throw new Error(`${imageType} image has an unsupported resolution.`);
    }

    if (
        Number(payload.width) !== resolution ||
        Number(payload.height) !== resolution
    ) {
        throw new Error(`${imageType} image dimensions do not match its resolution.`);
    }

    const sourceType = payload.sourceType;

    if (
        imageType === "botcon" &&
        !["upload", "pfpic"].includes(sourceType)
    ) {
        throw new Error("Invalid BotCon image source.");
    }

    if (
        imageType === "showcase" &&
        sourceType !== "upload"
    ) {
        throw new Error("Invalid Showcasing image source.");
    }

    let data = null;

    if (sourceType === "upload") {
        if (
            payload.encoding !== "png-data-url" ||
            payload.mimeType !== "image/png" ||
            typeof payload.dataUrl !== "string"
        ) {
            throw new Error(`${imageType} image must be a prepared PNG image.`);
        }

        const match = payload.dataUrl.match(
            /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/
        );

        if (!match) {
            throw new Error(`${imageType} image data is invalid.`);
        }

        const base64 = match[1];

        if (
            base64.length > 4 * 1024 * 1024 ||
            base64.length % 4 !== 0
        ) {
            throw new Error(`${imageType} image is too large.`);
        }

        data = base64;
    }

    let avatarUrl = "";

    if (imageType === "botcon" && sourceType === "pfpic") {
        if (user.discord_id && user.avatar) {
            avatarUrl =
                `https://cdn.discordapp.com/avatars/` +
                `${encodeURIComponent(user.discord_id)}/` +
                `${encodeURIComponent(user.avatar)}.png?size=512`;
        }
    }

    return {
        sourceType,
        mimeType: sourceType === "upload" ? "image/png" : null,
        resolution,
        width: resolution,
        height: resolution,
        originalName: sourceType === "upload"
            ? cleanText(payload.originalName || "uploaded-image.png", 255)
            : null,
        data,
        byteLength: data
            ? Math.floor(data.length * 3 / 4)
            : 0,
        avatarUrl
    };
}

export async function storeBpsImage(
    env,
    submissionId,
    userId,
    imageType,
    image
) {
    if (!image) return;

    const imageId = crypto.randomUUID();
    const timestamp = now();

    const metadataTable = imageType === "botcon"
        ? "botcon_images"
        : "showcase_images";

    const chunksTable = imageType === "botcon"
        ? "botcon_image_chunks"
        : "showcase_image_chunks";

    await env.DB.prepare(`
        INSERT INTO ${metadataTable} (
            id,
            submission_id,
            user_id,
            source_type,
            mime_type,
            resolution,
            width,
            height,
            original_name,
            byte_length,
            avatar_url,
            created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
        imageId,
        submissionId,
        userId,
        image.sourceType,
        image.mimeType,
        image.resolution,
        image.width,
        image.height,
        image.originalName,
        image.byteLength,
        image.avatarUrl || null,
        timestamp
    ).run();

    if (!image.data) return;

    const chunkSize = 48000;
    const statements = [];

    for (
        let offset = 0, chunkIndex = 0;
        offset < image.data.length;
        offset += chunkSize, chunkIndex++
    ) {
        const chunk = image.data.slice(
            offset,
            offset + chunkSize
        );

        statements.push(
            env.DB.prepare(`
                INSERT INTO ${chunksTable} (
                    image_id,
                    chunk_index,
                    data
                )
                VALUES (?, ?, ?)
            `).bind(
                imageId,
                chunkIndex,
                chunk
            )
        );
    }

    try {
        const batchSize = 50;

        for (
            let index = 0;
            index < statements.length;
            index += batchSize
        ) {
            await env.DB.batch(
                statements.slice(index, index + batchSize)
            );
        }
    } catch (error) {
        await env.DB.prepare(`
            DELETE FROM ${metadataTable}
            WHERE id = ?
        `).bind(imageId).run();

        throw error;
    }
}

export async function createSubmission(request, env, user) {
    const role = await getRole(user, env);
    if (roleLevel(role) < roleLevel("DEVELOPER")) {
        return json({ error: "You must be a Developer to publish apps. Submit a Development Request first." }, 403, request, env);
    }
    if (role === "DEVELOPER") {
        const authorization = await env.DB.prepare("SELECT user_id FROM developer_role_authorizations WHERE user_id = ? LIMIT 1").bind(user.id).first();
        if (!authorization) {
            return json({ error: "Authorize the BotForge Developer Role app before publishing." }, 403, request, env);
        }
    }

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

    let botconImage;
    let showcaseImage;

    try {
        botconImage = validateBpsImagePayload(
            body.botconImage,
            "botcon",
            user
        );

        showcaseImage = validateBpsImagePayload(
            body.showcaseImage,
            "showcase",
            user
        );
    } catch (error) {
        return json({
            error: error.message || "Invalid BPS image payload."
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

    const id = crypto.randomUUID();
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

    try {
        await storeBpsImage(
            env,
            id,
            user.id,
            "botcon",
            botconImage
        );

        await storeBpsImage(
            env,
            id,
            user.id,
            "showcase",
            showcaseImage
        );
    } catch (error) {
        await env.DB.prepare(`
            DELETE FROM submissions
            WHERE id = ?
        `).bind(id).run();

        return json({
            error: "Your APP was not submitted because its images could not be stored. Please try again."
        }, 500, request, env);
    }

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
            optionalCategory,
            botconImage: botconImage.sourceType,
            showcaseImage: showcaseImage
                ? showcaseImage.sourceType
                : "default"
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
