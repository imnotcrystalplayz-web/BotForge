(() => {
  const { $, $$ } = window.BotForgeCore;
  const init = () => {
      /* =========================================================
         SMOOTH SCROLLING
      ========================================================= */
    
      $$('a[href^="#"]').forEach((link) => {
        link.addEventListener("click", (event) => {
          const targetId = link.getAttribute("href");
          if (!targetId || targetId === "#") return;
    
          const target = $(targetId);
          if (!target) return;
    
          event.preventDefault();
    
          target.scrollIntoView({
            behavior: "smooth",
            block: "start"
          });
        });
      });
    
      $$(".buttons a").forEach((button) => {
        button.addEventListener("click", () => {
          button.classList.add("button-clicked");
    
          window.setTimeout(() => {
            button.classList.remove("button-clicked");
          }, 250);
        });
      });
    
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
