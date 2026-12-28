/* Extracted from worker.js; original declaration bodies preserved. */
const __bf = (() => {
const DEFAULT_SESSION_DAYS = 30;

const BASE62_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

const APP_ID_WIDTH = 5;

const APP_ID_MAX_VALUE = 916132831;

function encodeBase62(value, width = 0) {
    let number = BigInt(value);
    if (number < 0n) throw new Error("Base62 cannot encode negative values.");
    let encoded = "";
    do {
        encoded = BASE62_ALPHABET[Number(number % 62n)] + encoded;
        number /= 62n;
    } while (number > 0n);
    return encoded.padStart(width, "0");
}

function decodeBase62(value) {
    let number = 0n;
    for (const character of String(value)) {
        const digit = BASE62_ALPHABET.indexOf(character);
        if (digit < 0) throw new Error("Invalid Base62 value.");
        number = number * 62n + BigInt(digit);
    }
    return number;
}

function randomCompactId() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    let value = 0n;
    for (const byte of bytes) value = (value << 8n) | BigInt(byte);
    return encodeBase62(value, 22);
}

async function allocateAppId(env) {
    const row = await env.DB.prepare(`
        UPDATE app_id_sequence
        SET last_value = last_value + 1
        WHERE singleton = 1
        AND last_value < ?
        RETURNING last_value
    `).bind(APP_ID_MAX_VALUE).first();

    if (!row) throw new Error("BotForge has reached its 5-character APP ID capacity.");
    return encodeBase62(row.last_value, APP_ID_WIDTH);
}

function seededRandom(seed) {
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) {
        hash ^= seed.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    let state = hash >>> 0 || 1;
    return () => {
        state += 0x6D2B79F5;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function bpsColor(random) {
    const packed = Math.floor(random() * 0x1000000);
    const encoded = encodeBase62(packed, 5);
    const decoded = Number(decodeBase62(encoded));
    return "#" + decoded.toString(16).padStart(6, "0");
}

function generateBpsSvg(seed) {
    const random = seededRandom(seed);
    const colors = [bpsColor(random), bpsColor(random), bpsColor(random)];
    const shapes = [];

    for (let i = 0; i < 18; i++) {
        const x = Math.round(random() * 2048);
        const y = Math.round(random() * 2048);
        const radius = Math.round(70 + random() * 430);
        const color = colors[Math.floor(random() * colors.length)];
        const opacity = (0.08 + random() * 0.24).toFixed(2);
        shapes.push(`<circle cx="${x}" cy="${y}" r="${radius}" fill="${color}" opacity="${opacity}"/>`);
    }

    for (let i = 0; i < 7; i++) {
        const x1 = Math.round(random() * 2048);
        const y1 = Math.round(random() * 2048);
        const x2 = Math.round(random() * 2048);
        const y2 = Math.round(random() * 2048);
        const color = colors[Math.floor(random() * colors.length)];
        const opacity = (0.12 + random() * 0.28).toFixed(2);
        const width = Math.round(18 + random() * 42);
        shapes.push(`<path d="M ${x1} ${y1} L ${x2} ${y2}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" opacity="${opacity}"/>`);
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048" viewBox="0 0 2048 2048">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${colors[0]}"/>
    <stop offset="0.55" stop-color="${colors[1]}"/>
    <stop offset="1" stop-color="${colors[2]}"/>
  </linearGradient>
  <radialGradient id="glow">
    <stop offset="0" stop-color="#ffffff" stop-opacity=".28"/>
    <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
  </radialGradient>
</defs>
<rect width="2048" height="2048" rx="360" fill="url(#bg)"/>
<circle cx="1024" cy="1024" r="920" fill="url(#glow)"/>
<g>${shapes.join("")}</g>
<rect x="300" y="300" width="1448" height="1448" rx="360" fill="#ffffff" fill-opacity=".10" stroke="#ffffff" stroke-opacity=".24" stroke-width="24"/>
</svg>`;
}

function bpsImageResponse(seed, request, env) {
    const normalized = typeof seed === "string" ? seed.trim() : "";
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(normalized)) {
        return json({ error: "A valid image seed is required." }, 400, request, env);
    }

    return new Response(generateBpsSvg(normalized), {
        status: 200,
        headers: {
            "Content-Type": "image/svg+xml; charset=utf-8",
            "Cache-Control": "public, max-age=604800, stale-while-revalidate=86400",
            "X-Content-Type-Options": "nosniff",
            "Access-Control-Allow-Origin": "*"
        }
    });
}
return { DEFAULT_SESSION_DAYS, BASE62_ALPHABET, APP_ID_WIDTH, APP_ID_MAX_VALUE, encodeBase62, decodeBase62, randomCompactId, allocateAppId, seededRandom, bpsColor, generateBpsSvg, bpsImageResponse };
})();
Object.assign(globalThis, __bf);
