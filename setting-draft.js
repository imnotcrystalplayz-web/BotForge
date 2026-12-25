
(() => {
    "use strict";

    const STORAGE_KEY = "botforge_settings_v1";
    const API = "https://botforge-api.imnotcrystalplayz.workers.dev";

    const nativeSetItem = Storage.prototype.setItem;

    let originalRaw = localStorage.getItem(STORAGE_KEY);
    let stagedRaw = originalRaw;
    let hasStagedChanges = false;
    let saving = false;

    const touched = new Set();

    const fieldPaths = {
        displayName: "displayName",
        accentColor: "accentColor",
        backgroundColor: "backgroundColor",
        mistEnabled: "mistEnabled",
        mistSpeed: "mistSpeed",
        mistIntensity: "mistIntensity",
        fontSize: "fontSize",
        reduceMotion: "reduceMotion",

        appUpdates: "notifications.appUpdates",
        applicationDecisions: "notifications.applicationDecisions",
        communityAnnouncements: "notifications.communityAnnouncements",
        websiteUpdates: "notifications.websiteUpdates",
        maintenanceAnnouncements: "notifications.maintenanceAnnouncements",
        emailNotifications: "notifications.emailNotifications",
        notificationSounds: "notifications.notificationSounds",

        showOnlineStatus: "visibility.online",
        showJoinedDate: "visibility.joined",
        showPublishedApps: "visibility.published",

        profileVisibility: "profileVisibility",
        landingPage: "landingPage",
        language: "language",
        timezone: "timezone",
        directorySort: "directorySort",
        confirmActions: "confirmActions",
        defaultCategory: "defaultCategory",
        defaultVisibility: "defaultVisibility",
        codeTheme: "codeTheme",
        dashboardLayout: "dashboardLayout"
    };

    function parseSettings(raw) {
        try {
            const parsed = JSON.parse(raw || "{}");
            return parsed && typeof parsed === "object" ? parsed : {};
        } catch {
            return {};
        }
    }

    function setPath(object, path, value) {
        const keys = path.split(".");
        const last = keys.pop();

        let target = object;

        for (const key of keys) {
            if (!target[key] || typeof target[key] !== "object") {
                target[key] = {};
            }

            target = target[key];
        }

        target[last] = value;
    }

    function getPath(object, path, fallback) {
        const value = path.split(".").reduce(
            (current, key) => current?.[key],
            object
        );

        return value === undefined ? fallback : value;
    }

    function getInputValue(input) {
        return input.type === "checkbox"
            ? input.checked
            : input.value;
    }

    function ensureBar() {
        if (document.getElementById("settingsChangeBar")) return;

        const style = document.createElement("style");

        style.textContent = `
            #settingsChangeBar {
                position: fixed;
                z-index: 9999;
                left: 0;
                right: 0;
                bottom: 0;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 16px;
                padding: 15px max(4%, calc((100% - 1250px) / 2));
                background: rgba(9, 13, 27, .96);
                border-top: 1px solid rgba(255,255,255,.13);
                box-shadow: 0 -8px 30px rgba(0,0,0,.25);
                backdrop-filter: blur(16px);
                -webkit-backdrop-filter: blur(16px);
                transform: translateY(110%);
                opacity: 0;
                visibility: hidden;
                transition: transform .22s ease, opacity .22s ease;
            }

            #settingsChangeBar.visible {
                transform: translateY(0);
                opacity: 1;
                visibility: visible;
            }

            #settingsChangeBar .change-bar-label {
                color: #c8d2e5;
                font-size: 13px;
            }

            #settingsChangeBar .change-bar-actions {
                display: flex;
                align-items: center;
                gap: 10px;
            }

            #settingsChangeBar button {
                min-height: 40px;
                padding: 10px 17px;
                border-radius: 8px;
                font-size: 12px;
                font-weight: 700;
                cursor: pointer;
                white-space: nowrap;
            }

            #discardSettingsChanges {
                color: #d5dbea;
                background: rgba(255,255,255,.07);
                border: 1px solid rgba(255,255,255,.15);
            }

            #saveSettingsChanges {
                color: white;
                background: var(--accent, #009dff);
                border: 1px solid transparent;
            }

            #settingsChangeBar button:disabled {
                opacity: .5;
                cursor: not-allowed;
            }

            #settingsChangeStatus {
                color: #ff8585;
                font-size: 11px;
                margin-right: auto;
            }

            body.settings-page {
                padding-bottom: 85px;
            }

            @media (max-width: 600px) {
                #settingsChangeBar {
                    align-items: stretch;
                    flex-direction: column;
                    gap: 9px;
                    padding: 12px 4%;
                }

                #settingsChangeBar .change-bar-actions {
                    width: 100%;
                }

                #settingsChangeBar button {
                    flex: 1;
                }

                #settingsChangeStatus {
                    margin-right: 0;
                }

                body.settings-page {
                    padding-bottom: 125px;
                }
            }
        `;

        document.head.append(style);

        const bar = document.createElement("div");
        bar.id = "settingsChangeBar";
        bar.setAttribute("role", "region");
        bar.setAttribute("aria-label", "Unsaved settings changes");

        bar.innerHTML = `
            <span class="change-bar-label">You have unsaved changes.</span>
            <span id="settingsChangeStatus" role="status"></span>
            <div class="change-bar-actions">
                <button id="discardSettingsChanges" type="button">
                    Discard Changes
                </button>
                <button id="saveSettingsChanges" type="button">
                    Save Changes
                </button>
            </div>
        `;

        document.body.append(bar);

        document.getElementById("discardSettingsChanges")
            .addEventListener("click", discardChanges);

        document.getElementById("saveSettingsChanges")
            .addEventListener("click", saveChanges);
    }

    function getDraftObject() {
        return parseSettings(stagedRaw);
    }

    function syncDraft() {
        const draft = getDraftObject();

        for (const id of touched) {
            const input = document.getElementById(id);
            const path = fieldPaths[id];

            if (!input || !path) continue;

            setPath(draft, path, getInputValue(input));
        }

        stagedRaw = JSON.stringify(draft);

        const original = parseSettings(originalRaw);

        hasStagedChanges =
            JSON.stringify(draft) !== JSON.stringify(original);

        updateBar();
    }

    function updateBar() {
        const bar = document.getElementById("settingsChangeBar");
        if (!bar) return;

        bar.classList.toggle("visible", hasStagedChanges);

        const save = document.getElementById("saveSettingsChanges");
        const discard = document.getElementById("discardSettingsChanges");

        if (save) save.disabled = saving || !hasStagedChanges;
        if (discard) discard.disabled = saving;
    }

    function onSettingChanged(event) {
        const input = event.target;

        if (!(input instanceof HTMLInputElement) &&
            !(input instanceof HTMLSelectElement)) {
            return;
        }

        if (!fieldPaths[input.id]) return;

        touched.add(input.id);

        // Let the existing settings handler update its internal settings object first.
        setTimeout(syncDraft, 0);
    }

    async function api(path, options = {}) {
        const response = await fetch(API + path, {
            ...options,
            credentials: "include",
            headers: {
                Accept: "application/json",
                ...(options.body ? {
                    "Content-Type": "application/json"
                } : {}),
                ...(options.headers || {})
            }
        });

        let data = {};

        try {
            data = await response.json();
        } catch {
            data = {};
        }

        if (!response.ok) {
            throw new Error(
                data.error ||
                data.message ||
                `Request failed (${response.status})`
            );
        }

        return data;
    }

    function profileChanged(draft, original) {
        const profilePaths = [
            "displayName",
            "profileVisibility",
            "visibility.online"
        ];

        return profilePaths.some(path =>
            touched.has(
                path === "visibility.online"
                    ? "showOnlineStatus"
                    : path
            ) &&
            getPath(draft, path, undefined) !==
            getPath(original, path, undefined)
        );
    }

    async function saveProfile(draft, original) {
        const me = await api("/api/auth/me");

        if (!me.authenticated || !me.user) {
            throw new Error("Sign in with Discord to save profile changes.");
        }

        const displayName = touched.has("displayName")
            ? String(draft.displayName || "").trim()
            : (
                me.user.displayName ||
                me.user.globalName ||
                me.user.username ||
                ""
            );

        if (displayName.length < 2) {
            throw new Error("Display name must contain at least 2 characters.");
        }

        const visibility = touched.has("profileVisibility")
            ? draft.profileVisibility
            : (original.profileVisibility || "public");

        const showOnline = touched.has("showOnlineStatus")
            ? Boolean(getPath(draft, "visibility.online", true))
            : Boolean(getPath(original, "visibility.online", true));

        await api("/api/me/profile", {
            method: "PATCH",
            body: JSON.stringify({
                displayName,
                profileVisibility: visibility,
                showOnline
            })
        });
    }

    async function saveChanges() {
        if (saving || !hasStagedChanges) return;

        saving = true;
        updateBar();

        const status = document.getElementById("settingsChangeStatus");
        const save = document.getElementById("saveSettingsChanges");

        if (status) {
            status.textContent = "Saving...";
        }

        try {
            const draft = getDraftObject();
            const original = parseSettings(originalRaw);

            if (profileChanged(draft, original)) {
                await saveProfile(draft, original);
            }

            // Commit the staged preferences only after the profile save succeeds.
            nativeSetItem.call(
                localStorage,
                STORAGE_KEY,
                stagedRaw
            );

            originalRaw = stagedRaw;
            hasStagedChanges = false;
            touched.clear();

            if (status) {
                status.textContent = "";
            }

            updateBar();

            const saveStatus = document.getElementById("saveStatus");

            if (saveStatus) {
                saveStatus.textContent = "Settings saved successfully.";
            }

            const toast = document.querySelector(".toast-container");

            if (typeof window.toast === "function") {
                window.toast("Settings saved.", "success");
            }
        } catch (error) {
            if (status) {
                status.textContent = error.message;
            }

            if (save) save.disabled = false;
        } finally {
            saving = false;
            updateBar();
        }
    }

    function discardChanges() {
        if (saving || !hasStagedChanges) return;

        window.location.reload();
    }

    // Hold settings writes in memory until the user presses Save Changes.
    Storage.prototype.setItem = function(key, value) {
        if (this === localStorage && key === STORAGE_KEY) {
            stagedRaw = String(value);
            hasStagedChanges = true;
            updateBar();
            return;
        }

        return nativeSetItem.call(this, key, value);
    };

    document.addEventListener("DOMContentLoaded", () => {
        ensureBar();

        document.addEventListener("input", onSettingChanged, true);
        document.addEventListener("change", onSettingChanged, true);

        // Capture the saved state after the existing settings code initializes.
        originalRaw = localStorage.getItem(STORAGE_KEY);
        stagedRaw = originalRaw;
        hasStagedChanges = false;

        updateBar();
    });
})();
