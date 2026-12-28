const API_BASE = "https://botforge-api.imnotcrystalplayz.workers.dev";

/*
 * Proxy the API through the BotForge Pages origin.
 *
 * This makes the browser receive Set-Cookie from botforgesite.pages.dev
 * instead of the separate workers.dev domain, so the session cookie is
 * first-party when the frontend makes authenticated requests.
 */
export async function onRequest({ request }) {
    const incoming = new URL(request.url);
    const target = new URL(
        incoming.pathname + incoming.search,
        API_BASE
    );

    const upstreamRequest = new Request(target.toString(), request);
    const upstream = await fetch(upstreamRequest, {
        redirect: "manual"
    });

    const headers = new Headers(upstream.headers);
    headers.set("Cache-Control", "no-store");

    return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers
    });
}
