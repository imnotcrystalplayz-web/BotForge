/* Audit trail persistence and JSON parsing helpers. */
import { now } from "../core/http.js";

/* ============================================================
   AUDIT LOGGING
============================================================ */

export async function audit(
    env,
    actorId,
    action,
    targetId = null,
    details = {}
) {
    await env.DB.prepare(`
        INSERT INTO audit_logs (
            id,
            actor_id,
            action,
            target_id,
            details,
            created_at
        )
        VALUES (?, ?, ?, ?, ?, ?)
    `).bind(
        crypto.randomUUID(),
        actorId,
        action,
        targetId,
        JSON.stringify(details),
        now()
    ).run();
}

export function parseJSON(value) {
    if (!value) return {};

    try {
        return JSON.parse(value);
    } catch {
        return {};
    }
}
