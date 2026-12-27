document.body.classList.add("loaded");
document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  /* =========================================================
     BOTFORGE CONFIGURATION
  ========================================================= */

  const {
    CONFIG,
    $,
    $$,
    create,
    setText,
    show,
    escapeUrl,
    formatDate,
    formatNumber,
    getArray
  } = window.BotForgeCore;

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

  /* =========================================================
     TOAST NOTIFICATIONS
  ========================================================= */

  let toastTimer;

  function toast(message, type = "info", duration = 3500) {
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
  }

  /* =========================================================
     LOADING SCREEN
  ========================================================= */

  const loadingScreen = $("#loadingScreen");
  const loadingProgress = $(".loading-progress");
  const loadingGears = $("#loadingGears");
  const particleCanvas = $("#loadingParticles");

  let particleAnimation = null;
  let particleRunning = false;
  let particles = [];
  let lastParticleTime = 0;
  let particleSpawnTimer = 0;

  const loadingDuration = 3000 + Math.random() * 2000;

  if (loadingProgress) {
    loadingProgress.style.animation =
      `loadingProgress ${loadingDuration}ms linear forwards`;
  }

  if (loadingGears) {
    loadingGears.replaceChildren();

    for (let i = 0; i < 8; i++) {
      const gear = create("span", "loading-gear", "⚙︎");

      const size = 28 + Math.random() * 45;
      const duration = 4 + Math.random() * 12;
      const direction = Math.random() > 0.5 ? "normal" : "reverse";

      gear.style.left = `${Math.random() * 100}%`;
      gear.style.top = `${Math.random() * 100}%`;
      gear.style.fontSize = `${size}px`;
      gear.style.opacity = `${0.04 + Math.random() * 0.08}`;
      gear.style.animationDuration = `${duration}s`;
      gear.style.animationDirection = direction;
      gear.style.transform = `rotate(${Math.random() * 360}deg)`;

      loadingGears.appendChild(gear);
    }
  }

  if (particleCanvas) {
    const ctx = particleCanvas.getContext("2d");

    if (ctx) {
      let canvasWidth = 0;
      let canvasHeight = 0;
      let pixelRatio = 1;

      const resizeCanvas = () => {
        pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
        canvasWidth = window.innerWidth;
        canvasHeight = window.innerHeight;

        particleCanvas.width = canvasWidth * pixelRatio;
        particleCanvas.height = canvasHeight * pixelRatio;
        particleCanvas.style.width = `${canvasWidth}px`;
        particleCanvas.style.height = `${canvasHeight}px`;

        ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      };

      resizeCanvas();
      window.addEventListener("resize", resizeCanvas);

      const spawnParticle = () => {
        if (particles.length >= 60) return;

        const colors = [
          "255,255,255",
          "0,157,255",
          "128,85,255"
        ];

        particles.push({
          x: Math.random() * canvasWidth,
          y: canvasHeight + 10,
          vx: (Math.random() - 0.5) * 0.7,
          vy: -(0.3 + Math.random() * 1.1),
          size: 1 + Math.random() * 3,
          alpha: 0.25 + Math.random() * 0.65,
          fade: 0.001 + Math.random() * 0.003,
          color: colors[Math.floor(Math.random() * colors.length)]
        });
      };

      const drawParticles = (timestamp) => {
        if (!particleRunning) return;

        const delta = Math.min(timestamp - lastParticleTime, 40);
        lastParticleTime = timestamp;

        ctx.clearRect(0, 0, canvasWidth, canvasHeight);

        particleSpawnTimer += delta;

        if (particleSpawnTimer >= 100) {
          spawnParticle();
          particleSpawnTimer = 0;
        }

        particles = particles.filter((particle) => {
          particle.x += particle.vx * (delta / 16);
          particle.y += particle.vy * (delta / 16);
          particle.alpha -= particle.fade * (delta / 16);
          particle.size *= 0.999;

          if (particle.alpha <= 0 || particle.y < -20) return false;

          ctx.beginPath();
          ctx.arc(
            particle.x,
            particle.y,
            particle.size,
            0,
            Math.PI * 2
          );

          ctx.fillStyle =
            `rgba(${particle.color},${particle.alpha})`;

          ctx.fill();
          return true;
        });

        particleAnimation = requestAnimationFrame(drawParticles);
      };

      const startParticles = () => {
        if (particleRunning || document.hidden) return;

        particleRunning = true;
        lastParticleTime = performance.now();
        particleAnimation = requestAnimationFrame(drawParticles);
      };

      const stopParticles = () => {
        particleRunning = false;

        if (particleAnimation) {
          cancelAnimationFrame(particleAnimation);
          particleAnimation = null;
        }

        ctx.clearRect(0, 0, canvasWidth, canvasHeight);
      };

      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          stopParticles();
        } else if (loadingScreen && !loadingScreen.classList.contains("hidden")) {
          startParticles();
        }
      });

      startParticles();

      window.addEventListener("beforeunload", stopParticles);
    }
  }

  window.setTimeout(() => {
    if (!loadingScreen) return;

    loadingScreen.classList.add("hidden");
    particleRunning = false;

    if (particleAnimation) {
      cancelAnimationFrame(particleAnimation);
      particleAnimation = null;
    }

    if (particleCanvas) {
      const ctx = particleCanvas.getContext("2d");
      ctx?.clearRect(0, 0, particleCanvas.width, particleCanvas.height);
    }

    particles = [];

    if (loadingGears) loadingGears.replaceChildren();

    window.setTimeout(() => loadingScreen.remove(), 850);
  }, loadingDuration);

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

  /* =========================================================
     BACKGROUND MUSIC
  ========================================================= */

  let soundEnabled = false;
  const backgroundMusic = new Audio();
  backgroundMusic.preload = "auto";
  backgroundMusic.volume = 1;
  backgroundMusic.preservesPitch = true;
  backgroundMusic.webkitPreservesPitch = true;
  backgroundMusic.mozPreservesPitch = true;
  const soundToggles = $$("#soundToggle, .sound-toggle");
  const soundFiles = {
    dawn: "/assets/sounds/dawn.mp3",
    fmn: "/assets/sounds/fmn.mp3",
    intro: "/assets/sounds/intro.mp3"
  };
  const randomizedSequence = ["dawn", "fmn", "intro"];
  let randomizedSequenceIndex = 0;
  let randomPlaysRemaining = 0;
  let soundPlaybackToken = 0;

  function updateSoundUI() {
    soundToggles.forEach((button) => {
      button.textContent = soundEnabled ? "Sound: ON" : "Sound: OFF";
      button.setAttribute("aria-pressed", String(soundEnabled));
    });
  }

  function getCurrentSoundSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(CONFIG.settingsKey) || "{}");
      return {
        soundType: saved.soundType === "randomized" ? "randomized" : "loop",
        soundPlaying: ["dawn", "intro", "fmn"].includes(saved.soundPlaying)
          ? saved.soundPlaying
          : "dawn"
      };
    } catch {
      return { soundType: "loop", soundPlaying: "dawn" };
    }
  }

  function playRandomTrack(token) {
    if (!soundEnabled || token !== soundPlaybackToken) return;
    const track = randomizedSequence[randomizedSequenceIndex];
    playSoundTrack(track, "randomized", token);
  }

  function playSoundTrack(track, mode, token) {
    if (!soundEnabled || token !== soundPlaybackToken) return;

    backgroundMusic.pause();
    backgroundMusic.onended = null;
    backgroundMusic.onerror = null;
    backgroundMusic.src = soundFiles[track] || soundFiles.dawn;
    backgroundMusic.currentTime = 0;
    backgroundMusic.volume = track === "intro" ? 1.0 : 0.1;
    backgroundMusic.playbackRate = 1.0;
    backgroundMusic.loop = mode === "loop";

    if (mode === "randomized") {
      randomPlaysRemaining = track === "dawn" ? 1 : 20;

      backgroundMusic.onended = () => {
        if (!soundEnabled || token !== soundPlaybackToken) return;

        randomPlaysRemaining -= 1;
        if (randomPlaysRemaining > 0) {
          backgroundMusic.currentTime = 0;
          backgroundMusic.play().catch(() => {});
        } else {
          randomizedSequenceIndex =
            (randomizedSequenceIndex + 1) % randomizedSequence.length;
          playRandomTrack(token);
        }
      };

      backgroundMusic.onerror = () => playRandomTrack(token);
    }

    backgroundMusic.play().catch(() => {
      if (soundEnabled && token === soundPlaybackToken) {
        soundEnabled = false;
        soundPlaybackToken += 1;
        backgroundMusic.pause();
        updateSoundUI();
        toast("This soundtrack could not be played.", "info");
      }
    });
  }

  function toggleSound() {
    soundEnabled = !soundEnabled;
    soundPlaybackToken += 1;

    if (soundEnabled) {
      const token = soundPlaybackToken;
      const soundSettings = getCurrentSoundSettings();

      if (soundSettings.soundType === "randomized") {
        randomizedSequenceIndex = 0;
        playRandomTrack(token);
      } else {
        playSoundTrack(soundSettings.soundPlaying, "loop", token);
      }
    } else {
      backgroundMusic.pause();
      backgroundMusic.currentTime = 0;
      backgroundMusic.onended = null;
      backgroundMusic.onerror = null;
    }

    updateSoundUI();
  }

  soundToggles.forEach((button) => {
    button.addEventListener("click", toggleSound);
  });
  updateSoundUI();

  /* =========================================================
     SETTINGS
  ========================================================= */

  const defaultSettings = {
    displayName: "",
    accentColor: "#009dff",
    backgroundColor: "#080b16",
    mistEnabled: true,
    mistSpeed: 50,
    mistIntensity: 50,
    fontSize: 100,
    reduceMotion: false,

    notifications: {
      announcements: true,
      submissionUpdates: true,
      communityUpdates: true
    },

    visibility: {
      online: true,
      joined: true,
      published: true
    },

    profileVisibility: "public",
    landingPage: "home",
    language: "en",
    timezone: "Asia/Kuala_Lumpur",
    directorySort: "newest",
    confirmActions: true,
    defaultCategory: "fun",
    defaultVisibility: "public",
    codeTheme: "dark",
    dashboardLayout: "comfortable",
    soundType: "loop",
    soundPlaying: "dawn"
  };

  const allowedAccents = [
    "#009dff",
    "#8055ff",
    "#e044a7",
    "#ff4d6d",
    "#13b8a6",
    "#f59e0b"
  ];

  const allowedBackgrounds = [
    "#080b16",
    "#0d1020",
    "#101020",
    "#120b1b",
    "#08131b",
    "#16101b"
  ];

  function cloneDefaults() {
    return JSON.parse(JSON.stringify(defaultSettings));
  }

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(CONFIG.settingsKey));

      if (!saved || typeof saved !== "object") {
        return cloneDefaults();
      }

      const settings = {
        ...cloneDefaults(),
        ...saved,
        notifications: {
          ...defaultSettings.notifications,
          ...(saved.notifications || {})
        },
        visibility: {
          ...defaultSettings.visibility,
          ...(saved.visibility || {})
        }
      };

      if (!allowedAccents.includes(settings.accentColor)) {
        settings.accentColor = defaultSettings.accentColor;
      }

      if (!allowedBackgrounds.includes(settings.backgroundColor)) {
        settings.backgroundColor = defaultSettings.backgroundColor;
      }

      settings.codeTheme = "dark";

      return settings;
    } catch {
      return cloneDefaults();
    }
  }

  let settings = loadSettings();

  function saveSettings(showMessage = true) {
    try {
      settings.codeTheme = "dark";

      localStorage.setItem(
        CONFIG.settingsKey,
        JSON.stringify(settings)
      );

      if (showMessage) {
        setText("#saveStatus", "Settings saved!");
        toast("Settings saved.", "success");
      }

      return true;
    } catch {
      if (showMessage) toast("Could not save settings.", "error");
      return false;
    }
  }

  
  function applyAppearance() {
    document.body.classList.remove("bright-mode");

    document.body.classList.toggle(
      "mist-disabled",
      !settings.mistEnabled
    );

    document.body.classList.toggle(
      "reduce-motion",
      Boolean(settings.reduceMotion)
    );

    const root = document.documentElement;

    root.style.setProperty("--accent", settings.accentColor);
    root.style.setProperty("--background", settings.backgroundColor);
    root.style.setProperty("--flow-secondary", settings.accentColor);
    root.style.setProperty("--flow-tertiary", settings.backgroundColor);

    root.style.setProperty(
      "--mist-opacity",
      String(Math.max(0, Math.min(100, settings.mistIntensity)) / 100)
    );

    root.style.setProperty(
      "--mist-speed",
      `${Math.max(1, 101 - Number(settings.mistSpeed || 50))}s`
    );

    root.style.setProperty(
      "--font-scale",
      `${Math.max(80, Math.min(120, settings.fontSize)) / 100}`
    );
  }

  function getSettingValue(path) {
    return path.split(".").reduce((value, key) => value?.[key], settings);
  }

  function setSettingValue(path, value) {
    const keys = path.split(".");
    const lastKey = keys.pop();

    const parent = keys.reduce((object, key) => {
      if (!object[key] || typeof object[key] !== "object") {
        object[key] = {};
      }

      return object[key];
    }, settings);

    parent[lastKey] = value;
  }

  const settingFields = {
    displayName: "displayName",
    accentColor: "accentColor",
    backgroundColor: "backgroundColor",
    mistEnabled: "mistEnabled",
    mistSpeed: "mistSpeed",
    mistIntensity: "mistIntensity",
    fontSize: "fontSize",
    reduceMotion: "reduceMotion",

    announcements: "notifications.announcements",
    submissionUpdates: "notifications.submissionUpdates",
    communityUpdates: "notifications.communityUpdates",

    showOnline: "visibility.online",
    showJoined: "visibility.joined",
    showPublished: "visibility.published",

    profileVisibility: "profileVisibility",
    landingPage: "landingPage",
    language: "language",
    timezone: "timezone",
    directorySort: "directorySort",
    confirmActions: "confirmActions",
    defaultCategory: "defaultCategory",
    defaultVisibility: "defaultVisibility",
    dashboardLayout: "dashboardLayout",
    soundType: "soundType",
    soundPlaying: "soundPlaying"
  };

  function updateSoundPlayingControl() {
    const type = $("#soundType");
    const playing = $("#soundPlaying");
    if (type && playing) playing.disabled = type.value !== "loop";
  }

  function populateSettings() {
    Object.entries(settingFields).forEach(([id, path]) => {
      const input = document.getElementById(id);
      if (!input) return;

      const value = getSettingValue(path);

      if (input.type === "checkbox") {
        input.checked = Boolean(value);
      } else if (value !== undefined && value !== null) {
        input.value = value;
      }
    });

    updateSoundPlayingControl();

    const codeTheme = $("#codeTheme");

    if (codeTheme) {
      codeTheme.value = "dark";
      codeTheme.disabled = true;
    }
  }

  function connectSettingsInputs() {
    Object.entries(settingFields).forEach(([id, path]) => {
      const input = document.getElementById(id);
      if (!input) return;

      const update = () => {
        const value = input.type === "checkbox"
          ? input.checked
          : input.value;

        setSettingValue(path, value);
        if (id === "soundType") updateSoundPlayingControl();

        if (
          [
            "accentColor",
            "backgroundColor",
            "mistEnabled",
            "mistSpeed",
            "mistIntensity",
            "fontSize",
            "reduceMotion"
          ].includes(path)
        ) {
          applyAppearance();
        }

        saveSettings(false);
      };

      input.addEventListener("input", update);
      input.addEventListener("change", update);
    });
  }

  function resetAppearance() {
    settings.accentColor = defaultSettings.accentColor;
    settings.backgroundColor = defaultSettings.backgroundColor;
    settings.mistEnabled = defaultSettings.mistEnabled;
    settings.mistSpeed = defaultSettings.mistSpeed;
    settings.mistIntensity = defaultSettings.mistIntensity;
    settings.fontSize = defaultSettings.fontSize;
    settings.reduceMotion = defaultSettings.reduceMotion;

    populateSettings();
    applyAppearance();
    saveSettings();

    toast("Appearance settings reset.", "success");
  }

  function resetAllSettings() {
    if (
      settings.confirmActions &&
      !window.confirm("Reset all BotForge settings?")
    ) {
      return;
    }

    settings = cloneDefaults();

    populateSettings();
    applyAppearance();
    saveSettings();

    toast("All settings have been reset.", "success");
  }

  $("#resetAppearance")?.addEventListener("click", resetAppearance);
  $("#resetAllSettings")?.addEventListener("click", resetAllSettings);

  populateSettings();
  connectSettingsInputs();
  applyAppearance();

  /* =========================================================
     SETTINGS NAVIGATION
  ========================================================= */

  const settingsSections = $$(".settings-section");
  const settingsNavLinks = $$(".settings-nav a");

  if ("IntersectionObserver" in window && settingsSections.length) {
    const settingsObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;

          settingsNavLinks.forEach((link) => {
            link.classList.toggle(
              "active",
              link.getAttribute("href") === `#${entry.target.id}`
            );
          });
        });
      },
      { threshold: 0.25 }
    );

    settingsSections.forEach((section) => {
      settingsObserver.observe(section);
    });
  }

  /* =========================================================
     API HELPER
  ========================================================= */

  async function api(path, options = {}) {
    const controller = new AbortController();

    const timeout = window.setTimeout(
      () => controller.abort(),
      CONFIG.requestTimeout
    );

    const headers = new Headers(options.headers || {});

    if (options.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    headers.set("Accept", "application/json");

    try {
      const response = await fetch(
        `${CONFIG.apiBase}${path}`,
        {
          ...options,
          headers,
          credentials: "include",
          signal: controller.signal
        }
      );

      const contentType = response.headers.get("content-type") || "";
      let result = {};

      if (contentType.includes("application/json")) {
        result = await response.json();
      } else {
        const responseText = await response.text();
        result = { message: responseText };
      }

      if (!response.ok) {
        throw new Error(
          result.message ||
          result.error ||
          `Request failed (${response.status})`
        );
      }

      return result;
    } catch (error) {
      if (error.name === "AbortError") {
        throw new Error("The request timed out. Please try again.");
      }

      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  /* =========================================================
     ACCOUNT AND DISCORD LOGIN
  ========================================================= */

  let currentUser = null;

  const dashboardPath = window.location.pathname
  .replace(/\/+$/, "")
  .toLowerCase();

  const isDashboardPage =
    dashboardPath === "/dashboard" ||
    dashboardPath === "/dashboard.html";

  const isStaffPage =
    dashboardPath === "/staff" ||
    dashboardPath === "/staff.html";

  function getUserRole(user = currentUser) {
    return String(user?.role || user?.permissions?.role || "USER")
      .toUpperCase();
  }

  function isDeveloper(user = currentUser) {
    return ["DEVELOPER", "FORGER", "MOD", "ADMIN", "OWNER"].includes(getUserRole(user));
  }

  function isStaff(user = currentUser) {
    return ["OWNER", "MOD", "ADMIN"].includes(getUserRole(user));
  }

  function isOwner(user = currentUser) {
    return getUserRole(user) === "OWNER";
  }

  function updateAccountUI() {
    const loggedIn = Boolean(currentUser);

    show($("#loginButton"), !loggedIn);
    show($("#discordLoginButton"), !loggedIn);
    show($("#accountMenu"), loggedIn);

    if (isDashboardPage) {
      show($("#dashboard"), loggedIn);
      show($("#dashboardSignedOut"), !loggedIn);
    }

    if (isStaffPage) {
      show($("#staffPanel"), loggedIn && isStaff());
      show($("#staffDashboardSignedOut"), !loggedIn);
      show(
        $("#staffDashboardNoAccess"),
        loggedIn && !isStaff()
      );
    }

    const accountName = $("#accountDisplayName");

    if (accountName) {
      accountName.textContent =
        currentUser?.displayName ||
        currentUser?.globalName ||
        currentUser?.username ||
        "Account";
    }

    const avatar = $("#accountAvatar");

    if (avatar) {
      const avatarUrl = escapeUrl(
        currentUser?.avatar ||
        currentUser?.avatarUrl ||
        ""
      );

      if (avatarUrl) {
        avatar.src = avatarUrl;
        avatar.hidden = false;
      } else {
        avatar.removeAttribute("src");
        avatar.hidden = true;
      }
    }

    const roleLabel = $("#accountRole");

    if (roleLabel) {
      roleLabel.textContent = getUserRole();
    }

    // Show exactly one developer navigation destination based on account role.
    $$(".developer-nav-slot").forEach((link) => {
      const destination = link.getAttribute("href");
      show(link, destination === "/devmenu"
        ? loggedIn && isDeveloper()
        : destination === "/devreq"
          ? !loggedIn || !isDeveloper()
          : false);
    });

    show($("#staffTab"), isStaff());
    show($("#staffPanel"), isStaff());

    const staffOnlyElements = $$(".staff-only");

    staffOnlyElements.forEach((element) => {
      show(element, loggedIn && isStaff());
    });

    const ownerOnlyElements = $$(".owner-only");

    ownerOnlyElements.forEach((element) => {
      show(element, loggedIn && isOwner());
    });
  }

  function closeAccountDropdown() {
    const dropdown = $("#accountDropdown");
    const toggle = $("#accountMenuToggle");

    show(dropdown, false);

    if (toggle) {
      toggle.setAttribute("aria-expanded", "false");
    }
  }

  function toggleAccountDropdown() {
    const dropdown = $("#accountDropdown");
    const toggle = $("#accountMenuToggle");

    if (!dropdown) return;

    const opening = dropdown.hidden;

    show(dropdown, opening);

    if (toggle) {
      toggle.setAttribute("aria-expanded", String(opening));
    }
  }

  $("#accountMenuToggle")?.addEventListener(
    "click",
    toggleAccountDropdown
  );

  document.addEventListener("click", (event) => {
    const menu = $("#accountMenu");

    if (menu && !menu.contains(event.target)) {
      closeAccountDropdown();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeAccountDropdown();
    }
  });

  async function checkAccount() {
    try {
      const result = await api("/api/auth/me");

      currentUser =
        result.user ||
        result.data?.user ||
        null;
    } catch {
      currentUser = null;
    }

    updateAccountUI();

    await loadAppDetail();

    if (currentUser) {
      await loadDashboard();

      if (isStaffPage && isStaff()) {
        await loadStaffPanel();
      }
    }

    const currentPath = window.location.pathname
      .replace(/\/+$/, "")
      .toLowerCase();

    const developerOnlyPaths = [
      "/devmenu",
      "/developermenu.html",
      "/publish",
      "/publish.html",
      "/appgroup",
      "/appcategory",
      "/devteam"
    ];

    if (developerOnlyPaths.includes(currentPath) && !isDeveloper()) {
      window.location.replace("/devreq");
      return;
    }

    if (
      ["/devreq", "/request.html"].includes(currentPath) &&
      isDeveloper()
    ) {
      window.location.replace("/devmenu");
    }
  }

  async function logout() {
    const logoutButtons = [
      $("#logoutButton"),
      $("#accountLogout")
    ].filter(Boolean);

    logoutButtons.forEach((button) => {
      button.disabled = true;
    });

    try {
      await api("/api/auth/logout", {
        method: "POST"
      });
    } catch (error) {
      toast(error.message, "error");
    }

    currentUser = null;
    updateAccountUI();
    closeAccountDropdown();

    window.location.href = "index.html";
  }

  $("#loginButton")?.addEventListener("click", () => {
    window.location.href = `${CONFIG.apiBase}/api/auth/discord`;
  });

  $("#discordLoginButton")?.addEventListener("click", () => {
    window.location.href = `${CONFIG.apiBase}/api/auth/discord`;
  });

  $("#logoutButton")?.addEventListener("click", logout);
  $("#accountLogout")?.addEventListener("click", logout);

  /* =========================================================
     PAGE ROUTE NAVIGATION
  ========================================================= */

  const legacyRouteMap = {
    "#dashboard": "dashboard.html",
    "dashboard": "dashboard.html",
    "index.html#dashboard": "dashboard.html",

    "#explore": "directory.html",
    "index.html#explore": "directory.html",

    "#publish": "publish.html",
    "index.html#publish": "publish.html",

    "#community": "community.html",
        "index.html#community": "community.html"
  };

  $$("a[href]").forEach((link) => {
    const href = link.getAttribute("href");
    const destination = legacyRouteMap[href];

    if (destination) {
      link.href = destination;
    }
  });

  const dashboardHomeLink = $("#dashboardHomeLink");

  dashboardHomeLink?.addEventListener("click", (event) => {
    event.preventDefault();
    window.location.href = "index.html";
  });

  /* =========================================================
     APP DIRECTORY
  ========================================================= */

  const directory = $("#appDirectory");
  const searchInput = $("#appSearch");
  const sortInput = $("#appSort");

  const directoryState = {
    search: "",
    category: "all",
    sort: settings.directorySort || "newest",
    page: 1,
    limit: 12,
    totalPages: 1,
    loading: false
  };

  function setDirectoryStatus(message, type = "info") {
    const status = $("#directoryStatus");
    if (!status) return;
    status.textContent = message;
    status.dataset.type = type;
    show(status, true);
  }

  function validDiscordInvite(value) {
    try {
      const url = new URL(value);

      return (
        ["discord.com", "www.discord.com", "discordapp.com"]
          .includes(url.hostname) &&
        url.pathname.startsWith("/oauth2/authorize")
      );
    } catch {
      return false;
    }
  }

  function getAppInvite(app) {
    return (
      app.inviteUrl ||
      app.invite ||
      app.url ||
      app.invite_url ||
      ""
    );
  }

  function createAppCard(app) {
    const card = create("article", "app-card");

    const header = create("div", "app-card-header");
    const icon = create("img", "app-icon");

    const iconUrl = escapeUrl(
      app.iconUrl
          ? `${CONFIG.apiBase}${app.iconUrl}`
          : app.icon || ""
    );
    if (iconUrl) {
      icon.src = iconUrl;
      icon.alt = `${app.name || "APP"} icon`;
      icon.loading = "lazy";
    } else {
      icon.hidden = true;
    }

    const titleArea = create("div", "app-card-title");
    titleArea.append(
      create("h3", "", app.name || "Unnamed APP"),
      create("span", "app-category", app.category || "Other")
    );

    header.append(icon, titleArea);

    const description = create(
      "p",
      "app-description",
      app.description || "No description provided."
    );

    const details = create("div", "app-card-details");

    details.append(
      create(
        "span",
        "app-cost",
        app.cost || app.botCost || "Not specified"
      )
    );

    const ownerName =
      app.ownerName ||
      app.developer ||
      app.owner?.displayName ||
      "Unknown developer";

    details.append(create("span", "app-owner", ownerName));

    const actions = create("div", "app-card-actions");

    const invite = getAppInvite(app);
    const isServerBot = (app.appUsage || app.app_usage || "server_bot") === "server_bot";

    if (isServerBot && validDiscordInvite(invite)) {
      const inviteButton = create("a", "button", "Invite APP");

      inviteButton.href =
        `${CONFIG.apiBase}/api/apps/${encodeURIComponent(app.id)}/invite`;

      inviteButton.target = "_blank";
      inviteButton.rel = "noopener noreferrer";

      actions.append(inviteButton);
    }

    const detailsButton = create("button", "button secondary", "Details");
    detailsButton.type = "button";
    detailsButton.addEventListener("click", () => {
      const slug = (app.name || "unnamed")
          .trim()
          .replace(/\s+/g, "_");

      window.location.href = `/detail?app=${encodeURIComponent(slug)}`;
    });

    actions.appendChild(detailsButton);

    card.append(header, description, details, actions);

    return card;
  }

  function showAppDetails(app) {
    let modal = $("#appDetailsModal");

    if (!modal) {
      modal = create("div", "modal");
      modal.id = "appDetailsModal";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");

      const content = create("div", "modal-content");
      const close = create("button", "modal-close", "×");
      close.type = "button";
      close.setAttribute("aria-label", "Close");

      close.addEventListener("click", () => {
        modal.hidden = true;
      });

      const title = create("h2");
      title.id = "appDetailsTitle";

      const description = create("p");
      description.id = "appDetailsDescription";

      const category = create("p");
      category.id = "appDetailsCategory";

      const cost = create("p");
      cost.id = "appDetailsCost";

      const developer = create("p");
      developer.id = "appDetailsDeveloper";

      const invite = create("a", "button", "Invite APP");
      invite.id = "appDetailsInvite";
      invite.target = "_blank";
      invite.rel = "noopener noreferrer";

      content.append(close, title, description, category, cost, developer, invite);
      modal.appendChild(content);
      document.body.appendChild(modal);

      modal.addEventListener("click", (event) => {
        if (event.target === modal) modal.hidden = true;
      });
    }

    setText("#appDetailsTitle", app.name || "APP details");
    setText("#appDetailsDescription", app.description || "No description.");
    setText("#appDetailsCategory", `Category: ${app.category || "Other"}`);
    setText("#appDetailsCost", `Cost: ${app.cost || app.botCost || "Not specified"}`);

    setText(
      "#appDetailsDeveloper",
      `Developer: ${app.ownerName || app.developer || "Unknown"}`
    );

    const inviteLink = $("#appDetailsInvite");
    const invite = getAppInvite(app);
    const isServerBot = (app.appUsage || app.app_usage || "server_bot") === "server_bot";

    if (inviteLink) {
      inviteLink.href = isServerBot && validDiscordInvite(invite)
        ? `${CONFIG.apiBase}/api/apps/${encodeURIComponent(app.id)}/invite`
        : "#";

      inviteLink.target = "_blank";
      inviteLink.rel = "noopener noreferrer";

      show(inviteLink, isServerBot && validDiscordInvite(invite));
    }

    modal.hidden = false;
  }

  function updateDirectoryPagination() {
    const pageLabel = $("#directoryPage");
    if (pageLabel) {
      pageLabel.textContent =
        `Page ${directoryState.page} of ${directoryState.totalPages}`;
    }

    const previous = $("#previousPage");
    const next = $("#nextPage");

    if (previous) previous.disabled = directoryState.page <= 1;
    if (next) next.disabled = directoryState.page >= directoryState.totalPages;
  }

  function renderDirectory(apps, result) {
    if (!directory) return;

    directory.replaceChildren();

    const empty = $("#appEmptyState");
    const loading = $("#appLoadingState");

    show(loading, false);
    show($("#appErrorState"), false);

    if (!apps.length) {
      show(empty, true);
    } else {
      show(empty, false);

      apps.forEach((app) => {
        directory.appendChild(createAppCard(app));
      });
    }

    const total = Number(
      result.total ??
      result.pagination?.total ??
      apps.length
    );

    const totalPages = Number(
      result.totalPages ??
      result.pagination?.totalPages ??
      Math.max(1, Math.ceil(total / directoryState.limit))
    );

    directoryState.totalPages = Math.max(1, totalPages);

    setText("#appResultCount", `${formatNumber(total)} APPs found`);

    updateDirectoryPagination();
  }

  async function loadDirectory() {
    if (!directory || directoryState.loading) return;

    directoryState.loading = true;

    show($("#appLoadingState"), true);
    show($("#appErrorState"), false);
    show($("#appEmptyState"), false);

    const params = new URLSearchParams({
      page: String(directoryState.page),
      limit: String(directoryState.limit),
      sort: directoryState.sort
    });

    if (directoryState.search) {
      params.set("search", directoryState.search);
    }

    if (directoryState.category !== "all") {
      params.set("category", directoryState.category);
    }

    try {
      const result = await api(`/api/apps?${params.toString()}`);

      const apps = getArray(result, ["apps", "items", "results"]);
      renderDirectory(apps, result);
    } catch (error) {
      directory.replaceChildren();

      const errorElement = $("#directoryError");

      if (errorElement) {
        errorElement.textContent = error.message;
        show(errorElement, true);
      } else {
        directory.appendChild(
          create("p", "directory-error", error.message)
        );
      }

      setDirectoryStatus(error.message, "error");
    } finally {
      directoryState.loading = false;
      show($("#appLoadingState"), false);
    }
  }

  let searchTimer;

  searchInput?.addEventListener("input", () => {
    clearTimeout(searchTimer);

    searchTimer = window.setTimeout(() => {
      directoryState.search = searchInput.value.trim();
      directoryState.page = 1;
      loadDirectory();
    }, CONFIG.searchDelay);
  });

  sortInput?.addEventListener("change", () => {
    directoryState.sort = sortInput.value || "newest";
    directoryState.page = 1;
    loadDirectory();
  });

  const categoryButtons = $$("[data-category], .category-filter");

  categoryButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const category =
        button.dataset.category ||
        button.dataset.filter ||
        button.value ||
        "all";

      directoryState.category = category.toLowerCase();
      directoryState.page = 1;

      categoryButtons.forEach((item) => {
        item.classList.toggle("active", item === button);
        item.setAttribute("aria-pressed", String(item === button));
      });

      loadDirectory();
    });
  });

  $("#previousPage")?.addEventListener("click", () => {
    if (directoryState.page <= 1) return;

    directoryState.page--;
    loadDirectory();
  });

  $("#nextPage")?.addEventListener("click", () => {
    if (directoryState.page >= directoryState.totalPages) return;

    directoryState.page++;
    loadDirectory();
  });

  $("#retryDirectory")?.addEventListener("click", loadDirectory);

  if (sortInput) sortInput.value = directoryState.sort;

  loadDirectory();

  /* =========================================================
     APP PUBLISHING
  ========================================================= */

  const publishForm = $("#publishForm");
  const publishButton = $("#submitAppButton");

  // APP Usage controls
  const appUsageSelect = $("#appUsage");
  const appInviteGroup = $("#appInviteGroup");
  const appInviteInput = $("#appInvite");

  // Optional Category controls
  const appCategorySelect = $("#appCategory");
  const optionalCategoryGroup = $("#optionalCategoryGroup");
  const optionalCategoryInput = $("#optionalCategory");

  function updateAppUsageFields() {
    const isServerBot = appUsageSelect?.value === "server_bot";

    if (appInviteGroup) {
      appInviteGroup.hidden = !isServerBot;
    }

    if (appInviteInput) {
      appInviteInput.required = isServerBot;

      if (!isServerBot) {
        appInviteInput.value = "";
      }
    }
  }

  function updateOptionalCategoryField() {
    const isOtherCategory = appCategorySelect?.value === "other";

    if (optionalCategoryGroup) {
      optionalCategoryGroup.hidden = !isOtherCategory;
    }

    if (optionalCategoryInput && !isOtherCategory) {
      optionalCategoryInput.value = "";
    }
  }

  appUsageSelect?.addEventListener("change", updateAppUsageFields);
  appCategorySelect?.addEventListener("change", updateOptionalCategoryField);

  // Set the correct visibility when the page first loads.
  updateAppUsageFields();
  updateOptionalCategoryField();

  function setPublishStatus(message, type = "info") {
    const status = $("#publishStatus");
    if (!status) return;

    status.textContent = message;
    status.dataset.type = type;
    show(status, true);
  }

  /* =========================================================
     BPS IMAGE PREPARATION
     Client-side image preparation for BotCon and Showcasing.
     The Worker must separately validate and persist these payloads.
  ========================================================= */

  const BPS_ALLOWED_RESOLUTIONS = new Set([64, 128, 256, 512]);

  async function prepareBpsImage(file, resolution, label) {
    const size = Number(resolution);
    if (!BPS_ALLOWED_RESOLUTIONS.has(size)) throw new Error(label + ": choose a supported image resolution.");
    if (!(file instanceof Blob) || !file.type.startsWith("image/")) throw new Error(label + ": select a valid image file.");
    if (file.size > 12 * 1024 * 1024) throw new Error(label + ": image files must be 12 MB or smaller.");

    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext("2d", { alpha: true, willReadFrequently: false });
      if (!context) throw new Error("Your browser could not prepare this image.");

      const cropSize = Math.min(bitmap.width, bitmap.height);
      const sourceX = (bitmap.width - cropSize) / 2;
      const sourceY = (bitmap.height - cropSize) / 2;

      context.clearRect(0, 0, size, size);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, sourceX, sourceY, cropSize, cropSize, 0, 0, size, size);

      return {
        sourceType: "upload",
        encoding: "png-data-url",
        mimeType: "image/png",
        resolution: size,
        width: size,
        height: size,
        originalName: file.name || "uploaded-image",
        originalType: file.type || "application/octet-stream",
        dataUrl: canvas.toDataURL("image/png")
      };
    } catch (error) {
      if (error instanceof Error && error.message) throw error;
      throw new Error(label + ": the image could not be processed.");
    } finally {
      bitmap?.close?.();
    }
  }
  async function getBotconImagePayload() {
    const file = $("#botconImageFile")?.files?.[0];
    const resolution = Number($("#botconImageResolution")?.value || 512);

    if (!file) {
      return {
        sourceType: "pfpic",
        resolution,
        width: resolution,
        height: resolution
      };
    }

    return prepareBpsImage(file, resolution, "BotCon image");
  }

  async function getShowcaseImagePayload() {
    const sourceType = $("#imageSourceType")?.value || "default";
    const resolution = Number($("#imageResolution")?.value || 512);
    const file = $("#appImageFile")?.files?.[0];
    const imageUrl = $("#appImageUrl")?.value.trim() || "";

    if (sourceType === "default") return null;

    if (sourceType === "file") {
      if (!file) throw new Error("Choose a Showcasing image or switch back to the default.");
      return prepareBpsImage(file, resolution, "Showcasing image");
    }

    if (sourceType === "url") {
      if (!imageUrl) throw new Error("Enter a Showcasing image URL.");

      let parsedUrl;
      try {
        parsedUrl = new URL(imageUrl);
      } catch {
        throw new Error("Enter a valid Showcasing image URL.");
      }

      if (!["http:", "https:"].includes(parsedUrl.protocol)) {
        throw new Error("Showcasing image URLs must use HTTP or HTTPS.");
      }

      let response;
      try {
        response = await fetch(parsedUrl.href, {
          method: "GET",
          mode: "cors",
          credentials: "omit"
        });
      } catch {
        throw new Error("The Showcasing image URL could not be fetched. Its host must allow browser CORS requests.");
      }

      if (!response.ok) {
        throw new Error("The Showcasing image could not be loaded (HTTP " + response.status + ").");
      }

      const blob = await response.blob();
      if (!blob.type.startsWith("image/")) {
        throw new Error("The Showcasing URL did not return an image.");
      }

      return prepareBpsImage(blob, resolution, "Showcasing image");
    }

    throw new Error("Choose a valid Showcasing image source.");
  }

  publishForm?.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!currentUser) {
      toast("Log in with Discord before publishing an APP.", "error");
      return;
    }

    const name = $("#appName")?.value.trim() || "";
    const inviteUrl = $("#appInvite")?.value.trim() || "";
    const appUsage = appUsageSelect?.value || "";
    const description = $("#appDescription")?.value.trim() || "";
    const category = appCategorySelect?.value || "";
    const optionalCategory = optionalCategoryInput?.value.trim() || "";

    const costField = $("#appCost");

    const rawCost = (
      costField?.value ||
      costField?.selectedOptions?.[0]?.textContent ||
      ""
    ).trim().toLowerCase();

    const cost =
      rawCost === "free"
      ? "Free"
      : ["cost", "paid", "cost / paid"].includes(rawCost)
      ? "Cost"
      : "";

    const acknowledgement = $("#publishAcknowledgement");

    if (
      !name ||
      !["server_bot", "management_app"].includes(appUsage) ||
      (appUsage === "server_bot" && !inviteUrl) ||
      !category ||
      !cost
    ) {
      setPublishStatus("Please complete all required fields.", "error");
      return;
    }

    if (
      appUsage === "server_bot" &&
      !validDiscordInvite(inviteUrl)
    ) {
      setPublishStatus(
        "Enter a valid Discord OAuth2 bot authorization URL.",
        "error"
      );
      return;
    }

    if (
      appUsage === "management_app" &&
      inviteUrl
    ) {
      setPublishStatus(
        "Management APPs should not include an OAuth Invite URL.",
        "error"
      );
      return;
    }

    if (acknowledgement && !acknowledgement.checked) {
      setPublishStatus(
        "Please acknowledge the publishing information.",
        "error"
      );
      return;
    }

    if (publishButton) publishButton.disabled = true;

    setPublishStatus("Preparing your images...", "info");

    try {
      const [botconImage, showcaseImage] = await Promise.all([
        getBotconImagePayload(),
        getShowcaseImagePayload()
      ]);

      setPublishStatus("Submitting your APP...", "info");

      await api("/api/apps/submissions", {
        method: "POST",
        body: JSON.stringify({
          name,
          appUsage,
          inviteUrl,
          description,
          category,
          optionalCategory,
          cost,
          acknowledgement: acknowledgement?.checked === true,
          botconImage,
          showcaseImage
        })
      });

      publishForm.reset();

      // Restore the default conditional fields after submission.
      updateAppUsageFields();
      updateOptionalCategoryField();

      setPublishStatus(
        "Your APP has been submitted for review!",
        "success"
      );

      toast("APP submitted successfully.", "success");

      await loadDashboard();
    } catch (error) {
      setPublishStatus(error.message, "error");
    } finally {
      if (publishButton) publishButton.disabled = false;
    }
  });

  /* =========================================================
     DASHBOARD NAVIGATION
  ========================================================= */

  const dashboardTabs = $$("[data-dashboard-tab]");
  const dashboardPanels = $$("[data-dashboard-panel]");

  function openDashboardTab(tabName) {
    dashboardTabs.forEach((tab) => {
      const active = tab.dataset.dashboardTab === tabName;

      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    });

    dashboardPanels.forEach((panel) => {
      const active = panel.dataset.dashboardPanel === tabName;
      show(panel, active);
    });

    if (tabName === "submissions") loadMySubmissions();
    if (tabName === "notifications") loadNotifications();
    if (tabName === "profile") loadProfile();
    if (tabName === "staff" && isStaff()) loadStaffPanel();
  }

  dashboardTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      openDashboardTab(tab.dataset.dashboardTab);
    });
  });

  /* =========================================================
     DASHBOARD OVERVIEW + APP ANALYTICS
  ========================================================= */

  const analyticsAppSelect = $("#analyticsAppSelect");

  async function loadAppAnalytics(selectedAppId = "") {
    if (!currentUser || !analyticsAppSelect) return;

    const status = $("#analyticsStatus");

    try {
      if (status) status.textContent = "Loading APP analytics...";

      const query = selectedAppId
        ? `?app=${encodeURIComponent(selectedAppId)}`
        : "";

      const result = await api(
        `/api/me/apps-analytics${query}`
      );

      const apps = Array.isArray(result.apps) ? result.apps : [];

      const selector = $("#analyticsAppSelector");
      const noApps = $("#analyticsNoApps");
      const content = $("#analyticsContent");

      if (!apps.length) {
        show(selector, false);
        show(content, false);
        show(noApps, true);
        return;
      }

      show(selector, true);
      show(noApps, false);
      show(content, true);

      const selectedApp = result.selectedApp || apps[0];

      analyticsAppSelect.replaceChildren();

      apps.forEach((app) => {
        const option = document.createElement("option");
        option.value = app.id;
        option.textContent = app.name || "Unnamed APP";
        option.selected = app.id === selectedApp.id;
        analyticsAppSelect.appendChild(option);
      });

      setText(
        "#selectedInviteClicks",
        formatNumber(result.selectedStats?.inviteClicks)
      );

      setText(
        "#selectedLikes",
        formatNumber(result.selectedStats?.likes)
      );

      setText(
        "#totalLinkUsed",
        formatNumber(result.totals?.inviteClicks)
      );

      setText(
        "#totalLikes",
        formatNumber(result.totals?.likes)
      );

      if (status) status.textContent = "";
    } catch (error) {
      if (status) status.textContent = error.message;
    }
  }

  analyticsAppSelect?.addEventListener("change", () => {
    loadAppAnalytics(analyticsAppSelect.value);
  });

  async function loadDashboard() {
    if (!currentUser) return;

    try {
      const result = await api("/api/me/dashboard");
      const data = result.dashboard || result.data || result;

      setText(
        "#dashboardDisplayName",
        currentUser.displayName || currentUser.username
      );

      setText("#dashboardRole", getUserRole());

      const avatar = $("#dashboardAvatar");
      const avatarUrl = escapeUrl(
        currentUser.avatarUrl || currentUser.avatar || ""
      );

      if (avatar && avatarUrl) {
        avatar.src = avatarUrl;
        avatar.hidden = false;
      }

      show($("#staffTab"), isStaff());

      await loadAppAnalytics();
    } catch (error) {
      setText("#dashboardStatus", error.message);
    }
  }

  /* =========================================================
     MY SUBMISSIONS
  ========================================================= */

  async function loadMySubmissions() {
    const container = $("#mySubmissions");
    if (!container) return;

    container.replaceChildren();
    container.appendChild(create("p", "", "Loading submissions..."));

    try {
      const result = await api("/api/me/submissions");
      const submissions = getArray(result, ["submissions", "items"]);

      container.replaceChildren();

      if (!submissions.length) {
        container.appendChild(
          create("p", "empty-state", "You haven't submitted any APPs yet.")
        );
        return;
      }

      submissions.forEach((submission) => {
        const item = create("article", "submission-card");

        item.append(
          create("h3", "", submission.name || "Unnamed APP"),
          create("p", "", submission.description || "No description provided."),
          create(
            "span",
            `submission-status status-${String(submission.status || "pending").toLowerCase()}`,
            submission.status || "Pending"
          ),
          create(
            "small",
            "",
            `Submitted: ${formatDate(submission.createdAt || submission.created_at)}`
          )
        );

        if (submission.reviewMessage) {
          item.appendChild(
            create("p", "review-message", submission.reviewMessage)
          );
        }

        container.appendChild(item);
      });
    } catch (error) {
      container.replaceChildren(
        create("p", "error-message", error.message)
      );
    }
  }

  /* =========================================================
     NOTIFICATIONS
  ========================================================= */

  async function loadNotifications() {
    const container = $("#notificationsList");
    if (!container) return;

    container.replaceChildren(
      create("p", "", "Loading notifications...")
    );

    try {
      const result = await api("/api/me/notifications");
      const notifications = getArray(result, ["notifications", "items"]);

      container.replaceChildren();

      if (!notifications.length) {
        container.appendChild(
          create("p", "empty-state", "You're all caught up!")
        );
        return;
      }

      notifications.forEach((notification) => {
        const item = create("article", "notification-card");

        const isRead = Boolean(notification.isRead ?? notification.read);

        if (isRead) item.classList.add("read");

        item.append(
          create("h3", "", notification.title || "Notification"),
          create("p", "", notification.message || ""),
          create(
            "small",
            "",
            formatDate(notification.createdAt || notification.created_at)
          )
        );

        if (!isRead && notification.id) {
          const markRead = create("button", "button secondary", "Mark as read");
          markRead.type = "button";

          markRead.addEventListener("click", async () => {
            markRead.disabled = true;

            try {
              await api(
                `/api/me/notifications/${encodeURIComponent(notification.id)}/read`,
                { method: "POST" }
              );

              item.classList.add("read");
              markRead.remove();
            } catch (error) {
              markRead.disabled = false;
              toast(error.message, "error");
            }
          });

          item.appendChild(markRead);
        }

        container.appendChild(item);
      });
    } catch (error) {
      container.replaceChildren(
        create("p", "error-message", error.message)
      );
    }
  }

  /* =========================================================
     PROFILE
  ========================================================= */

  async function loadProfile() {
    if (!currentUser) return;

    try {
      const result = await api("/api/me/profile");
      const profile = result.profile || result.data || result;

      const displayName = $("#profileDisplayName");
      if (displayName) {
        displayName.value =
          profile.displayName || currentUser.displayName || "";
      }

      const visibility = $("#profileVisibility");
      if (visibility) {
        visibility.value =
          profile.visibility || settings.profileVisibility;
      }

      const showOnline = $("#profileShowOnline");
      if (showOnline) {
        showOnline.checked = profile.showOnline !== false;
      }
    } catch (error) {
      setText("#profileStatus", error.message);
    }
  }

  /* =========================================================
     STAFF: SUBMISSION REVIEW
  ========================================================= */

  async function loadStaffQueue() {
    const container = $("#staffQueue");
    if (!container || !isStaff()) return;

    container.replaceChildren(
      create("p", "", "Loading review queue...")
    );

    try {
      const result = await api("/api/admin/submissions");
      const submissions = getArray(result, ["submissions", "items"]);

      container.replaceChildren();

      if (!submissions.length) {
        container.appendChild(
          create("p", "empty-state", "No submissions waiting for review.")
        );
        return;
      }

      submissions.forEach((submission) => {
        const item = create("article", "staff-submission-card");

        item.append(
          create("h3", "", submission.name || "Unnamed APP"),
          create("p", "", submission.description || "No description."),
          create("p", "", `Category: ${submission.category || "Other"}`),
          create("p", "", `Cost: ${submission.cost || "Not specified"}`),
          create(
            "small",
            "",
            `Submitted: ${formatDate(submission.createdAt || submission.created_at)}`
          )
        );

        const invite = getAppInvite(submission);

        if (validDiscordInvite(invite)) {
          const link = create("a", "button secondary", "View invite");
          link.href = invite;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          item.appendChild(link);
        }

        const reviewMessage = create("textarea", "review-message-input");
        reviewMessage.placeholder = "Optional review message...";

        const actions = create("div", "staff-review-actions");

        const accept = create("button", "button", "Accept");
        const decline = create("button", "button danger", "Decline");

        accept.type = "button";
        decline.type = "button";

        const review = async (decision) => {
          if (!submission.id) {
            toast("This submission has no ID.", "error");
            return;
          }

          const message = reviewMessage.value.trim();

          if (
            settings.confirmActions &&
            !window.confirm(`${decision} this submission?`)
          ) {
            return;
          }

          accept.disabled = true;
          decline.disabled = true;

          try {
            await api(
              `/api/admin/submissions/${encodeURIComponent(submission.id)}/review`,
              {
                method: "POST",
                body: JSON.stringify({
                  status: decision.toLowerCase(),
                  message
                })
              }
            );

            toast(`Submission ${decision.toLowerCase()}.`, "success");
            await loadStaffQueue();
            await loadStaffHistory();
          } catch (error) {
            toast(error.message, "error");
            accept.disabled = false;
            decline.disabled = false;
          }
        };

        accept.addEventListener("click", () => review("Accept"));
        decline.addEventListener("click", () => review("Decline"));

        actions.append(accept, decline);
        item.append(reviewMessage, actions);
        container.appendChild(item);
      });
    } catch (error) {
      container.replaceChildren(
        create("p", "error-message", error.message)
      );
    }
  }

  /* =========================================================
     STAFF: REVIEW HISTORY
  ========================================================= */

  async function loadStaffHistory() {
    const container = $("#staffHistory");
    if (!container || !isStaff()) return;

    container.replaceChildren(
      create("p", "", "Loading review history...")
    );

    try {
      const result = await api("/api/admin/history");
      const history = getArray(result, ["history", "items"]);

      container.replaceChildren();

      if (!history.length) {
        container.appendChild(
          create("p", "empty-state", "No review history yet.")
        );
        return;
      }

      history.forEach((entry) => {
        const item = create("article", "history-card");

        item.append(
          create("strong", "", entry.appName || entry.name || "APP"),
          create("span", "", entry.action || entry.status || "Reviewed"),
          create("small", "", formatDate(entry.createdAt || entry.created_at))
        );

        if (entry.reviewerName) {
          item.appendChild(
            create("p", "", `Reviewed by ${entry.reviewerName}`)
          );
        }

        container.appendChild(item);
      });
    } catch (error) {
      container.replaceChildren(
        create("p", "error-message", error.message)
      );
    }
  }

  /* =========================================================
     STAFF: ROLE MANAGEMENT
  ========================================================= */

  async function loadStaffMembers() {
    const container = $("#staffMembers");
    if (!container || !isStaff()) return;

    container.replaceChildren(
      create("p", "", "Loading staff...")
    );

    try {
      const result = await api("/api/admin/staff");
      const members = getArray(result, ["staff", "members", "items"]);

      container.replaceChildren();

      if (!members.length) {
        container.appendChild(
          create("p", "empty-state", "No staff members found.")
        );
        return;
      }

      members.forEach((member) => {
        const item = create("article", "staff-member-card");

        const name = member.displayName || member.username || "Unknown user";
        const role = getUserRole(member);

        item.append(
          create("strong", "", name),
          create("span", "staff-role", role)
        );

        if (role !== "OWNER") {
          const controls = create("div", "staff-member-actions");

          if (
            isOwner() ||
            (getUserRole(currentUser) === "MOD" && role === "ADMIN")
          ) {
            const roleSelect = document.createElement("select");

            const options = role === "MOD"
              ? ["ADMIN", "USER"]
              : role === "ADMIN"
                ? ["MOD", "USER"]
                : ["ADMIN", "MOD", "USER"];

            options.forEach((option) => {
              const optionElement = create("option", "", option);
              optionElement.value = option;
              roleSelect.appendChild(optionElement);
            });

            roleSelect.value = role;

            const updateRole = create("button", "button secondary", "Update role");
            updateRole.type = "button";

            updateRole.addEventListener("click", async () => {
              if (!member.id && !member.userId) {
                toast("This staff member has no ID.", "error");
                return;
              }

              const memberId = member.id || member.userId;

              try {
                await api(
                  `/api/admin/staff/${encodeURIComponent(memberId)}`,
                  {
                    method: "PATCH",
                    body: JSON.stringify({ role: roleSelect.value })
                  }
                );

                toast("Staff role updated.", "success");
                loadStaffMembers();
              } catch (error) {
                toast(error.message, "error");
              }
            });

            controls.append(roleSelect, updateRole);
          }

          item.appendChild(controls);
        }

        container.appendChild(item);
      });
    } catch (error) {
      container.replaceChildren(
        create("p", "error-message", error.message)
      );
    }
  }

  /* =========================================================
     OWNER: WEBSITE SETTINGS
  ========================================================= */

  async function loadOwnerSettings() {
    const container = $("#ownerSettings");
    if (!container || !isOwner()) return;

    try {
      const result = await api("/api/owner/settings");
      const data = result.settings || result.data || result;

      const communityName = $("#ownerCommunityName");
      if (communityName) {
        communityName.value = data.communityName || "";
      }

      const maintenance = $("#ownerMaintenance");
      if (maintenance) {
        maintenance.checked = Boolean(data.maintenance);
      }

      const announcement = $("#ownerAnnouncement");
      if (announcement) {
        announcement.value = data.announcement || "";
      }
    } catch (error) {
      setText("#ownerSettingsStatus", error.message);
    }
  }

  $("#ownerSettingsForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!isOwner()) {
      toast("Only the OWNER can change website settings.", "error");
      return;
    }

    const data = {
      communityName: $("#ownerCommunityName")?.value.trim() || "",
      maintenance: $("#ownerMaintenance")?.checked || false,
      announcement: $("#ownerAnnouncement")?.value.trim() || ""
    };

    try {
      await api("/api/owner/settings", {
        method: "PATCH",
        body: JSON.stringify(data)
      });

      setText("#ownerSettingsStatus", "Website settings saved!");
      toast("Website settings saved.", "success");
    } catch (error) {
      setText("#ownerSettingsStatus", error.message);
      toast(error.message, "error");
    }
  });

  /* =========================================================
     STAFF PANEL
  ========================================================= */

  async function loadStaffPanel() {
    if (!isStaff()) return;

    await Promise.all([
      loadStaffQueue(),
      loadStaffHistory(),
      loadStaffMembers()
    ]);

    if (isOwner()) {
      await loadOwnerSettings();
    }
  }

  $("#refreshStaffQueue")?.addEventListener("click", loadStaffQueue);
  $("#refreshStaffHistory")?.addEventListener("click", loadStaffHistory);
  $("#refreshStaffMembers")?.addEventListener("click", loadStaffMembers);

  /* =========================================================
     COMMUNITY LINKS
  ========================================================= */

  (async () => {
    const links = new Set([
      $("#communityInvite"),
      ...$$("[data-community-invite]")
    ].filter(Boolean));

    try {
      const response = await fetch(
        `${CONFIG.apiBase}/api/public/community-invite`
      );

      if (!response.ok) {
        throw new Error("Could not load community invite.");
      }

      const data = await response.json();
      const invite = data.communityInvite;

      if (
        typeof invite !== "string" ||
        !/^https:\/\/(discord\.gg|discord\.com\/invite)\/[a-zA-Z0-9_-]+\/?$/.test(invite)
      ) {
        throw new Error("Community invite is missing or invalid.");
      }

      links.forEach((link) => {
        link.href = invite;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      });

    } catch (error) {
      console.warn("Community invite unavailable:", error);
    }
  })();

  /* =========================================================
     MOBILE NAVIGATION
  ========================================================= */

  const menuToggle = $("#menuToggle");
  const navigation = $("#mainNavigation");

  menuToggle?.addEventListener("click", () => {
    const expanded = menuToggle.getAttribute("aria-expanded") === "true";

    menuToggle.setAttribute("aria-expanded", String(!expanded));
    navigation?.classList.toggle("open", !expanded);
  });

  $$("#mainNavigation a").forEach((link) => {
    link.addEventListener("click", () => {
      navigation?.classList.remove("open");
      menuToggle?.setAttribute("aria-expanded", "false");
    });
  });

  /* =========================================================
   APP DETAILS PAGE
========================================================= */

  let currentDetailApp = null;
  async function loadAppDetail() {
    const loading = $("#appDetailLoading");
    const error = $("#appDetailError");
    const content = $("#appDetailContent");

    if (!loading || !content) return;

    const params = new URLSearchParams(window.location.search);

    const parts = window.location.pathname
      .split("/")
      .filter(Boolean);

    const slug = params.get("app") || parts[1] || "";

    console.log("DETAIL PATH:", window.location.pathname);
    console.log("DETAIL SLUG:", slug);

    if (!slug) {
        show(loading, false);
        show(error, true);
        return;
    }

    try {
      const result = await api(
        `/api/apps/slug/${encodeURIComponent(slug)}`
      );
        const app = result.app;
      currentDetailApp = app;

        if (!app) throw new Error("APP not found.");

        setText("#detailAppName", app.name || "Unnamed APP");
        setText("#detailAppCreator", app.ownerName || app.owner || "Unknown");
        setText("#detailAppDescription", app.description || "No description provided.");
        const categoryLabel = app.optionalCategory || app.category || "Other";
        const usageLabel = app.appUsage === "management_app"
            ? "Management APP"
            : "Server Bot";

        setText("#detailAppCategory", categoryLabel);
        setText("#detailAppCategoryInfo", categoryLabel);
        setText("#detailAppUsage", usageLabel);
        setText("#detailAppUsageInfo", usageLabel);
        setText("#detailAppCost", app.cost || "Not specified");
        setText("#detailAppDate", formatDate(app.createdAt));

        const icon = $("#detailAppIcon");
        const iconUrl = escapeUrl(
            app.iconUrl
                ? `${CONFIG.apiBase}${app.iconUrl}`
                : app.icon || ""
        );

        if (icon && iconUrl) {
                      icon.src = iconUrl;
        }

              // SHOWCASE IMAGE

        const showcaseContainer = $("#detailShowcaseContainer");
        const showcaseImage = $("#detailAppShowcase");

        const showcaseUrl = escapeUrl(
            app.showcaseImageUrl
                ? `${CONFIG.apiBase}${app.showcaseImageUrl}`
                : ""
        );

        const showcaseFallback = $("#detailShowcaseFallback");

        if (showcaseContainer && showcaseImage && showcaseUrl) {
            showcaseImage.onerror = () => {
                show(showcaseContainer, false);
                show(showcaseFallback, true);
            };

            showcaseImage.onload = () => {
                show(showcaseContainer, true);
                show(showcaseFallback, false);
            };

            showcaseImage.src = showcaseUrl;
        } else {
            show(showcaseContainer, false);
            show(showcaseFallback, true);
        }

        const inviteContainer = $("#detailInviteContainer");
        const inviteButton = $("#detailInviteButton");
        const sidebarInvite = $("#detailSidebarInvite");
        const sidebarInviteButton = $("#detailSidebarInviteButton");

        const isServerBot = app.appUsage !== "management_app";

        if (isServerBot && app.inviteUrl) {
            const inviteHref =
                `${CONFIG.apiBase}/api/apps/${encodeURIComponent(app.id)}/invite`;

            if (inviteButton) inviteButton.href = inviteHref;
            if (sidebarInviteButton) sidebarInviteButton.href = inviteHref;

            show(inviteContainer, true);
            show(sidebarInvite, true);
        } else {
            show(inviteContainer, false);
            show(sidebarInvite, false);
        }

        show(loading, false);
        show(error, false);
        show(content, true);
      await loadAppDiscussion();

    } catch (err) {
        console.error("APP details error:", err);

        show(loading, false);
        show(content, false);
        show(error, true);
    }
}

  async function loadAppDiscussion() {
    const list = $("#discussionList");
    const empty = $("#discussionEmpty");
    const composer = $("#discussionComposer");
    const signIn = $("#discussionSignIn");

    if (!list || !currentDetailApp) return;

    show(composer, Boolean(currentUser));
    show(signIn, !currentUser);

    list.replaceChildren();
    list.appendChild(empty);

    try {
        const result = await api(
            `/api/apps/${encodeURIComponent(currentDetailApp.id)}/comments`
        );

        const comments = getArray(result, ["comments", "items"]);
        const commentMap = new Map();
        const roots = [];

        comments.forEach((comment) => {
            commentMap.set(comment.id, {
                ...comment,
                replies: []
            });
        });

        commentMap.forEach((comment) => {
            const parentId =
                comment.parent_comment_id ||
                comment.parentCommentId;

            const parent = commentMap.get(parentId);

            if (parent) {
                parent.replies.push(comment);
            } else {
                roots.push(comment);
            }
        });

        show(empty, comments.length === 0);

        function renderComment(comment, parent) {
            const card = create("article", "discussion-comment");

            const author = create(
                "strong",
                "discussion-author",
                comment.displayName ||
                comment.display_name ||
                comment.username ||
                comment.authorName ||
                "Unknown user"
            );

            const date = create(
                "small",
                "discussion-date",
                formatDate(
                    comment.created_at ||
                    comment.createdAt
                )
            );

            const content = create(
                "p",
                "discussion-content",
                comment.content || ""
            );

            const votes = create("div", "discussion-votes");

            const upvotes = Number(comment.upvotes || 0);
            const downvotes = Number(comment.downvotes || 0);
            const myVote = Number(comment.myVote ?? comment.my_vote ?? 0);

            const upvoteButton = create(
                "button",
                "discussion-vote-button",
                `▲ ${upvotes}`
            );

            const downvoteButton = create(
                "button",
                "discussion-vote-button",
                `▼ ${downvotes}`
            );

            upvoteButton.type = "button";
            downvoteButton.type = "button";

            upvoteButton.classList.toggle("active", myVote === 1);
            downvoteButton.classList.toggle("active", myVote === -1);

            upvoteButton.setAttribute("aria-pressed", String(myVote === 1));
            downvoteButton.setAttribute("aria-pressed", String(myVote === -1));

            async function submitVote(vote) {
                upvoteButton.disabled = true;
                downvoteButton.disabled = true;

                try {
                    await api(
                        `/api/comments/${encodeURIComponent(comment.id)}/vote`,
                        {
                            method: "POST",
                            body: JSON.stringify({ vote })
                        }
                    );

                    await loadAppDiscussion();

                } catch (error) {
                    toast(error.message, "error");
                    upvoteButton.disabled = false;
                    downvoteButton.disabled = false;
                }
            }

            upvoteButton.addEventListener("click", () => {
                submitVote(myVote === 1 ? 0 : 1);
            });

            downvoteButton.addEventListener("click", () => {
                submitVote(myVote === -1 ? 0 : -1);
            });

            votes.append(upvoteButton, downvoteButton);

            card.append(author, date, content, votes);
            parent.appendChild(card);

            if (comment.isMine) {
                const actions = create(
                    "div",
                    "discussion-comment-actions"
                );

                const editButton = create(
                    "button",
                    "discussion-edit-button",
                    "Edit"
                );

                const deleteButton = create(
                    "button",
                    "discussion-delete-button",
                    "Delete"
                );

                editButton.type = "button";
                deleteButton.type = "button";

                editButton.addEventListener("click", () => {
                    if (card.querySelector(".discussion-edit-form")) return;

                    const form = document.createElement("form");
                    form.className = "discussion-edit-form";

                    const input = document.createElement("textarea");
                    input.value = comment.content || "";
                    input.maxLength = 3000;
                    input.required = true;

                    const saveButton = document.createElement("button");
                    saveButton.type = "submit";
                    saveButton.textContent = "Save";

                    const cancelButton = document.createElement("button");
                    cancelButton.type = "button";
                    cancelButton.textContent = "Cancel";

                    cancelButton.addEventListener("click", () => {
                        form.remove();
                    });

                    form.append(input, saveButton, cancelButton);
                    card.appendChild(form);

                    form.addEventListener("submit", async (event) => {
                        event.preventDefault();

                        const newContent = input.value.trim();
                        if (!newContent) return;

                        saveButton.disabled = true;

                        try {
                            await api(
                                `/api/comments/${encodeURIComponent(comment.id)}`,
                                {
                                    method: "PATCH",
                                    body: JSON.stringify({
                                        content: newContent
                                    })
                                }
                            );

                            await loadAppDiscussion();
                            toast("Comment updated!", "success");

                        } catch (error) {
                            toast(error.message, "error");
                            saveButton.disabled = false;
                        }
                    });
                });

                deleteButton.addEventListener("click", async () => {
                    if (!confirm("Delete this comment?")) return;

                    deleteButton.disabled = true;

                    try {
                        await api(
                            `/api/comments/${encodeURIComponent(comment.id)}`,
                            {
                                method: "DELETE"
                            }
                        );

                        await loadAppDiscussion();
                        toast("Comment deleted!", "success");

                    } catch (error) {
                        toast(error.message, "error");
                        deleteButton.disabled = false;
                    }
                });

                actions.append(editButton, deleteButton);
                card.appendChild(actions);
            }

            if (currentUser) {
                const replyButton = create(
                    "button",
                    "discussion-reply-button",
                    "Reply"
                );

                replyButton.type = "button";

                replyButton.addEventListener("click", () => {
                    if (card.querySelector(".discussion-reply-form")) return;

                    const form = document.createElement("form");
                    form.className = "discussion-reply-form";

                    const input = document.createElement("textarea");
                    input.placeholder = "Write a reply...";
                    input.maxLength = 3000;
                    input.required = true;

                    const submit = document.createElement("button");
                    submit.type = "submit";
                    submit.textContent = "Post Reply";

                    form.append(input, submit);
                    card.appendChild(form);

                    form.addEventListener("submit", async (event) => {
                        event.preventDefault();

                        const replyContent = input.value.trim();
                        if (!replyContent || !currentDetailApp) return;
                        submit.disabled = true;

                        try {
                            await api(
                                `/api/apps/${encodeURIComponent(currentDetailApp.id)}/comments`,
                                {
                                    method: "POST",
                                    body: JSON.stringify({
                                        content: replyContent,
                                        parentCommentId: comment.id
                                    })
                                }
                            );

                            await loadAppDiscussion();
                            toast("Reply posted!", "success");

                        } catch (error) {
                            toast(error.message, "error");
                            submit.disabled = false;
                        }
                    });
                });

                card.appendChild(replyButton);
            }

            if (comment.replies?.length) {
                const replies = create(
                    "div",
                    "discussion-replies"
                );

                comment.replies.forEach((reply) => {
                    renderComment(reply, replies);
                });

                card.appendChild(replies);
            }
        }

        roots.forEach((comment) => {
            renderComment(comment, list);
        });

    } catch (error) {
        list.replaceChildren(
            create("p", "error-message", error.message)
        );
    }
}

$("#discussionComposer")?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const input = $("#discussionInput");
    const submit = $("#discussionSubmit");
    const content = input?.value.trim();

    if (!content || !currentDetailApp) return;

    submit.disabled = true;

    try {
        await api(
            `/api/apps/${encodeURIComponent(currentDetailApp.id)}/comments`,
            {
                method: "POST",
                body: JSON.stringify({ content })
            }
        );

        input.value = "";
        await loadAppDiscussion();
        toast("Comment posted!", "success");

    } catch (error) {
        toast(error.message, "error");
    } finally {
        submit.disabled = false;
    }
});

$("#discussionLoginButton")?.addEventListener("click", () => {
    window.location.href = `${CONFIG.apiBase}/api/auth/discord`;
});

/* =========================================================
   INITIALIZATION
========================================================= */

updateAccountUI();
checkAccount();

console.log("BotForge experience initialized!");
});
