/* BotForge notification module. Loaded before script.js. */
(function (global) {
  "use strict";
  const create = global.BotForgeCore && global.BotForgeCore.create;
  let toastTimer;
  function toast(message, type = "info", duration = 3500) {
    let container = document.querySelector("#toastContainer");
    if (!container) {
      container = create("div");
      container.id = "toastContainer";
      container.className = "toast-container";
      document.body.appendChild(container);
    }
    const item = create("div", `toast toast-${type}`);
    item.setAttribute("role", "status");
    item.textContent = String(message);
    container.appendChild(item);
    requestAnimationFrame(() => item.classList.add("show"));
    global.setTimeout(() => {
      item.classList.remove("show");
      global.setTimeout(() => item.remove(), 300);
    }, duration);
    global.clearTimeout(toastTimer);
  }
  global.BotForgeModules = global.BotForgeModules || {};
  global.BotForgeModules.toast = toast;
})(window);
