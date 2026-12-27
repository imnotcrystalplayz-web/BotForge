/* User settings state, persistence, and appearance controls. */
(function (global) {
  "use strict";
  global.BotForgeModules = global.BotForgeModules || {};
  global.BotForgeModules.initializeSettings = function ({ CONFIG, $, create, setText, toast }) {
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
  dashboardLayout: "comfortable"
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
  dashboardLayout: "dashboardLayout"
};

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
  };
})(window);
