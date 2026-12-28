const API_BASE = "https://botforge-api.imnotcrystalplayz.workers.dev";

function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function restrictedPage(data) {
    const isTimeout = data.type === "TIMEOUT";
    const heading = isTimeout ? "BotForge access timed out" : "BotForge access banned";
    const description = isTimeout
        ? "Your access to BotForge is temporarily restricted."
        : "Your access to BotForge has been suspended.";
    const expiry = data.expiresAt
        ? `<p class="expiry">Access may return after: ${new Date(Number(data.expiresAt) * 1000).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC</p>`
        : "";
    const reason = data.reason
        ? `<p class="reason">Reason: ${escapeHtml(data.reason)}</p>`
        : "";

    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#080b16">
<title>Access Restricted | BotForge</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#080b16;color:#edf4ff;font:16px/1.6 Inter,system-ui,sans-serif}
main{width:min(100%,560px);padding:32px;border:1px solid #303b50;border-radius:20px;background:#111a2b;box-shadow:0 24px 80px #0006}
.mark{width:48px;height:48px;display:grid;place-items:center;border-radius:14px;background:#35202a;color:#ff9292;font-size:24px}
h1{margin:20px 0 8px;font-size:clamp(25px,5vw,34px)}p{color:#b8c5d8}.expiry{color:#79d8ff}.reason{padding:12px;border-radius:10px;background:#0b1220}
a{display:inline-block;margin-top:12px;color:#79d8ff}
</style>
</head>
<body><main><div class="mark" aria-hidden="true">!</div><h1>${heading}</h1><p>${description}</p>${expiry}${reason}<p>If you believe this is a mistake, contact BotForge community staff.</p><a href="https://discord.gg/zSEF7NmZw">BotForge Community</a></main></body>
</html>`;
}

export async function onRequest({ request, next }) {
    if (request.method !== "GET" || !(request.headers.get("Accept") || "").includes("text/html")) {
        return next();
    }

    const cookie = request.headers.get("Cookie");
    if (!cookie) return next();

    try {
        const response = await fetch(`${API_BASE}/api/auth/access-check`, {
            method: "GET",
            headers: { "Cookie": cookie, "Accept": "application/json" },
            cf: { cacheTtl: 0, cacheEverything: false }
        });
        if (!response.ok) return next();

        const data = await response.json();
        if (data?.restricted) {
            return new Response(restrictedPage(data), {
                status: 403,
                headers: {
                    "Content-Type": "text/html; charset=utf-8",
                    "Cache-Control": "no-store, private",
                    "X-Robots-Tag": "noindex, nofollow"
                }
            });
        }
    } catch {
        // Keep the site available if the moderation status service is temporarily unavailable.
    }

    return next();
}
