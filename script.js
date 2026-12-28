(() => {
  const files = [
    "/script-page-setup.js",
    "/script-toasts.js",
    "/script-loading.js",
    "/script-navigation.js",
    "/script-main.js"
  ];
  let index = 0;

  const loadNext = () => {
    if (index >= files.length) return;

    const script = document.createElement("script");
    script.src = files[index++];
    script.onload = loadNext;
    script.onerror = () => console.error(
      "BotForge script module failed to load:",
      script.src
    );
    document.head.appendChild(script);
  };

  loadNext();
})();
