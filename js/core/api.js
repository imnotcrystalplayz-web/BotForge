/* BotForge API client module. Loaded before script.js. */
(function (global) {
  "use strict";
  async function api(path, options = {}) {
    const config = global.BotForgeCore.CONFIG;
    const controller = new AbortController();
    const timeout = global.setTimeout(() => controller.abort(), config.requestTimeout);
    const headers = new Headers(options.headers || {});
    if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    headers.set("Accept", "application/json");
    const sessionToken = global.localStorage?.getItem("botforge_session_token");
    if (sessionToken && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${sessionToken}`);
    }
    try {
      const response = await fetch(`${config.apiBase}${path}`, {
        ...options, headers, credentials: "include", signal: controller.signal
      });
      const contentType = response.headers.get("content-type") || "";
      let result = {};
      if (contentType.includes("application/json")) result = await response.json();
      else result = { message: await response.text() };
      if (!response.ok) throw new Error(result.message || result.error || `Request failed (${response.status})`);
      return result;
    } catch (error) {
      if (error.name === "AbortError") throw new Error("The request timed out. Please try again.");
      throw error;
    } finally { global.clearTimeout(timeout); }
  }
  global.BotForgeModules = global.BotForgeModules || {};
  global.BotForgeModules.api = api;
})(window);
