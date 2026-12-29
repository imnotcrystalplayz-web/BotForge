import { ActivityType, Client, Events, GatewayIntentBits, MessageFlags } from "discord.js";

const required = ["DISCORD_BOT_TOKEN", "BOTFORGE_API_SECRET", "DISCORD_GUILD_ID", "CHANNEL_LOGIN_SIGNUP_ID", "CHANNEL_APP_ACCEPTED_ID", "CHANNEL_BOTFORGE_ROLE_ID"];
for (const key of required) if (!process.env[key]) throw new Error("Missing required environment variable: " + key);

const API_URL = (process.env.BOTFORGE_API_URL || "https://botforge-api.imnotcrystalplayz.workers.dev").replace(/\/+$/, "");
const SYNC_INTERVAL = Math.max(5000, Number(process.env.BOTFORGE_SYNC_INTERVAL_MS) || 15000);
const STAFF_INTERVAL = Math.max(60000, Number(process.env.STAFF_REFRESH_INTERVAL_MS) || 300000);
const client = new Client({ intents: [GatewayIntentBits.Guilds] });
let syncing = false;
let lastStaffRefresh = 0;

function clean(value) {
    return String(value ?? "").replace(/[\r\n]/g, " ").replace(/@everyone|@here/g, "").slice(0, 180);
}
function v2(content) {
    return { flags: MessageFlags.IsComponentsV2, components: [{ type: 17, components: [{ type: 10, content }] }] };
}
function textFromComponents(components = []) {
    let output = "";
    for (const component of components) {
        if (typeof component.content === "string") output += component.content + "\n";
        if (Array.isArray(component.components)) output += textFromComponents(component.components);
        if (component.accessory) output += textFromComponents([component.accessory]);
    }
    return output;
}
async function findRecentMarker(channel, marker, recentMessages = null) {
    const messages = recentMessages || [...(await channel.messages.fetch({ limit: 100 })).values()];
    return messages.find(message => textFromComponents(message.components).includes(marker)) || null;
}
async function getChannel(id) {
    const channel = await client.channels.fetch(id);
    if (!channel || !channel.isTextBased() || !("send" in channel)) throw new Error("Configured channel is missing or is not a text channel: " + id);
    if (channel.guildId !== process.env.DISCORD_GUILD_ID) throw new Error("Configured channel does not belong to the configured Discord server: " + id);
    return channel;
}
async function api(path, options = {}) {
    const response = await fetch(API_URL + path, {
        ...options,
        headers: { Authorization: "Bearer " + process.env.BOTFORGE_API_SECRET, ...(options.headers || {}) }
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error("BotForge API " + response.status + ": " + (payload.error || response.statusText));
    return payload;
}
async function publishAccountEvent(event, channel, recentMessages) {
    const marker = "BFDM_EVENT_ID:" + event.id;
    const existing = await findRecentMarker(channel, marker, recentMessages);
    if (!existing) {
        const signup = event.event_type === "SIGNUP";
        const lines = [
            signup ? "[ACCOUNT SIGN UP]" : "[ACCOUNT LOGIN]",
            "User: " + clean(event.display_name),
            "Ping Tag: <@" + event.discord_id + ">",
            "ID: " + clean(event.account_id)
        ];
        if (!signup) lines.push("Login Count: " + Number(event.login_count || 0));
        lines.push("-# " + marker);
        const sent = await channel.send({ ...v2(lines.join("\n")), allowedMentions: { parse: [], users: [event.discord_id] } });
        recentMessages.unshift(sent);
    }
    return event.id;
}
function appTable(seed) {
    const tick = String.fromCharCode(96);
    const cells = Array.from({ length: 16 }, (_, index) => tick + "/" + seed + "/" + (index + 1) + tick);
    const rows = [];
    for (let row = 0; row < 4; row++) rows.push("| " + cells.slice(row * 4, row * 4 + 4).join(" | ") + " |");
    return ["| Chunk 1 | Chunk 2 | Chunk 3 | Chunk 4 |", "| --- | --- | --- | --- |", ...rows].join("\n");
}
async function publishApp(app, channel, recentMessages) {
    const marker = "BFDM_APP_ID:" + app.appId;
    const existing = await findRecentMarker(channel, marker, recentMessages);
    let message = existing;
    if (!message) {
        const content = [
            "# " + clean(app.name) + " - " + app.seed,
            "",
            "App ID: " + clean(app.appId),
            "Owner: " + clean(app.ownerDisplayName) + " (@" + clean(app.ownerUsername) + ")",
            "",
            appTable(app.seed),
            "",
            "-# " + marker
        ].join("\n");
        message = await channel.send({ ...v2(content), allowedMentions: { parse: [] } });
        recentMessages.unshift(message);
    }
    return { appId: app.appId, messageId: message.id };
}
function formatStaff(staff) {
    const owner = staff.find(person => person.role === "OWNER");
    const mods = staff.filter(person => person.role === "MOD");
    const admins = staff.filter(person => person.role === "ADMIN");
    const allDevelopers = staff.filter(person => person.role === "DEVELOPER");
    const lines = ["# FORGERS AND DEVELOPERS:"];
    lines.push(owner
        ? "## OWNER - " + clean(owner.displayName) + " [@" + clean(owner.username) + " / <@" + owner.discordId + ">]"
        : "## OWNER - Not found");
    lines.push("### MOD:");
    for (const person of mods) lines.push("- " + clean(person.username) + " [<@" + person.discordId + ">]");
    lines.push("### ADMIN:");
    for (const person of admins) lines.push("- " + clean(person.username) + " [<@" + person.discordId + ">]");
    lines.push("#### DEVELOPER:");
    for (const person of allDevelopers.slice(0, 24)) lines.push("- " + clean(person.username) + " [<@" + person.discordId + ">]");
    if (allDevelopers.length > 24) lines.push("- MORE");
    lines.push("", "-# BFDM_STAFF_DIRECTORY");
    return lines.join("\n");
}
async function updateStaffDirectory(staff, knownId) {
    const channel = await getChannel(process.env.CHANNEL_BOTFORGE_ROLE_ID);
    const content = formatStaff(staff);
    let message = null;
    if (knownId) {
        try { message = await channel.messages.fetch(knownId); } catch { message = null; }
    }
    if (!message) message = await findRecentMarker(channel, "BFDM_STAFF_DIRECTORY");
    if (message) await message.edit({ components: v2(content).components, allowedMentions: { parse: [] } });
    else message = await channel.send({ ...v2(content), allowedMentions: { parse: [] } });
    return message.id;
}
async function sync() {
    if (syncing || !client.isReady()) return;
    syncing = true;
    try {
        const [loginChannel, appChannel] = await Promise.all([
            getChannel(process.env.CHANNEL_LOGIN_SIGNUP_ID),
            getChannel(process.env.CHANNEL_APP_ACCEPTED_ID)
        ]);
        const data = await api("/api/bfdm/sync");
        const [loginRecent, appRecent] = await Promise.all([
            loginChannel.messages.fetch({ limit: 100 }),
            appChannel.messages.fetch({ limit: 100 })
        ]);
        const loginMessages = [...loginRecent.values()];
        const appMessagesRecent = [...appRecent.values()];
        const eventIds = [];
        const appMessages = [];
        for (const event of data.events || []) eventIds.push(await publishAccountEvent(event, loginChannel, loginMessages));
        for (const app of data.apps || []) appMessages.push(await publishApp(app, appChannel, appMessagesRecent));
        let staffMessageId;
        const now = Date.now();
        const staffInterval = Math.max(60000, Number(data.staffRefreshIntervalMs) || STAFF_INTERVAL);
        if (!lastStaffRefresh || now - lastStaffRefresh >= staffInterval) {
            staffMessageId = await updateStaffDirectory(data.staff || [], data.staffMessageId);
            lastStaffRefresh = now;
        }
        if (eventIds.length || appMessages.length || staffMessageId) {
            await api("/api/bfdm/ack", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ eventIds, appMessages, staffMessageId })
            });
        }
        client.user.setActivity("BotForge data", { type: ActivityType.Watching });
    } catch (error) {
        console.error("[BFDM sync]", error);
    } finally {
        syncing = false;
    }
}
client.once(Events.ClientReady, async ready => {
    console.log("[BFDM] Online as " + ready.user.tag);
    await sync();
    setInterval(sync, SYNC_INTERVAL);
});
client.login(process.env.DISCORD_BOT_TOKEN);
