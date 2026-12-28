(() => {
  const { $, create } = window.BotForgeCore;
  const init = () => {
      /* =========================================================
         GENERAL PAGE SETUP
      ========================================================= */
    
      document.body.classList.add("loaded");
    
      const footerYear = $("#footerYear");
    
      if (footerYear) {
        footerYear.textContent = new Date().getFullYear();
      } else {
        const footer = $("footer");
        if (footer) {
          let yearElement = $(".botforge-footer-year", footer);
    
          if (!yearElement) {
            yearElement = create("span", "botforge-footer-year");
            footer.appendChild(yearElement);
          }
    
          yearElement.textContent = ` ${new Date().getFullYear()}`;
        }
      }
    
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
