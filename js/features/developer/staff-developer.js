document.addEventListener("DOMContentLoaded", async () => {
  "use strict";
  const apiBase = window.BotForgeCore?.CONFIG?.apiBase || "";
  const $ = window.BotForgeCore.$;
  const make = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = String(text);
    return node;
  };
  async function api(path, options = {}) {
    const response = await fetch(apiBase + path, {
      ...options, credentials: "include",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Request failed.");
    return data;
  }
  const requestsNode = $("#developerRequests");
  const blocksNode = $("#developerBlocks");
  if (!requestsNode || !blocksNode) return;

  async function loadRequests() {
    requestsNode.replaceChildren(make("p", "Loading Developer Requests..."));
    try {
      const data = await api("/api/admin/developer-requests?status=pending");
      const requests = data.requests || [];
      requestsNode.replaceChildren();
      if (!requests.length) {
        requestsNode.append(make("p", "No Developer Requests waiting for review.", "empty-state"));
        return;
      }
      requests.forEach(item => {
        const card = make("article", ""); card.className = "staff-submission-card";
        card.append(
          make("h3", item.fullName || "Unnamed applicant"),
          make("p", "Discord: " + (item.displayName || item.username) + " (" + item.discordId + ")"),
          make("p", "Why Developer: " + item.reason),
          make("p", "What they can do: " + item.capabilities),
          make("small", "Submitted: " + new Date(item.createdAt * 1000).toLocaleString())
        );
        const message = make("textarea"); message.placeholder = "Optional review message...";
        const actions = make("div"); actions.className = "staff-review-actions";
        async function decide(action) {
          const buttons = Array.from(actions.querySelectorAll("button"));
          buttons.forEach(button => button.disabled = true);
          try {
            await api("/api/admin/developer-requests/" + encodeURIComponent(item.id), {
              method: "POST", body: JSON.stringify({ action, message: message.value.trim() })
            });
            await loadRequests(); await loadBlocks();
          } catch (error) {
            alert(error.message); buttons.forEach(button => button.disabled = false);
          }
        }
        const accept = make("button", "Accept", "button"); accept.type = "button"; accept.addEventListener("click", () => decide("accept"));
        const reject = make("button", "Reject", "button danger"); reject.type = "button"; reject.addEventListener("click", () => decide("reject"));
        const block = make("button", "Block Spam (7 days)", "button danger"); block.type = "button"; block.addEventListener("click", () => decide("block"));
        actions.append(accept, reject, block); card.append(message, actions); requestsNode.append(card);
      });
    } catch (error) { requestsNode.replaceChildren(make("p", error.message, "error-message")); }
  }

  async function loadBlocks() {
    blocksNode.replaceChildren(make("p", "Loading blocked users..."));
    try {
      const data = await api("/api/admin/developer-blocks");
      const blocks = data.blocks || [];
      blocksNode.replaceChildren();
      if (!blocks.length) { blocksNode.append(make("p", "No users are currently blocked.", "empty-state")); return; }
      blocks.forEach(item => {
        const card = make("article"); card.className = "staff-member-card";
        const expires = new Date(Number(item.blocked_until) * 1000).toLocaleString();
        card.append(make("strong", item.display_name || item.username || item.discord_id), make("p", "Blocked until: " + expires));
        const unblock = make("button", "Unblock", "button secondary"); unblock.type = "button";
        unblock.addEventListener("click", async () => {
          unblock.disabled = true;
          try { await api("/api/admin/developer-blocks/" + encodeURIComponent(item.user_id), { method: "DELETE" }); await loadBlocks(); }
          catch (error) { alert(error.message); unblock.disabled = false; }
        });
        card.append(unblock); blocksNode.append(card);
      });
    } catch (error) { blocksNode.replaceChildren(make("p", error.message, "error-message")); }
  }

  $("#refreshDeveloperRequests")?.addEventListener("click", loadRequests);
  $("#refreshDeveloperBlocks")?.addEventListener("click", loadBlocks);
  await Promise.all([loadRequests(), loadBlocks()]);
});