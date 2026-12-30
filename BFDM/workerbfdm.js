const DISCORD_API = "https://discord.com/api/v10";
const GATEWAY_VERSION = 10;
const GATEWAY_INTENTS = 0; // No Gateway event subscriptions are needed; BFDM uses Discord REST for messaging.

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const id = env.BFDM_RUNNER.idFromName("primary");
    const runner = env.BFDM_RUNNER.get(id);

    if (url.pathname === "/health") {
      return runner.fetch("https://bfdm.internal/status");
    }

    if (url.pathname.startsWith("/bps/chunks/") && request.method === "GET") {
      return runner.fetch("https://bfdm.internal" + url.pathname);
    }

    if (url.pathname === "/start" && request.method === "POST") {
      const expected = String(env.BFDM_RUNNER_CONTROL_SECRET || "");
      const supplied = String(request.headers.get("authorization") || "");
      if (!expected || supplied !== "Bearer " + expected) return json({ error: "Unauthorized" }, 401);
      return runner.fetch("https://bfdm.internal/ensure", { method: "POST" });
    }

    return json({ error: "Not found" }, 404);
  },

  async scheduled(_event, env, ctx) {
    const id = env.BFDM_RUNNER.idFromName("primary");
    const runner = env.BFDM_RUNNER.get(id);
    ctx.waitUntil(runner.fetch("https://bfdm.internal/ensure", { method: "POST" }));
  }
};

