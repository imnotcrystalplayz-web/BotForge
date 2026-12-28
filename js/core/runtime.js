// BotForge shared frontend runtime.
// Loaded as a module before the legacy page controller.

const CONFIG = Object.freeze({
  // Keep API calls on the Pages origin so the session cookie is first-party.
  apiBase: "",
  communityInvite: "",
  ownerId: "1360517033984262148",
  settingsKey: "botforge_settings_v1",
  requestTimeout: 15000,
  searchDelay: 250
});

const $ = (selector, parent = document) => parent.querySelector(selector);

const $$ = (selector, parent = document) =>
  Array.from(parent.querySelectorAll(selector));

const create = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
};

const setText = (selector, value) => {
  const element = $(selector);
  if (element) element.textContent = value ?? "";
};

const show = (element, visible = true) => {
  if (element) element.hidden = !visible;
};

const escapeUrl = (value) => {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
};

const formatDate = (value) => {
  if (!value) return "Unknown date";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown date";

  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric"
  });
};

const formatNumber = (value) =>
  Number(value || 0).toLocaleString();

const getArray = (data, keys = []) => {
  if (Array.isArray(data)) return data;

  for (const key of keys) {
    if (Array.isArray(data?.[key])) return data[key];
  }

  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.items)) return data.items;

  return [];
};

window.BotForgeCore = Object.freeze({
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
});
