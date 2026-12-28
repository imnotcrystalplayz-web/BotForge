/* Extracted from worker.js; original declaration bodies preserved. */
const __bf = (() => {
async function createNotification(
    env,
    userId,
    title,
    message
) {
    await env.DB.prepare(`
        INSERT INTO notifications (
            id,
            user_id,
            title,
            message,
            is_read,
            created_at
        )
        VALUES (?, ?, ?, ?, 0, ?)
    `).bind(
        randomCompactId(),
        userId,
        cleanText(title, 100),
        cleanText(message, 1000),
        now()
    ).run();
}

async function createStaffNotifications(env, title, message) {
    const staff = await env.DB.prepare(`
        SELECT users.id
        FROM users
        JOIN roles
            ON roles.user_id = users.id
        WHERE roles.role IN ('ADMIN', 'MOD')
    `).all();

    const tasks = (staff.results || []).map(member =>
        createNotification(
            env,
            member.id,
            title,
            message
        )
    );

    await Promise.all(tasks);
}

async function getNotifications(request, env, user) {
    const result = await env.DB.prepare(`
        SELECT *
        FROM notifications
        WHERE user_id = ?
        ORDER BY created_at DESC
        LIMIT 100
    `).bind(user.id).all();

    const notifications = (result.results || []).map(item => ({
        id: item.id,
        title: item.title,
        message: item.message,
        isRead: Boolean(item.is_read),
        createdAt: item.created_at
    }));

    return json({
        notifications,
        items: notifications
    }, 200, request, env);
}

async function markNotificationRead(id, request, env, user) {
    const result = await env.DB.prepare(`
        UPDATE notifications
        SET is_read = 1
        WHERE id = ?
        AND user_id = ?
    `).bind(
        id,
        user.id
    ).run();

    return json({
        success: true,
        changed: result.meta?.changes || 0
    }, 200, request, env);
}

async function markAllNotificationsRead(request, env, user) {
    await env.DB.prepare(`
        UPDATE notifications
        SET is_read = 1
        WHERE user_id = ?
    `).bind(user.id).run();

    return json({
        success: true
    }, 200, request, env);
}
return { createNotification, createStaffNotifications, getNotifications, markNotificationRead, markAllNotificationsRead };
})();
Object.assign(globalThis, __bf);