export class BfdmRunner {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.socket = null;
    this.heartbeatTimer = null;
    this.heartbeatTimeout = null;
    this.syncTimer = null;
    this.sequence = null;
    this.sessionId = null;
    this.resumeUrl = null;
    this.lastHeartbeatAck = true;
    this.lastGatewayEventAt = null;
    this.lastReadyAt = null;
    this.lastError = "";
    this.reconnectAttempts = 0;
    this.syncRunning = false;
  }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === "/ensure") {
      await this.ensureConnected();
      // Cron requests also perform a sync. Durable Object interval timers are
      // not a reliable sole scheduler across idle periods or runtime restarts.
      if (this.socket?.readyState === WebSocket.OPEN) {
        await this.sync();
      }
      return json({ success: true, status: this.status() });
    }
    if (path === "/status") return json(this.status());
    if (path.startsWith("/bps/chunks/")) return this.getBpsChunks(path.split("/")[3] || "");
    return json({ error: "Not found" }, 404);
  }

  async alarm() {
    await this.ensureConnected();
  }

  status() {
    return {
      service: "BFDM Runner",
      worker: "bfdm-runner",
      gateway: this.socket?.readyState === WebSocket.OPEN ? "CONNECTED" : "DISCONNECTED",
      session: this.sessionId ? "RESUMABLE" : "NEW",
      lastReadyAt: this.lastReadyAt,
      lastGatewayEventAt: this.lastGatewayEventAt,
      reconnectAttempts: this.reconnectAttempts,
      lastError: this.lastError || null
    };
  }

  async ensureConnected() {
    if (!this.env.DISCORD_BOT_TOKEN) throw new Error("Missing secret: DISCORD_BOT_TOKEN");
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) return;
    await this.connectGateway();
  }

  async connectGateway() {
    try {
      const token = this.env.DISCORD_BOT_TOKEN;
      const response = await fetch(DISCORD_API + "/gateway/bot", {
        headers: { Authorization: "Bot " + token }
      });
      if (!response.ok) throw new Error("Discord gateway discovery failed: HTTP " + response.status);
      const gateway = await response.json();
      const base = this.sessionId && this.resumeUrl ? this.resumeUrl : gateway.url;
      if (!base) throw new Error("Discord did not return a Gateway URL.");
      const separator = base.includes("?") ? "&" : "?";
      const socket = new WebSocket(base + separator + "v=" + GATEWAY_VERSION + "&encoding=json");
      this.socket = socket;
      socket.addEventListener("message", event => {
        this.handleGatewayMessage(event.data).catch(error => this.fail(error));
      });
      socket.addEventListener("close", event => {
        if (this.socket === socket) this.socket = null;
        this.clearGatewayTimers();
        this.scheduleReconnect("Gateway closed (" + event.code + ")");
      });
      socket.addEventListener("error", () => {
        this.lastError = "Gateway WebSocket error";
      });
    } catch (error) {
      this.fail(error);
    }
  }

  async handleGatewayMessage(raw) {
    const packet = JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw));
    if (Number.isInteger(packet.s)) {
      this.sequence = packet.s;
      await this.state.storage.put("sequence", this.sequence);
    }
    this.lastGatewayEventAt = new Date().toISOString();

    if (packet.op === 10) {
      const interval = Math.max(1000, Number(packet.d?.heartbeat_interval) || 45000);
      this.startHeartbeat(interval);
      await this.identifyOrResume();
      return;
    }
    if (packet.op === 11) {
      this.lastHeartbeatAck = true;
      if (this.heartbeatTimeout) clearTimeout(this.heartbeatTimeout);
      this.heartbeatTimeout = null;
      return;
    }
    if (packet.op === 7) {
      this.closeSocket(4000, "Discord requested reconnect");
      return;
    }
    if (packet.op === 9) {
      const resumable = Boolean(packet.d);
      if (!resumable) {
        this.sessionId = null;
        this.resumeUrl = null;
        this.sequence = null;
        await this.state.storage.delete(["sessionId", "resumeUrl", "sequence"]);
      }
      this.closeSocket(4001, "Invalid session");
      return;
    }
    if (packet.op !== 0) return;

    if (packet.t === "READY") {
      this.sessionId = packet.d.session_id;
      this.resumeUrl = packet.d.resume_gateway_url || null;
      await this.state.storage.put({ sessionId: this.sessionId, resumeUrl: this.resumeUrl });
      this.lastReadyAt = new Date().toISOString();
      this.reconnectAttempts = 0;
      this.lastError = "";
      this.setPresence();
      this.startSyncLoop();
    } else if (packet.t === "RESUMED") {
      this.reconnectAttempts = 0;
      this.lastError = "";
      this.startSyncLoop();
    }
  }

  async identifyOrResume() {
    const saved = await this.state.storage.get(["sessionId", "resumeUrl", "sequence"]);
    if (!this.sessionId && saved.sessionId) this.sessionId = saved.sessionId;
    if (!this.resumeUrl && saved.resumeUrl) this.resumeUrl = saved.resumeUrl;
    if (!Number.isInteger(this.sequence) && Number.isInteger(saved.sequence)) this.sequence = saved.sequence;

    if (this.sessionId && Number.isInteger(this.sequence) && this.resumeUrl) {
      this.sendGateway({ op: 6, d: { token: this.env.DISCORD_BOT_TOKEN, session_id: this.sessionId, seq: this.sequence } });
      return;
    }
    this.sendGateway({
      op: 2,
      d: {
        token: this.env.DISCORD_BOT_TOKEN,
        intents: GATEWAY_INTENTS,
        properties: { os: "cloudflare-workers", browser: "bfdm-runner", device: "bfdm-runner" }
      }
    });
  }

  startHeartbeat(interval) {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.lastHeartbeatAck = true;
    this.heartbeatTimer = setInterval(() => {
      if (!this.lastHeartbeatAck) {
        this.closeSocket(4002, "Heartbeat acknowledgement timed out");
        return;
      }
      this.lastHeartbeatAck = false;
      this.sendGateway({ op: 1, d: this.sequence });
      this.heartbeatTimeout = setTimeout(() => {
        if (!this.lastHeartbeatAck) this.closeSocket(4002, "Heartbeat acknowledgement timed out");
      }, Math.max(1000, interval - 1000));
    }, interval);
    this.sendGateway({ op: 1, d: this.sequence });
  }

  setPresence() {
    this.sendGateway({
      op: 3,
      d: {
        since: null,
        activities: [{ name: "BotForge data", type: 3 }],
        status: "online",
        afk: false
      }
    });
  }

  sendGateway(packet) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(packet));
  }

  closeSocket(code, reason) {
    const socket = this.socket;
    this.socket = null;
    this.clearGatewayTimers();
    try { socket?.close(code, reason); } catch {}
    this.scheduleReconnect(reason);
  }

  clearGatewayTimers() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.heartbeatTimeout) clearTimeout(this.heartbeatTimeout);
    this.heartbeatTimer = null;
    this.heartbeatTimeout = null;
  }

  scheduleReconnect(reason) {
    this.lastError = reason || this.lastError;
    this.reconnectAttempts++;
    const delay = Math.min(60000, 2000 * Math.pow(2, Math.min(this.reconnectAttempts - 1, 5)));
    this.state.storage.setAlarm(Date.now() + delay).catch(error => {
      this.lastError = "Unable to schedule reconnect: " + (error?.message || String(error));
    });
  }

  fail(error) {
    this.lastError = error?.message || String(error);
    console.error("[BFDM Runner]", this.lastError);
    this.closeSocket(4003, "Runner error");
  }

  startSyncLoop() {
    if (this.syncTimer) return;
    this.sync().catch(error => console.error("[BFDM sync]", error));
    this.syncTimer = setInterval(() => {
      this.sync().catch(error => console.error("[BFDM sync]", error));
    }, Math.max(15000, Number(this.env.BOTFORGE_SYNC_INTERVAL_MS) || 15000));
  }

  async discord(path, options = {}) {
    const response = await fetch(DISCORD_API + path, {
      ...options,
      headers: {
        Authorization: "Bot " + this.env.DISCORD_BOT_TOKEN,
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 429) {
      const wait = Math.min(10000, Math.max(250, Number(data.retry_after || 1) * 1000));
      await new Promise(resolve => setTimeout(resolve, wait));
      return this.discord(path, options);
    }
    if (!response.ok) throw new Error("Discord API " + response.status + ": " + (data.message || response.statusText));
    return data;
  }

  async api(path, options = {}) {
    const base = String(this.env.BOTFORGE_API_URL || "https://botforge-api.imnotcrystalplayz.workers.dev").replace(/\/+$/, "");
    const response = await fetch(base + path, {
      ...options,
      headers: { Authorization: "Bearer " + this.env.BOTFORGE_API_SECRET, ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error("BotForge API " + response.status + ": " + (data.error || response.statusText));
    return data;
  }

  clean(value) {
    return String(value ?? "").replace(/[\r\n]/g, " ").replace(/@everyone|@here/g, "").slice(0, 180);
  }

  async recentMessages(channelId) {
    return this.discord("/channels/" + channelId + "/messages?limit=100");
  }

  async getBpsChunks(seed) {
    if (!/^[0-9A-Za-z]{5}$/.test(seed)) return json({ error: "Invalid BPS seed." }, 400);
    try {
      const stored = await this.api("/api/bfdm/chunks/" + encodeURIComponent(seed));
      const channelId = String(this.env.CHANNEL_APP_ACCEPTED_ID || "");
      if (!channelId) return json({ error: "BPS storage channel is not configured." }, 503);

      const chunks = [];
      for (const messageId of stored.messageIds || []) {
        const message = await this.discord("/channels/" + channelId + "/messages/" + encodeURIComponent(messageId));
        for (const attachment of message.attachments || []) {
          const match = String(attachment.filename || "").match(new RegExp("^" + seed + "-([0-9]{2})\\.png$", "i"));
          if (!match) continue;
          const index = Number(match[1]);
          if (index >= 1 && index <= 16) {
            chunks.push({ index, url: attachment.url });
          }
        }
      }

      chunks.sort((a, b) => a.index - b.index);
      if (chunks.length !== 16 || new Set(chunks.map(chunk => chunk.index)).size !== 16) {
        return json({ error: "BPS image is incomplete. Expected 16 unique PNG chunks.", found: chunks.length }, 404);
      }
      return json({ seed, width: 256, height: 256, chunkSize: 64, chunks });
    } catch (error) {
      console.error("[BPS delivery]", error);
      return json({ error: "Unable to retrieve BPS image." }, 502);
    }
  }

  findMarker(messages, marker) {
    return messages.find(message => JSON.stringify(message.components || []).includes(marker)) || null;
  }

  componentMessage(content, extra = {}) {
    return {
      flags: 32768,
      components: [{ type: 17, accent_color: 0x009dff, components: [{ type: 10, content }] }],
      allowed_mentions: { parse: [] },
      ...extra
    };
  }

  async sendOrFind(channelId, marker, content, messages) {
    const found = this.findMarker(messages, marker);
    if (found) return found.id;
    const sent = await this.discord("/channels/" + channelId + "/messages", {
      method: "POST",
      body: JSON.stringify(this.componentMessage(content))
    });
    messages.unshift(sent);
    return sent.id;
  }

  async upsertMarkedMessage(channelId, marker, content, knownId) {
    let message = null;
    if (knownId) {
      try { message = await this.discord("/channels/" + channelId + "/messages/" + knownId); } catch {}
    }
    if (!message) {
      const recent = await this.recentMessages(channelId);
      message = this.findMarker(recent, marker);
    }
    if (message) {
      await this.discord("/channels/" + channelId + "/messages/" + message.id, {
        method: "PATCH",
        body: JSON.stringify({
          components: this.componentMessage(content).components,
          allowed_mentions: { parse: [] }
        })
      });
      return message.id;
    }
    const sent = await this.discord("/channels/" + channelId + "/messages", {
      method: "POST",
      body: JSON.stringify(this.componentMessage(content))
    });
    return sent.id;
  }

  formatStaff(staff) {
    const owner = staff.find(person => person.role === "OWNER");
    const mods = staff.filter(person => person.role === "MOD");
    const admins = staff.filter(person => person.role === "ADMIN");
    const devs = staff.filter(person => person.role === "DEVELOPER");
    const lines = ["# FORGERS AND DEVELOPERS", "", owner ? "**OWNER** · " + this.clean(owner.displayName) + " · <@" + owner.discordId + ">" : "**OWNER** · Not found", ""];
    for (const [name, people] of [["MODERATORS", mods], ["ADMINISTRATORS", admins], ["DEVELOPERS", devs.slice(0, 24)]]) {
      lines.push("**" + name + "**");
      for (const person of people) lines.push("• " + this.clean(person.displayName) + " · <@" + person.discordId + ">");
      if (!people.length) lines.push("• None");
      lines.push("");
    }
    if (devs.length > 24) lines.push("• +" + (devs.length - 24) + " more");
    lines.push("-# BFDM_STAFF_DIRECTORY");
    return lines.join("\n");
  }

  appTable(seed) {
    const rows = [];
    for (let row = 0; row < 4; row++) {
      const cells = Array.from({ length: 4 }, (_, col) => ("/" + seed + "/" + (row * 4 + col + 1)).padEnd(8, " "));
      rows.push("│ " + cells.join(" │ ") + " │");
    }
    return ["┌──────────┬──────────┬──────────┬──────────┐", ...rows, "└──────────┴──────────┴──────────┴──────────┘"].join("\n");
  }

  async verifyChannels() {
    if (await this.state.storage.get("channelsVerified")) return;
    const guildId = String(this.env.DISCORD_GUILD_ID || "");
    const channelIds = [
      this.env.CHANNEL_LOGIN_SIGNUP_ID,
      this.env.CHANNEL_APP_ACCEPTED_ID,
      this.env.CHANNEL_BOTFORGE_ROLE_ID
    ];
    if (!guildId || channelIds.some(id => !id)) throw new Error("Missing BFDM guild or channel ID configuration.");
    for (const channelId of channelIds) {
      const channel = await this.discord("/channels/" + channelId);
      if (String(channel.guild_id || "") !== guildId) {
        throw new Error("Configured BFDM channel is not in DISCORD_GUILD_ID: " + channelId);
      }
    }
    await this.state.storage.put("channelsVerified", true);
  }

  async sync() {
    if (this.syncRunning || this.socket?.readyState !== WebSocket.OPEN) return;
    this.syncRunning = true;
    try {
      const loginChannel = this.env.CHANNEL_LOGIN_SIGNUP_ID;
      const appChannel = this.env.CHANNEL_APP_ACCEPTED_ID;
      const staffChannel = this.env.CHANNEL_BOTFORGE_ROLE_ID;
      if (!loginChannel || !appChannel || !staffChannel) throw new Error("Missing BFDM channel ID configuration.");

      await this.verifyChannels();
      const data = await this.api("/api/bfdm/sync");
      const [recent, appRecent] = await Promise.all([
        this.recentMessages(loginChannel),
        this.recentMessages(appChannel)
      ]);
      const eventIds = [];
      const appMessages = [];

      for (const event of data.events || []) {
        const marker = "BFDM_EVENT_ID:" + event.id;
        if (!this.findMarker(recent, marker)) {
          const signup = event.event_type === "SIGNUP";
          const lines = [
            signup ? "# ACCOUNT SIGN UP" : "# ACCOUNT LOGIN",
            "",
            "**User:** " + this.clean(event.display_name),
            "**Ping Tag:** <@" + event.discord_id + ">",
            "**Account ID:** " + this.clean(event.account_id)
          ];
          if (!signup) lines.push("**Login Count:** " + Number(event.login_count || 0));
          lines.push("", "-# " + marker);
          const payload = this.componentMessage(lines.join("\n"), {
            allowed_mentions: { parse: [], users: [event.discord_id] }
          });
          const sent = await this.discord("/channels/" + loginChannel + "/messages", {
            method: "POST",
            body: JSON.stringify(payload)
          });
          recent.unshift(sent);
        }
        eventIds.push(event.id);
      }

      for (const app of data.apps || []) {
        const marker = "BFDM_APP_ID:" + app.appId;
        let message = this.findMarker(appRecent, marker);
        if (!message) {
          const content = [
            "# " + this.clean(app.name) + " · " + this.clean(app.seed),
            "",
            "**App ID**  " + this.clean(app.appId),
            "**Owner**  " + this.clean(app.ownerDisplayName) + " · @" + this.clean(app.ownerUsername),
            "",
            "## BPS IMAGE MAP",
            "",
            this.appTable(app.seed),
            "",
            "-# BPS PNG chunk storage is pending · " + marker
          ].join("\n");
          message = await this.discord("/channels/" + appChannel + "/messages", {
            method: "POST",
            body: JSON.stringify(this.componentMessage(content))
          });
          appRecent.unshift(message);
        }
        appMessages.push({ appId: app.appId, messageId: message.id });
      }

      const now = Date.now();
      let staffMessageId = null;
      const staffRefresh = Math.max(60000, Number(data.staffRefreshIntervalMs) || 300000);
      const lastStaff = Number(await this.state.storage.get("lastStaffRefresh") || 0);
      if (!lastStaff || now - lastStaff >= staffRefresh) {
        staffMessageId = await this.upsertMarkedMessage(
          staffChannel,
          "BFDM_STAFF_DIRECTORY",
          this.formatStaff(data.staff || []),
          data.staffMessageId
        );
        await this.state.storage.put("lastStaffRefresh", now);
      }

      const content = [
        "# BFDM · LIVE SYSTEM STATUS",
        "",
        "**BFDM Process** · ONLINE",
        "**Discord Gateway** · CONNECTED",
        "**BotForge API** · ONLINE",
        "**Last Successful Sync** · " + new Date().toISOString(),
        "**Pending Account Events** · " + (data.events || []).length,
        "**Apps Awaiting BPS PNG Storage** · " + (data.apps || []).filter(app => !app.chunksStored).length,
        "-# BFDM_LIVE_STATUS"
      ].join("\n");
      const statusMessageId = await this.upsertMarkedMessage(
        staffChannel,
        "BFDM_LIVE_STATUS",
        content,
        await this.state.storage.get("statusMessageId")
      );
      await this.state.storage.put("statusMessageId", statusMessageId);

      if (eventIds.length || appMessages.length || staffMessageId) {
        await this.api("/api/bfdm/ack", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eventIds, appMessages, staffMessageId })
        });
      }
      this.lastError = "";
    } catch (error) {
      this.lastError = error?.message || String(error);
      console.error("[BFDM sync]", this.lastError);
    } finally {
      this.syncRunning = false;
    }
  }
}
