const API_BASE = "https://botforge-api.imnotcrystalplayz.workers.dev";

export async function onRequestGet({ request }) {
    const incoming = new URL(request.url);
    const seed = incoming.searchParams.get("seed") || "";

    if (!/^[A-Za-z0-9_-]{1,128}$/.test(seed)) {
        return new Response("A valid image seed is required.", {
            status: 400,
            headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
    }

    const target = new URL("/bps/generate", API_BASE);
    target.searchParams.set("seed", seed);

    const upstream = await fetch(target.toString(), {
        headers: { Accept: "image/svg+xml" }
    });

    const headers = new Headers(upstream.headers);
    headers.set("Cache-Control", "public, max-age=604800, stale-while-revalidate=86400");
    headers.set("X-Content-Type-Options", "nosniff");

    return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers
    });
}
