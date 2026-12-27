document.addEventListener("DOMContentLoaded", async () => {
  "use strict";
  const core = window.BotForgeCore;
  const apiBase = core?.CONFIG?.apiBase || "";
  const $ = core.$;
  const requestForm = $("#developerRequestForm");
  const requestStatus = $("#developerRequestStatus");
  const menuStatus = $("#developerMenuStatus");
  const menuActions = $("#developerMenuActions");
  const authorization = $("#developerAuthorization");
  const showMessage = (node, message) => { if (node) node.textContent = message; };

  async function api(path, options = {}) {
    const response = await fetch(apiBase + path, {
      ...options, credentials: "include",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Request failed.");
    return data;
  }

  try {
    const me = await api("/api/auth/me");
    if (!me.authenticated) {
      showMessage(requestStatus || menuStatus, "Please sign in with Discord to continue.");
      return;
    }
    if ($("#loginButton")) $("#loginButton").hidden = true;
    if ($("#accountMenu")) $("#accountMenu").hidden = false;
    if ($("#accountDisplayName")) $("#accountDisplayName").textContent = me.user?.displayName || me.user?.username || "Account";
    if ($("#accountAvatar") && me.user?.avatar) $("#accountAvatar").src = me.user.avatar;
    const path = location.pathname.replace(/\/$/, "");
    if (path === "/devreq" || path === "/request.html") {
      const result = await api("/api/developer/request");
      if (result.blocked) {
        showMessage(requestStatus, result.blockMessage);
      } else if (result.application?.status === "pending") {
        showMessage(requestStatus, "Your Development Request is pending review. You cannot submit another while it is pending.");
      } else if (result.application?.status === "accepted") {
        showMessage(requestStatus, "Your request was accepted. Open your Developer Menu.");
        location.replace("/devmenu");
      } else {
        showMessage(requestStatus, result.application?.status === "rejected"
          ? "Your previous request was rejected. You may submit a new request."
          : "Complete the form below to request Developer access.");
        requestForm.hidden = false;
      }
    } else {
      const result = await api("/api/developer/menu");
      if (!result.authorized) {
        showMessage(menuStatus, result.configured
          ? "Discord authorization is required before the Developer Menu can be used."
          : "Developer access is active. The separate BotForge Developer Role Discord application still needs to be configured.");
        authorization.hidden = !result.configured;
      } else {
        showMessage(menuStatus, "Developer access verified.");
        menuActions.hidden = false;
      }
    }
  } catch (error) {
    showMessage(requestStatus || menuStatus, error.message);
  }

  requestForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const button = $("#developerRequestSubmit");
    button.disabled = true;
    try {
      await api("/api/developer/request", {
        method: "POST",
        body: JSON.stringify({
          fullName: $("#developerFullName").value.trim(),
          reason: $("#developerReason").value.trim(),
          capabilities: $("#developerCapabilities").value.trim()
        })
      });
      requestForm.hidden = true;
      showMessage(requestStatus, "Your Development Request has been submitted and is pending review.");
    } catch (error) {
      showMessage(requestStatus, error.message);
      button.disabled = false;
    }
  });

  $("#developerAuthorizeButton")?.addEventListener("click", () => {
    location.href = apiBase + "/api/auth/developer/authorize";
  });

  $("#loginButton")?.addEventListener("click", () => {
    location.href = apiBase + "/api/auth/discord";
  });
  $("#logoutButton")?.addEventListener("click", async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    location.href = "/";
  });
  $("#accountMenuToggle")?.addEventListener("click", () => {
    const dropdown = $("#accountDropdown");
    if (dropdown) dropdown.hidden = !dropdown.hidden;
  });
});