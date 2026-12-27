/* Owner-controlled website settings. */
import { DEFAULT_SETTINGS } from "../core/config.js";
import { json, readJSON, cleanText, now } from "../core/http.js";
import { audit, parseJSON } from "./audit.service.js";

/* ============================================================
   OWNER SETTINGS
============================================================ */

export async function readSettings(env) {
    const result = await env.DB.prepare(`
        SELECT setting_key, setting_value
        FROM site_settings
    `).all();

    const settings = { ...DEFAULT_SETTINGS };

    for (const item of result.results || []) {
        try {
            settings[item.setting_key] = JSON.parse(
                item.setting_value
            );
        } catch {
            settings[item.setting_key] = item.setting_value;
        }
    }

    if (env.COMMUNITY_INVITE && !settings.communityInvite) {
        settings.communityInvite = env.COMMUNITY_INVITE;
    }

    return settings;
}

export async function getOwnerSettings(request, env) {
    const settings = await readSettings(env);

    return json({
        settings
    }, 200, request, env);
}

export async function updateOwnerSettings(request, env, user) {
    const body = await readJSON(request);

    if (!body || typeof body !== "object") {
        return json({
            error: "Invalid request body."
        }, 400, request, env);
    }

    const allowed = [
        "maintenance",
        "submissionsEnabled",
        "directoryEnabled",
        "communityInvite",
        "announcement"
    ];

    const timestamp = now();

    for (const key of allowed) {
        if (!(key in body)) continue;

        let value = body[key];

        if (
            ["maintenance", "submissionsEnabled", "directoryEnabled"].includes(key)
        ) {
            if (typeof value !== "boolean") {
                return json({
                    error: `Invalid value for ${key}.`
                }, 400, request, env);
            }
        }

        if (key === "communityInvite") {
            value = cleanText(value, 300);

            if (value && !isDiscordInvite(value)) {
                return json({
                    error: "Invalid Discord community invite URL."
                }, 400, request, env);
            }
        }

        if (key === "announcement") {
            value = cleanText(value, 1000);
        }

        await env.DB.prepare(`
            INSERT INTO site_settings (
                setting_key,
                setting_value,
                updated_by,
                updated_at
            )
            VALUES (?, ?, ?, ?)
            ON CONFLICT(setting_key) DO UPDATE SET
                setting_value = excluded.setting_value,
                updated_by = excluded.updated_by,
                updated_at = excluded.updated_at
        `).bind(
            key,
            JSON.stringify(value),
            user.id,
            timestamp
        ).run();
    }

    await audit(
        env,
        user.id,
        "OWNER_SETTINGS_UPDATED",
        null,
        { changed: Object.keys(body).filter(key => allowed.includes(key)) }
    );

    return json({
        success: true,
        settings: await readSettings(env)
    }, 200, request, env);
}

export function isDiscordInvite(value) {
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
