(() => {
  const { $, create } = window.BotForgeCore;
  let toastTimer;
  window.BotForgeToast = function toast(message, type = "info", duration = 3500) {
    let container = $("#toastContainer");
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
    window.setTimeout(() => {
      item.classList.remove("show");
      window.setTimeout(() => item.remove(), 300);
    }, duration);
    clearTimeout(toastTimer);
  };
})();
