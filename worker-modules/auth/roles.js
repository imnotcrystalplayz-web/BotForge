/* Extracted from worker.js; original declaration bodies preserved. */
const __bf = (() => {
async function getRole(user, env) {
    if (!user) return null;
    await ensureDeveloperSchema(env);

    if (
        env.OWNER_ID &&
        user.discord_id === String(env.OWNER_ID)
    ) {
        return "OWNER";
    }

    const record = await env.DB.prepare(`
        SELECT role
        FROM roles
        WHERE user_id = ?
        LIMIT 1
    `).bind(user.id).first();

    if (record?.role) return record.role;
    const developer = await env.DB.prepare("SELECT status FROM developer_requests WHERE user_id = ? AND status = 'accepted' LIMIT 1").bind(user.id).first();
    return developer ? "DEVELOPER" : "USER";
}

function roleLevel(role) {
    const levels = {
        USER: 0,
        DEVELOPER: 1,
        MOD: 2,
        ADMIN: 3,
        OWNER: 4
    };

    return levels[role] ?? 0;
}

function canReview(role) {
    return ["OWNER", "MOD", "ADMIN"].includes(role);
}

function canManageStaff(role, targetRole) {
    if (role === "OWNER") {
        return ["ADMIN", "MOD"].includes(targetRole);
    }

    if (role === "MOD") {
        return targetRole === "ADMIN";
    }

    return false;
}

async function requireRole(user, env, allowedRoles) {
    const role = await getRole(user, env);

    return allowedRoles.includes(role);
}
return { getRole, roleLevel, canReview, canManageStaff, requireRole };
})();
Object.assign(globalThis, __bf);
