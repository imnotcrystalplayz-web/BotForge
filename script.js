
document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    // =====================================================
    // CONFIGURATION
    // =====================================================

    const CONFIG = {
        apiBase: "",
        settingsKey: "botforge_settings_v1",
        loadingMinimum: 7000,
        loadingMaximum: 10000,
        particleLimit: 90,
        gearCount: 24,
        pageSize: 12,
        communityInvite: ""
    };

    const $ = (selector, parent = document) =>
        parent.querySelector(selector);

    const $$ = (selector, parent = document) =>
        [...parent.querySelectorAll(selector)];

    const getElement = id => document.getElementById(id);

    const escapeHTML = value =>
        String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);

    const formatDate = value => {
        if (!value) return "Unknown date";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "Unknown date";
        }

        return date.toLocaleDateString(undefined, {
            year: "numeric",
            month: "short",
            day: "numeric"
        });
    };

    const setText = (id, value) => {
        const element = getElement(id);
        if (element) element.textContent = value ?? "";
    };

    const setVisible = (element, visible) => {
        if (!element) return;
        element.hidden = !visible;
    };

    const normalizeArray = value => {
        if (Array.isArray(value)) return value;
        if (Array.isArray(value?.items)) return value.items;
        if (Array.isArray(value?.results)) return value.results;
        if (Array.isArray(value?.data)) return value.data;
        return [];
    };

    // =====================================================
    // GENERAL
    // =====================================================

    document.body.classList.add("loaded");

    const footer = $("footer");
    const footerYear = getElement("footerYear");

    if (footerYear) {
        footerYear.textContent = new Date().getFullYear();
    } else if (footer) {
        const existingYear = $(".footer-year", footer);

        if (existingYear) {
            existingYear.textContent = new Date().getFullYear();
        }
    }

    // =====================================================
    // TOAST NOTIFICATIONS
    // =====================================================

    function showToast(message, type = "info", duration = 3500) {
        let container = getElement("toastContainer");

        if (!container) {
            container = document.createElement("div");
            container.id = "toastContainer";
            container.className = "toast-container";
            document.body.appendChild(container);
        }

        const toast = document.createElement("div");
        toast.className = `toast toast-${type}`;
        toast.setAttribute("role", "status");
        toast.textContent = message;

        container.appendChild(toast);

        requestAnimationFrame(() => {
            toast.classList.add("show");
        });

        window.setTimeout(() => {
            toast.classList.remove("show");

            window.setTimeout(() => {
                toast.remove();
            }, 300);
        }, duration);
    }

    // =====================================================
    // LOADING SCREEN
    // =====================================================

    const loadingScreen = getElement("loadingScreen");
    const loadingProgress = $(".loading-progress");

    if (loadingScreen) {
        const loadingSound = new Audio("assets/sounds/loading.mp3");
        loadingSound.volume = 0.25;

        loadingSound.play().catch(() => {
            console.log("Loading sound autoplay was blocked.");
        });

        const loadingDuration =
            CONFIG.loadingMinimum +
            Math.random() *
            (CONFIG.loadingMaximum - CONFIG.loadingMinimum);

        if (loadingProgress) {
            loadingProgress.style.animation =
                `loadingProgress ${loadingDuration}ms linear forwards`;
        }

        // -------------------------------------------------
        // GEARS
        // -------------------------------------------------

        const gearContainer = getElement("loadingGears");

        function createGears() {
            if (!gearContainer) return;

            const fragment = document.createDocumentFragment();

            for (let i = 0; i < CONFIG.gearCount; i++) {
                const gear = document.createElement("span");

                gear.className = "loading-gear";
                gear.textContent = "⚙︎";

                const size = 36 + Math.random() * 70;
                const duration = 4 + Math.random() * 12;
                const opacity = 0.07 + Math.random() * 0.17;

                gear.style.left = `${Math.random() * 100}%`;
                gear.style.top = `${Math.random() * 100}%`;

                gear.style.setProperty("--gear-size", `${size}px`);
                gear.style.setProperty("--gear-duration", `${duration}s`);
                gear.style.setProperty("--gear-opacity", opacity);

                gear.style.setProperty(
                    "--gear-direction",
                    Math.random() > 0.5 ? "normal" : "reverse"
                );

                gear.style.transform =
                    `rotate(${Math.random() * 360}deg)`;

                fragment.appendChild(gear);
            }

            gearContainer.appendChild(fragment);
        }

        createGears();

        // -------------------------------------------------
        // PARTICLES
        // -------------------------------------------------

        const particleCanvas = getElement("loadingParticles");

        const ctx = particleCanvas
            ? particleCanvas.getContext("2d", { alpha: true })
            : null;

        let particles = [];
        let particleAnimationFrame = null;
        let lastParticleTime = 0;
        let particleSpawnAccumulator = 0;
        let loadingFinished = false;

        const particleColors = [
            "#ffffff",
            "#ffffff",
            "#8bbaff",
            "#4b91ff",
            "#a477ff"
        ];

        function resizeParticleCanvas() {
            if (!particleCanvas || !ctx) return;

            const pixelRatio = Math.min(
                window.devicePixelRatio || 1,
                1.5
            );

            particleCanvas.width =
                Math.round(window.innerWidth * pixelRatio);

            particleCanvas.height =
                Math.round(window.innerHeight * pixelRatio);

            particleCanvas.style.width =
                `${window.innerWidth}px`;

            particleCanvas.style.height =
                `${window.innerHeight}px`;

            ctx.setTransform(
                pixelRatio,
                0,
                0,
                pixelRatio,
                0,
                0
            );
        }

        resizeParticleCanvas();

        window.addEventListener("resize", resizeParticleCanvas, {
            passive: true
        });

        const loadingIcon = $(".loading-icon");

        function getParticleOrigin() {
            if (!loadingIcon) {
                return {
                    x: window.innerWidth / 2,
                    y: window.innerHeight / 2
                };
            }

            const rect = loadingIcon.getBoundingClientRect();

            return {
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2
            };
        }

        function createParticle(origin) {
            if (particles.length >= CONFIG.particleLimit) return;

            const angle = Math.random() * Math.PI * 2;
            const speed = 35 + Math.random() * 110;

            const size = Math.random() > 0.5
                ? 1.2 + Math.random() * 1.1
                : 2.2 + Math.random() * 1.3;

            const lifetime = 1.2 + Math.random() * 1.8;
            const gravity = 35 + Math.random() * 85;
            const shrinkSpeed = 0.45 + Math.random() * 0.8;
            const fadeSpeed = 0.65 + Math.random() * 1.1;
            const spawnRadius = 12 + Math.random() * 48;

            const color = particleColors[
                Math.floor(Math.random() * particleColors.length)
            ];

            particles.push({
                x: origin.x + Math.cos(angle) * spawnRadius,
                y: origin.y + Math.sin(angle) * spawnRadius,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                gravity,
                size,
                originalSize: size,
                lifetime,
                age: 0,
                shrinkSpeed,
                fadeSpeed,
                alpha: 1,
                color
            });
        }

        function clearParticles() {
            if (!ctx || !particleCanvas) return;

            ctx.clearRect(
                0,
                0,
                window.innerWidth,
                window.innerHeight
            );
        }

        function animateParticles(timestamp) {
            if (
                !ctx ||
                !particleCanvas ||
                loadingFinished ||
                !loadingScreen.isConnected
            ) {
                particleAnimationFrame = null;
                return;
            }

            if (
                loadingScreen.classList.contains("hidden") ||
                document.hidden
            ) {
                particleAnimationFrame = null;
                lastParticleTime = 0;
                return;
            }

            if (!lastParticleTime) {
                lastParticleTime = timestamp;
            }

            let deltaTime =
                (timestamp - lastParticleTime) / 1000;

            deltaTime = Math.min(deltaTime, 0.04);
            lastParticleTime = timestamp;

            clearParticles();

            particleSpawnAccumulator += deltaTime;

            if (particleSpawnAccumulator >= 0.075) {
                particleSpawnAccumulator = 0;

                const origin = getParticleOrigin();
                const amount = 1 + Math.floor(Math.random() * 2);

                for (let i = 0; i < amount; i++) {
                    createParticle(origin);
                }
            }

            for (let i = particles.length - 1; i >= 0; i--) {
                const particle = particles[i];

                particle.age += deltaTime;
                particle.vy += particle.gravity * deltaTime;
                particle.x += particle.vx * deltaTime;
                particle.y += particle.vy * deltaTime;

                const lifeProgress =
                    particle.age / particle.lifetime;

                particle.size = Math.max(
                    0,
                    particle.originalSize *
                    (1 - particle.shrinkSpeed * lifeProgress)
                );

                particle.alpha = Math.max(
                    0,
                    1 - lifeProgress * particle.fadeSpeed
                );

                if (
                    particle.age >= particle.lifetime ||
                    particle.size <= 0.1 ||
                    particle.alpha <= 0
                ) {
                    particles.splice(i, 1);
                    continue;
                }

                ctx.globalAlpha = particle.alpha;
                ctx.fillStyle = particle.color;

                ctx.beginPath();
                ctx.arc(
                    particle.x,
                    particle.y,
                    particle.size,
                    0,
                    Math.PI * 2
                );
                ctx.fill();
            }

            ctx.globalAlpha = 1;

            particleAnimationFrame =
                requestAnimationFrame(animateParticles);
        }

        function startParticleAnimation() {
            if (
                !ctx ||
                !particleCanvas ||
                loadingFinished ||
                document.hidden ||
                particleAnimationFrame !== null
            ) {
                return;
            }

            lastParticleTime = 0;

            particleAnimationFrame =
                requestAnimationFrame(animateParticles);
        }

        function stopParticleAnimation() {
            if (particleAnimationFrame !== null) {
                cancelAnimationFrame(particleAnimationFrame);
                particleAnimationFrame = null;
            }

            lastParticleTime = 0;
            clearParticles();
        }

        if (ctx) {
            startParticleAnimation();
        }

        document.addEventListener("visibilitychange", () => {
            if (document.hidden) {
                stopParticleAnimation();
            } else if (
                !loadingFinished &&
                !loadingScreen.classList.contains("hidden")
            ) {
                startParticleAnimation();
            }
        });

        // -------------------------------------------------
        // FINISH LOADING
        // -------------------------------------------------

        window.setTimeout(() => {
            loadingFinished = true;

            loadingScreen.classList.add("hidden");

            stopParticleAnimation();
            particles = [];

            if (gearContainer) {
                gearContainer.replaceChildren();
            }

            window.setTimeout(() => {
                loadingScreen.remove();
            }, 850);
        }, loadingDuration);
    }

    // =====================================================
    // SMOOTH SCROLLING
    // =====================================================

    document.addEventListener("click", event => {
        const link = event.target.closest('a[href^="#"]');

        if (!link) return;

        const href = link.getAttribute("href");

        if (!href || href === "#") return;

        let target;

        try {
            target = document.querySelector(href);
        } catch {
            return;
        }

        if (!target) return;

        event.preventDefault();

        target.scrollIntoView({
            behavior: settings?.reduceMotion ? "auto" : "smooth",
            block: "start"
        });
    });

    // =====================================================
    // BUTTON FEEDBACK
    // =====================================================

    document.addEventListener("click", event => {
        const button = event.target.closest(".buttons a");

        if (!button) return;

        button.classList.add("clicked");

        window.setTimeout(() => {
            button.classList.remove("clicked");
        }, 250);
    });

    // =====================================================
    // BACKGROUND MUSIC
    // =====================================================

    const soundTracks = [
        {
            name: "Intro",
            audio: new Audio("assets/sounds/intro-loop.mp3"),
            volume: 1
        },
        {
            name: "Loading",
            audio: new Audio("assets/sounds/loading.mp3"),
            volume: 0.1
        }
    ];

    soundTracks.forEach(track => {
        track.audio.loop = true;
        track.audio.volume = track.volume;
    });

    let selectedTrack = 0;
    let soundEnabled = false;

    const soundToggle = getElement("soundToggle");
    const soundSwitch = getElement("soundSwitch");

    function updateSoundButtons() {
        if (soundToggle) {
            soundToggle.textContent = soundEnabled
                ? "Sound: ON"
                : "Sound: OFF";
        }

        if (soundSwitch) {
            soundSwitch.textContent =
                `Switch Sound: ${soundTracks[selectedTrack].name}`;
        }
    }

    if (soundToggle) {
        soundToggle.addEventListener("click", async () => {
            const currentAudio =
                soundTracks[selectedTrack].audio;

            if (!soundEnabled) {
                try {
                    await currentAudio.play();
                    soundEnabled = true;
                } catch (error) {
                    console.error("Could not play background music:", error);
                    showToast("Audio could not be played.", "error");
                }
            } else {
                currentAudio.pause();
                currentAudio.currentTime = 0;
                soundEnabled = false;
            }

            updateSoundButtons();
        });
    }

    if (soundSwitch) {
        soundSwitch.addEventListener("click", async () => {
            const wasPlaying = soundEnabled;

            if (wasPlaying) {
                const oldAudio =
                    soundTracks[selectedTrack].audio;

                oldAudio.pause();
                oldAudio.currentTime = 0;
            }

            selectedTrack =
                (selectedTrack + 1) % soundTracks.length;

            if (wasPlaying) {
                try {
                    await soundTracks[selectedTrack].audio.play();
                } catch (error) {
                    soundEnabled = false;
                    console.error("Could not switch background music:", error);
                }
            }

            updateSoundButtons();
        });
    }

    updateSoundButtons();

    // =====================================================
    // SETTINGS
    // =====================================================

    const SETTINGS_KEY = CONFIG.settingsKey;

    const defaultSettings = {
        displayName: "",
        accentColor: "#009dff",
        backgroundColor: "#080b16",
        mistEnabled: true,
        mistSpeed: "slow",
        mistIntensity: "medium",
        fontSize: "medium",
        reduceMotion: false,
        appUpdates: true,
        applicationDecisions: true,
        communityAnnouncements: true,
        websiteUpdates: true,
        maintenanceAnnouncements: true,
        emailNotifications: true,
        notificationSounds: true,
        showOnlineStatus: true,
        showJoinedDate: true,
        showPublishedApps: true,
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

    function loadSettings() {
        try {
            const saved = localStorage.getItem(SETTINGS_KEY);

            if (!saved) {
                return { ...defaultSettings };
            }

            const loaded = {
                ...defaultSettings,
                ...JSON.parse(saved)
            };

            delete loaded.theme;

            if (!allowedAccents.includes(loaded.accentColor)) {
                loaded.accentColor = defaultSettings.accentColor;
            }

            if (!allowedBackgrounds.includes(loaded.backgroundColor)) {
                loaded.backgroundColor = defaultSettings.backgroundColor;
            }

            loaded.codeTheme = "dark";

            return loaded;
        } catch (error) {
            console.error("Could not load BotForge settings:", error);
            return { ...defaultSettings };
        }
    }

    let settings = loadSettings();

    function saveSettings() {
        try {
            localStorage.setItem(
                SETTINGS_KEY,
                JSON.stringify(settings)
            );

            setText("saveStatus", "All changes saved.");
        } catch (error) {
            console.error("Could not save BotForge settings:", error);
            setText("saveStatus", "Could not save preferences.");
        }
    }

    function applyAppearance() {
        const root = document.documentElement;
        const body = document.body;

        body.classList.remove("bright-mode");

        body.classList.toggle(
            "mist-disabled",
            !settings.mistEnabled
        );

        body.classList.toggle(
            "reduce-motion",
            settings.reduceMotion
        );

        root.style.setProperty("--accent", settings.accentColor);
        root.style.setProperty("--accent-color", settings.accentColor);
        root.style.setProperty("--background", settings.backgroundColor);
        root.style.setProperty("--background-color", settings.backgroundColor);

        const flowColours = {
            "#009dff": ["#8055ff", "#e044a7"],
            "#8055ff": ["#009dff", "#e044a7"],
            "#e044a7": ["#8055ff", "#ff4d6d"],
            "#ff4d6d": ["#e044a7", "#8055ff"],
            "#13b8a6": ["#009dff", "#8055ff"],
            "#f59e0b": ["#ff4d6d", "#8055ff"]
        };

        const selectedFlow =
            flowColours[settings.accentColor] ||
            flowColours["#009dff"];

        root.style.setProperty("--flow-secondary", selectedFlow[0]);
        root.style.setProperty("--flow-tertiary", selectedFlow[1]);

        const intensityValues = {
            subtle: 0.22,
            medium: 0.38,
            strong: 0.55
        };

        root.style.setProperty(
            "--mist-opacity",
            intensityValues[settings.mistIntensity] ?? 0.38
        );

        const speedValues = {
            slow: "32s",
            normal: "20s",
            fast: "11s"
        };

        root.style.setProperty(
            "--mist-speed",
            speedValues[settings.mistSpeed] ?? "32s"
        );

        const fontValues = {
            small: 0.9,
            medium: 1,
            large: 1.12
        };

        root.style.setProperty(
            "--font-scale",
            fontValues[settings.fontSize] ?? 1
        );

        root.dataset.mist = String(settings.mistEnabled);
        root.dataset.flowSpeed = settings.mistSpeed;
        root.dataset.fontSize = settings.fontSize;
        root.dataset.reduceMotion = String(settings.reduceMotion);
    }

    function populateSettings() {
        Object.entries(settings).forEach(([key, value]) => {
            const element = getElement(key);

            if (!element) return;

            if (element.type === "checkbox") {
                element.checked = Boolean(value);
            } else {
                element.value = value;
            }
        });

        applyAppearance();
    }

    function connectSettingsInputs() {
        Object.keys(defaultSettings).forEach(key => {
            const element = getElement(key);

            if (!element) return;

            const eventName =
                element.type === "checkbox" ? "change" : "input";

            element.addEventListener(eventName, () => {
                let value = element.type === "checkbox"
                    ? element.checked
                    : element.value;

                if (
                    key === "accentColor" &&
                    !allowedAccents.includes(value)
                ) {
                    value = defaultSettings.accentColor;
                    element.value = value;
                }

                if (
                    key === "backgroundColor" &&
                    !allowedBackgrounds.includes(value)
                ) {
                    value = defaultSettings.backgroundColor;
                    element.value = value;
                }

                if (key === "codeTheme") {
                    value = "dark";
                    element.value = "dark";
                }

                settings[key] = value;

                const appearanceKeys = [
                    "accentColor",
                    "backgroundColor",
                    "mistEnabled",
                    "mistSpeed",
                    "mistIntensity",
                    "fontSize",
                    "reduceMotion"
                ];

                if (appearanceKeys.includes(key)) {
                    applyAppearance();
                }

                saveSettings();
            });
        });
    }

    populateSettings();
    connectSettingsInputs();

    // =====================================================
    // RESET APPEARANCE
    // =====================================================

    const resetAppearance = getElement("resetAppearance");

    if (resetAppearance) {
        resetAppearance.addEventListener("click", () => {
            const appearanceKeys = [
                "accentColor",
                "backgroundColor",
                "mistEnabled",
                "mistSpeed",
                "mistIntensity",
                "fontSize",
                "reduceMotion"
            ];

            appearanceKeys.forEach(key => {
                settings[key] = defaultSettings[key];
            });

            populateSettings();
            saveSettings();
        });
    }

    // =====================================================
    // RESET ALL SETTINGS
    // =====================================================

    const resetAllSettings = getElement("resetAllSettings");

    if (resetAllSettings) {
        resetAllSettings.addEventListener("click", () => {
            if (!confirm("Reset all BotForge settings to their defaults?")) {
                return;
            }

            settings = { ...defaultSettings };

            populateSettings();
            saveSettings();
        });
    }

    // =====================================================
    // SETTINGS SIDEBAR NAVIGATION
    // =====================================================

    const settingsLinks = $$(".settings-nav");
    const settingsSections = $$(".settings-section");

    if (
        settingsLinks.length &&
        settingsSections.length &&
        "IntersectionObserver" in window
    ) {
        const observer = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;

                settingsLinks.forEach(link => {
                    link.classList.toggle(
                        "active",
                        link.getAttribute("href") === `#${entry.target.id}`
                    );
                });
            });
        }, {
            rootMargin: "-20% 0px -65% 0px"
        });

        settingsSections.forEach(section => {
            observer.observe(section);
        });
    }

    // =====================================================
    // API HELPER
    // =====================================================

    async function apiRequest(path, options = {}) {
        const url = `${CONFIG.apiBase}${path}`;

        const headers = new Headers(options.headers || {});

        if (
            options.body &&
            !(options.body instanceof FormData) &&
            !headers.has("Content-Type")
        ) {
            headers.set("Content-Type", "application/json");
        }

        headers.set("Accept", "application/json");

        let response;

        try {
            response = await fetch(url, {
                ...options,
                headers,
                credentials: "include"
            });
        } catch (error) {
            throw new Error(
                "Could not connect to BotForge. Please check your connection."
            );
        }

        const contentType =
            response.headers.get("content-type") || "";

        let data = {};

        if (contentType.includes("application/json")) {
            data = await response.json().catch(() => ({}));
        } else {
            const text = await response.text().catch(() => "");
            data = { message: text };
        }

        if (!response.ok) {
            const message =
                data?.error ||
                data?.message ||
                `Request failed (${response.status}).`;

            const error = new Error(message);
            error.status = response.status;
            error.data = data;

            throw error;
        }

        return data;
    }

    // =====================================================
    // APP DIRECTORY
    // =====================================================

    const appDirectory = getElement("appDirectory");
    const appSearch = getElement("appSearch");
    const appSort = getElement("appSort");

    const categoryButtons = $$(".category-filter");

    let directoryState = {
        search: "",
        category: "all",
        sort: settings.directorySort || "newest",
        page: 1,
        totalPages: 1,
        loading: false
    };

    let directoryRequestNumber = 0;

    function getAppCategory(app) {
        return String(
            app.category ||
            app.type ||
            "other"
        ).toLowerCase();
    }

    function getAppName(app) {
        return app.name || app.appName || app.title || "Unnamed APP";
    }

    function getAppDescription(app) {
        return app.description || app.summary || "No description provided.";
    }

    function getAppDeveloper(app) {
        return (
            app.developer?.displayName ||
            app.developer?.username ||
            app.owner?.displayName ||
            app.owner?.username ||
            app.developerName ||
            app.ownerName ||
            "Unknown developer"
        );
    }

    function getAppInvite(app) {
        return app.inviteUrl || app.invite || app.url || "";
    }

    function getAppCost(app) {
        const cost = String(app.cost || app.price || "Free");

        return cost.toLowerCase() === "free"
            ? "Free"
            : cost;
    }

    function createAppCard(app) {
        const card = document.createElement("article");
        card.className = "app-card";

        const name = getAppName(app);
        const category = getAppCategory(app);
        const description = getAppDescription(app);
        const developer = getAppDeveloper(app);
        const cost = getAppCost(app);
        const invite = getAppInvite(app);

        const header = document.createElement("div");
        header.className = "app-card-header";

        const icon = document.createElement("div");
        icon.className = "app-icon";
        icon.textContent = name.slice(0, 1).toUpperCase();

        const titleArea = document.createElement("div");
        titleArea.className = "app-title-area";

        const title = document.createElement("h3");
        title.textContent = name;

        const categoryLabel = document.createElement("span");
        categoryLabel.className = "app-category";
        categoryLabel.textContent = category;

        titleArea.append(title, categoryLabel);
        header.append(icon, titleArea);

        const descriptionElement = document.createElement("p");
        descriptionElement.className = "app-description";
        descriptionElement.textContent = description;

        const developerElement = document.createElement("p");
        developerElement.className = "app-developer";
        developerElement.textContent = `By ${developer}`;

        const costElement = document.createElement("span");
        costElement.className = "app-cost";
        costElement.textContent = cost;

        const actions = document.createElement("div");
        actions.className = "app-card-actions";

        const detailsButton = document.createElement("button");
        detailsButton.type = "button";
        detailsButton.className = "secondary-button";
        detailsButton.textContent = "Details";

        detailsButton.addEventListener("click", () => {
            showAppDetails(app);
        });

        actions.append(detailsButton);

        if (invite && isValidDiscordInvite(invite)) {
            const inviteLink = document.createElement("a");

            inviteLink.href = invite;
            inviteLink.target = "_blank";
            inviteLink.rel = "noopener noreferrer";
            inviteLink.className = "primary-button";
            inviteLink.textContent = "Invite APP";

            actions.append(inviteLink);
        }

        card.append(
            header,
            descriptionElement,
            developerElement,
            costElement,
            actions
        );

        return card;
    }

    function isValidDiscordInvite(value) {
        try {
            const url = new URL(value);

            return (
                url.protocol === "https:" &&
                (
                    url.hostname === "discord.gg" ||
                    url.hostname === "discord.com" ||
                    url.hostname === "www.discord.com"
                )
            );
        } catch {
            return false;
        }
    }

    function showDirectoryState(type, message) {
        const loading = getElement("directoryLoading");
        const empty = getElement("directoryEmpty");
        const error = getElement("directoryError");

        setVisible(loading, type === "loading");
        setVisible(empty, type === "empty");
        setVisible(error, type === "error");

        if (type === "empty" && empty) {
            empty.textContent = message || "No APPs found.";
        }

        if (type === "error" && error) {
            const messageElement = $(".directory-error-message", error);

            if (messageElement) {
                messageElement.textContent = message;
            } else {
                error.textContent = message;
            }
        }
    }

    function updateDirectoryCount(count) {
        setText("appResultsCount", `${count} APP${count === 1 ? "" : "s"}`);
    }

    function updatePagination(page, totalPages) {
        directoryState.page = page;
        directoryState.totalPages = Math.max(1, totalPages || 1);

        const pagination = getElement("appPagination");

        if (!pagination) return;

        pagination.replaceChildren();

        if (directoryState.totalPages <= 1) {
            pagination.hidden = true;
            return;
        }

        pagination.hidden = false;

        const previous = document.createElement("button");
        previous.type = "button";
        previous.textContent = "Previous";
        previous.disabled = page <= 1;

        previous.addEventListener("click", () => {
            loadApps(page - 1);
        });

        const pageLabel = document.createElement("span");
        pageLabel.textContent =
            `Page ${page} of ${directoryState.totalPages}`;

        const next = document.createElement("button");
        next.type = "button";
        next.textContent = "Next";
        next.disabled = page >= directoryState.totalPages;

        next.addEventListener("click", () => {
            loadApps(page + 1);
        });

        pagination.append(previous, pageLabel, next);
    }

    async function loadApps(page = 1) {
        if (!appDirectory) return;

        const requestNumber = ++directoryRequestNumber;

        directoryState.loading = true;
        showDirectoryState("loading");

        appDirectory.replaceChildren();

        const params = new URLSearchParams({
            search: directoryState.search,
            category: directoryState.category,
            sort: directoryState.sort,
            page: String(page),
            limit: String(CONFIG.pageSize)
        });

        try {
            const response = await apiRequest(
                `/api/apps?${params.toString()}`
            );

            if (requestNumber !== directoryRequestNumber) return;

            const apps = normalizeArray(response.apps ?? response);

            const total = Number(
                response.total ??
                response.pagination?.total ??
                apps.length
            );

            const totalPages = Number(
                response.totalPages ??
                response.pagination?.totalPages ??
                Math.max(1, Math.ceil(total / CONFIG.pageSize))
            );

            if (!apps.length) {
                showDirectoryState("empty", "No APPs found. Try another search.");
                updateDirectoryCount(0);
                updatePagination(1, 1);
                return;
            }

            const fragment = document.createDocumentFragment();

            apps.forEach(app => {
                fragment.appendChild(createAppCard(app));
            });

            appDirectory.appendChild(fragment);

            showDirectoryState("none");
            updateDirectoryCount(total);
            updatePagination(page, totalPages);

        } catch (error) {
            if (requestNumber !== directoryRequestNumber) return;

            console.error("Could not load APP directory:", error);

            showDirectoryState(
                "error",
                error.message || "Could not load the APP directory."
            );

            updateDirectoryCount(0);
            updatePagination(1, 1);

        } finally {
            if (requestNumber === directoryRequestNumber) {
                directoryState.loading = false;
            }
        }
    }

    // =====================================================
    // APP DETAILS
    // =====================================================

    function showAppDetails(app) {
        let overlay = getElement("appDetailsOverlay");

        if (!overlay) {
            overlay = document.createElement("div");
            overlay.id = "appDetailsOverlay";
            overlay.className = "app-details-overlay";

            overlay.innerHTML = `
                <div class="app-details-modal" role="dialog"
                     aria-modal="true" aria-labelledby="appDetailsTitle">
                    <button type="button" class="modal-close"
                            aria-label="Close details">×</button>
                    <div class="app-details-content"></div>
                </div>
            `;

            document.body.appendChild(overlay);

            $(".modal-close", overlay).addEventListener("click", () => {
                overlay.remove();
            });

            overlay.addEventListener("click", event => {
                if (event.target === overlay) {
                    overlay.remove();
                }
            });
        }

        const content = $(".app-details-content", overlay);

        const name = getAppName(app);
        const invite = getAppInvite(app);

        content.replaceChildren();

        const title = document.createElement("h2");
        title.id = "appDetailsTitle";
        title.textContent = name;

        const category = document.createElement("p");
        category.textContent = `Category: ${getAppCategory(app)}`;

        const description = document.createElement("p");
        description.textContent = getAppDescription(app);

        const developer = document.createElement("p");
        developer.textContent = `Developer: ${getAppDeveloper(app)}`;

        const cost = document.createElement("p");
        cost.textContent = `Cost: ${getAppCost(app)}`;

        const created = document.createElement("p");
        created.textContent = `Published: ${formatDate(app.createdAt || app.created_at)}`;

        content.append(
            title,
            category,
            description,
            developer,
            cost,
            created
        );

        if (invite && isValidDiscordInvite(invite)) {
            const link = document.createElement("a");

            link.href = invite;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.className = "primary-button";
            link.textContent = "Open Discord Invite";

            content.appendChild(link);
        }

        overlay.hidden = false;
    }

    if (appSearch) {
        let searchTimer;

        appSearch.addEventListener("input", () => {
            window.clearTimeout(searchTimer);

            searchTimer = window.setTimeout(() => {
                directoryState.search = appSearch.value.trim();
                loadApps(1);
            }, 300);
        });
    }

    if (appSort) {
        appSort.value = directoryState.sort;

        appSort.addEventListener("change", () => {
            directoryState.sort = appSort.value;
            loadApps(1);
        });
    }

    categoryButtons.forEach(button => {
        button.addEventListener("click", () => {
            categoryButtons.forEach(item => {
                item.classList.remove("active");
                item.setAttribute("aria-pressed", "false");
            });

            button.classList.add("active");
            button.setAttribute("aria-pressed", "true");

            directoryState.category =
                button.dataset.category || "all";

            loadApps(1);
        });
    });

    const retryDirectory = getElement("retryDirectory");

    if (retryDirectory) {
        retryDirectory.addEventListener("click", () => {
            loadApps(directoryState.page);
        });
    }

    // =====================================================
    // ACCOUNT / DISCORD AUTHENTICATION
    // =====================================================

    let currentUser = null;

    const loginButton = getElement("loginButton");
    const logoutButton = getElement("logoutButton");
    const accountMenu = getElement("accountMenu");
    const accountButton = getElement("accountButton");

    function getUserRole(user) {
        return String(
            user?.role ||
            user?.permissions?.role ||
            "USER"
        ).toUpperCase();
    }

    function updateAccountUI(user) {
        currentUser = user || null;

        const loggedIn = Boolean(user);

        setVisible(loginButton, !loggedIn);
        setVisible(accountButton, loggedIn);
        setVisible(accountMenu, loggedIn);

        if (!loggedIn) {
            setText("accountName", "Account");
            setText("dashboardDisplayName", "Guest");
            setText("dashboardRole", "Guest");
            return;
        }

        const displayName =
            user.displayName ||
            user.display_name ||
            user.global_name ||
            user.username ||
            "BotForge User";

        setText("accountName", displayName);
        setText("dashboardDisplayName", displayName);
        setText("dashboardRole", getUserRole(user));

        const avatar = getElement("dashboardAvatar");

        if (avatar) {
            if (user.avatarUrl || user.avatar_url || user.avatar) {
                const avatarURL =
                    user.avatarUrl ||
                    user.avatar_url ||
                    user.avatar;

                if (/^https:\/\/[^\s]+$/i.test(avatarURL)) {
                    avatar.src = avatarURL;
                    avatar.hidden = false;
                }
            } else {
                avatar.removeAttribute("src");
            }
        }

        const role = getUserRole(user);

        setVisible(
            getElement("staffDashboardTab"),
            ["OWNER", "MOD", "ADMIN"].includes(role)
        );

        setVisible(
            getElement("ownerControls"),
            role === "OWNER"
        );
    }

    async function checkAuthentication() {
        try {
            const response = await apiRequest("/api/auth/me");

            const user =
                response.user ||
                response.data?.user ||
                null;

            updateAccountUI(user);

            if (user) {
                await loadDashboard();
            }

            return user;

        } catch (error) {
            if (error.status !== 401) {
                console.warn("Authentication check failed:", error.message);
            }

            updateAccountUI(null);
            return null;
        }
    }

    if (loginButton) {
        loginButton.addEventListener("click", () => {
            window.location.href =
                `${CONFIG.apiBase}/api/auth/discord`;
        });
    }

    if (logoutButton) {
        logoutButton.addEventListener("click", async () => {
            try {
                await apiRequest("/api/auth/logout", {
                    method: "POST"
                });

                updateAccountUI(null);

                if (getElement("dashboard")) {
                    getElement("dashboard").hidden = true;
                }

                showToast("You have been logged out.", "success");

            } catch (error) {
                showToast(error.message, "error");
            }
        });
    }

    if (accountButton && accountMenu) {
        accountButton.addEventListener("click", () => {
            accountMenu.hidden = !accountMenu.hidden;
        });

        document.addEventListener("click", event => {
            if (
                !accountMenu.contains(event.target) &&
                !accountButton.contains(event.target)
            ) {
                accountMenu.hidden = true;
            }
        });
    }

    // =====================================================
    // PUBLISH APP
    // =====================================================

    const publishForm = getElement("publishForm");
    const submitAppButton = getElement("submitAppButton");

    function setPublishStatus(message, type = "info") {
        const status = getElement("publishStatus");

        if (!status) return;

        status.textContent = message;
        status.className = `form-status ${type}`;
        status.hidden = !message;
    }

    if (publishForm) {
        publishForm.addEventListener("submit", async event => {
            event.preventDefault();

            if (!currentUser) {
                showToast("Please log in with Discord before publishing.", "error");
                return;
            }

            const name = getElement("appName")?.value.trim();
            const inviteUrl = getElement("appInvite")?.value.trim();
            const description = getElement("appDescription")?.value.trim();
            const category = getElement("appCategory")?.value;
            const cost = getElement("appCost")?.value;

            const acknowledgement =
                getElement("publishAcknowledgement");

            if (!name || !inviteUrl || !category || !cost) {
                setPublishStatus("Please complete all required fields.", "error");
                return;
            }

            if (!isValidDiscordInvite(inviteUrl)) {
                setPublishStatus(
                    "Please enter a valid Discord invite URL.",
                    "error"
                );
                return;
            }

            if (acknowledgement && !acknowledgement.checked) {
                setPublishStatus(
                    "Please acknowledge the publishing conditions.",
                    "error"
                );
                return;
            }

            const originalText = submitAppButton?.textContent;

            if (submitAppButton) {
                submitAppButton.disabled = true;
                submitAppButton.textContent = "Submitting...";
            }

            setPublishStatus("Sending your APP submission...", "info");

            try {
                await apiRequest("/api/apps/submissions", {
                    method: "POST",
                    body: JSON.stringify({
                        name,
                        inviteUrl,
                        description,
                        category,
                        cost
                    })
                });

                publishForm.reset();

                setPublishStatus(
                    "Your APP has been submitted for review!",
                    "success"
                );

                showToast("APP submission received!", "success");

                await loadUserSubmissions();

            } catch (error) {
                setPublishStatus(error.message, "error");
            } finally {
                if (submitAppButton) {
                    submitAppButton.disabled = false;
                    submitAppButton.textContent =
                        originalText || "Submit APP";
                }
            }
        });
    }

    // =====================================================
    // DASHBOARD NAVIGATION
    // =====================================================

    const dashboard = getElement("dashboard");
    const dashboardTabs = $$(".dashboard-tab");
    const dashboardPanels = $$(".dashboard-panel");

    function activateDashboardTab(tabName) {
        dashboardTabs.forEach(tab => {
            const active = tab.dataset.tab === tabName;

            tab.classList.toggle("active", active);
            tab.setAttribute("aria-selected", String(active));
        });

        dashboardPanels.forEach(panel => {
            const active = panel.dataset.panel === tabName;
            panel.hidden = !active;
        });

        if (tabName === "submissions") {
            loadUserSubmissions();
        }

        if (tabName === "notifications") {
            loadNotifications();
        }

        if (tabName === "staff") {
            loadStaffDashboard();
        }
    }

    dashboardTabs.forEach(tab => {
        tab.addEventListener("click", () => {
            activateDashboardTab(tab.dataset.tab);
        });
    });

    // =====================================================
    // USER DASHBOARD
    // =====================================================

    async function loadDashboard() {
        if (!currentUser || !dashboard) return;

        dashboard.hidden = false;

        try {
            const response = await apiRequest("/api/me/dashboard");

            const data = response.dashboard || response.data || response;

            setText(
                "dashboardPublishedApps",
                data.publishedApps ?? data.stats?.publishedApps ?? 0
            );

            setText(
                "dashboardSubmissions",
                data.submissions ?? data.stats?.submissions ?? 0
            );

            setText(
                "dashboardNotifications",
                data.unreadNotifications ??
                data.stats?.unreadNotifications ??
                0
            );

            const joinedDate =
                data.joinedAt ||
                data.joined_at ||
                currentUser.createdAt;

            setText("dashboardJoinedDate", formatDate(joinedDate));

        } catch (error) {
            console.warn("Could not load dashboard:", error.message);
        }
    }

    // =====================================================
    // USER SUBMISSIONS
    // =====================================================

    async function loadUserSubmissions() {
        const container = getElement("userSubmissions");

        if (!container || !currentUser) return;

        container.replaceChildren();

        const loading = document.createElement("p");
        loading.textContent = "Loading your submissions...";
        container.appendChild(loading);

        try {
            const response = await apiRequest("/api/me/submissions");

            const submissions = normalizeArray(
                response.submissions ?? response
            );

            container.replaceChildren();

            if (!submissions.length) {
                const empty = document.createElement("p");
                empty.textContent = "You haven't submitted any APPs yet.";
                container.appendChild(empty);
                return;
            }

            submissions.forEach(submission => {
                const card = document.createElement("article");
                card.className = "submission-card";

                const title = document.createElement("h3");
                title.textContent =
                    submission.name ||
                    submission.appName ||
                    "Unnamed APP";

                const status = document.createElement("span");
                status.className =
                    `submission-status ${String(
                        submission.status || "pending"
                    ).toLowerCase()}`;

                status.textContent =
                    String(submission.status || "Pending").toUpperCase();

                const date = document.createElement("p");
                date.textContent =
                    `Submitted: ${formatDate(
                        submission.createdAt || submission.created_at
                    )}`;

                const description = document.createElement("p");
                description.textContent =
                    submission.reviewNote ||
                    submission.review_note ||
                    submission.message ||
                    "No review message.";

                card.append(title, status, date, description);
                container.appendChild(card);
            });

        } catch (error) {
            container.replaceChildren();

            const message = document.createElement("p");
            message.textContent = error.message;

            container.appendChild(message);
        }
    }

    // =====================================================
    // NOTIFICATIONS
    // =====================================================

    async function loadNotifications() {
        const container = getElement("userNotifications");

        if (!container || !currentUser) return;

        container.replaceChildren();

        const loading = document.createElement("p");
        loading.textContent = "Loading notifications...";
        container.appendChild(loading);

        try {
            const response = await apiRequest("/api/me/notifications");

            const notifications = normalizeArray(
                response.notifications ?? response
            );

            container.replaceChildren();

            if (!notifications.length) {
                const empty = document.createElement("p");
                empty.textContent = "You're all caught up!";
                container.appendChild(empty);
                return;
            }

            notifications.forEach(notification => {
                const card = document.createElement("article");
                card.className = "notification-card";

                if (!notification.read) {
                    card.classList.add("unread");
                }

                const title = document.createElement("h3");
                title.textContent =
                    notification.title || "Notification";

                const message = document.createElement("p");
                message.textContent =
                    notification.message || notification.body || "";

                const date = document.createElement("small");
                date.textContent = formatDate(
                    notification.createdAt || notification.created_at
                );

                card.append(title, message, date);

                if (!notification.read && notification.id) {
                    const readButton = document.createElement("button");

                    readButton.type = "button";
                    readButton.textContent = "Mark as read";

                    readButton.addEventListener("click", async () => {
                        try {
                            await apiRequest(
                                `/api/me/notifications/${encodeURIComponent(
                                    notification.id
                                )}/read`,
                                { method: "POST" }
                            );

                            card.classList.remove("unread");
                            readButton.remove();

                        } catch (error) {
                            showToast(error.message, "error");
                        }
                    });

                    card.appendChild(readButton);
                }

                container.appendChild(card);
            });

        } catch (error) {
            container.replaceChildren();

            const message = document.createElement("p");
            message.textContent = error.message;

            container.appendChild(message);
        }
    }

    // =====================================================
    // PROFILE SETTINGS
    // =====================================================

    const profileForm = getElement("profileForm");

    if (profileForm) {
        profileForm.addEventListener("submit", async event => {
            event.preventDefault();

            if (!currentUser) {
                showToast("Please log in first.", "error");
                return;
            }

            const displayName =
                getElement("profileDisplayName")?.value.trim();

            if (!displayName) {
                showToast("Please enter a display name.", "error");
                return;
            }

            try {
                const response = await apiRequest("/api/me/profile", {
                    method: "PATCH",
                    body: JSON.stringify({ displayName })
                });

                const updatedUser =
                    response.user ||
                    response.data?.user ||
                    { ...currentUser, displayName };

                updateAccountUI(updatedUser);

                showToast("Profile updated!", "success");

            } catch (error) {
                showToast(error.message, "error");
            }
        });
    }

    // =====================================================
    // STAFF DASHBOARD
    // =====================================================

    const staffSubmissionList = getElement("staffSubmissionList");
    const staffHistory = getElement("staffHistory");
    const staffMembers = getElement("staffMembers");

    async function loadStaffDashboard() {
        if (!currentUser) return;

        const role = getUserRole(currentUser);

        if (!["OWNER", "MOD", "ADMIN"].includes(role)) {
            showToast("You don't have permission to access staff controls.", "error");
            return;
        }

        await Promise.all([
            loadStaffSubmissions(),
            loadStaffHistory(),
            loadStaffMembers(),
            loadOwnerSettings()
        ]);
    }

    async function loadStaffSubmissions() {
        if (!staffSubmissionList) return;

        staffSubmissionList.replaceChildren();

        const loading = document.createElement("p");
        loading.textContent = "Loading review queue...";
        staffSubmissionList.appendChild(loading);

        try {
            const response = await apiRequest("/api/admin/submissions");

            const submissions = normalizeArray(
                response.submissions ?? response
            );

            staffSubmissionList.replaceChildren();

            if (!submissions.length) {
                const empty = document.createElement("p");
                empty.textContent = "No submissions waiting for review.";
                staffSubmissionList.appendChild(empty);
                return;
            }

            submissions.forEach(submission => {
                const card = document.createElement("article");
                card.className = "staff-submission-card";

                const title = document.createElement("h3");
                title.textContent =
                    submission.name ||
                    submission.appName ||
                    "Unnamed APP";

                const developer = document.createElement("p");
                developer.textContent =
                    `Developer: ${getAppDeveloper(submission)}`;

                const description = document.createElement("p");
                description.textContent =
                    getAppDescription(submission);

                const invite = document.createElement("p");
                invite.textContent =
                    `Invite: ${getAppInvite(submission)}`;

                const actions = document.createElement("div");
                actions.className = "staff-submission-actions";

                const accept = document.createElement("button");
                accept.type = "button";
                accept.textContent = "Accept";
                accept.className = "accept-button";

                const decline = document.createElement("button");
                decline.type = "button";
                decline.textContent = "Decline";
                decline.className = "decline-button";

                accept.addEventListener("click", () => {
                    reviewSubmission(submission.id, "accept");
                });

                decline.addEventListener("click", () => {
                    reviewSubmission(submission.id, "decline");
                });

                actions.append(accept, decline);
                card.append(title, developer, description, invite, actions);

                staffSubmissionList.appendChild(card);
            });

        } catch (error) {
            staffSubmissionList.replaceChildren();

            const message = document.createElement("p");
            message.textContent = error.message;

            staffSubmissionList.appendChild(message);
        }
    }

    async function reviewSubmission(id, decision) {
        if (!id) return;

        let note = "";

        if (settings.confirmActions) {
            const answer = prompt(
                decision === "accept"
                    ? "Optional message for the developer:"
                    : "Reason for declining this APP:"
            );

            if (answer === null) return;

            note = answer.trim();
        }

        try {
            await apiRequest(
                `/api/admin/submissions/${encodeURIComponent(id)}/review`,
                {
                    method: "POST",
                    body: JSON.stringify({
                        decision,
                        note
                    })
                }
            );

            showToast(
                decision === "accept"
                    ? "APP accepted!"
                    : "APP declined.",
                "success"
            );

            await Promise.all([
                loadStaffSubmissions(),
                loadStaffHistory()
            ]);

        } catch (error) {
            showToast(error.message, "error");
        }
    }

    async function loadStaffHistory() {
        if (!staffHistory) return;

        staffHistory.replaceChildren();

        try {
            const response = await apiRequest("/api/admin/history");

            const entries = normalizeArray(
                response.history ?? response
            );

            if (!entries.length) {
                const empty = document.createElement("p");
                empty.textContent = "No review history yet.";
                staffHistory.appendChild(empty);
                return;
            }

            entries.forEach(entry => {
                const item = document.createElement("article");
                item.className = "submission-card";

                const title = document.createElement("h3");
                title.textContent =
                    entry.appName ||
                    entry.name ||
                    "APP submission";

                const details = document.createElement("p");
                details.textContent =
                    `${entry.action || entry.decision || "Reviewed"} — ` +
                    `${formatDate(entry.createdAt || entry.created_at)}`;

                item.append(title, details);
                staffHistory.appendChild(item);
            });

        } catch (error) {
            const message = document.createElement("p");
            message.textContent = error.message;
            staffHistory.appendChild(message);
        }
    }

    // =====================================================
    // STAFF MANAGEMENT
    // =====================================================

    async function loadStaffMembers() {
        if (!staffMembers || getUserRole(currentUser) !== "OWNER") {
            return;
        }

        staffMembers.replaceChildren();

        try {
            const response = await apiRequest("/api/admin/staff");

            const members = normalizeArray(
                response.staff ?? response
            );

            if (!members.length) {
                const empty = document.createElement("p");
                empty.textContent = "No staff members found.";
                staffMembers.appendChild(empty);
                return;
            }

            members.forEach(member => {
                const card = document.createElement("article");
                card.className = "staff-member-card";

                const name = document.createElement("strong");
                name.textContent =
                    member.displayName ||
                    member.username ||
                    member.discordId ||
                    "Staff member";

                const role = document.createElement("span");
                role.textContent = String(member.role || "USER").toUpperCase();

                const controls = document.createElement("div");

                const roleSelect = document.createElement("select");

                ["USER", "ADMIN", "MOD"].forEach(roleName => {
                    const option = document.createElement("option");
                    option.value = roleName;
                    option.textContent = roleName;
                    roleSelect.appendChild(option);
                });

                roleSelect.value = String(member.role || "USER").toUpperCase();

                const saveButton = document.createElement("button");
                saveButton.type = "button";
                saveButton.textContent = "Update role";

                saveButton.addEventListener("click", async () => {
                    try {
                        await apiRequest(
                            `/api/admin/staff/${encodeURIComponent(member.id || member.discordId)}`,
                            {
                                method: "PATCH",
                                body: JSON.stringify({
                                    role: roleSelect.value
                                })
                            }
                        );

                        showToast("Staff role updated.", "success");
                        await loadStaffMembers();

                    } catch (error) {
                        showToast(error.message, "error");
                    }
                });

                controls.append(roleSelect, saveButton);
                card.append(name, role, controls);
                staffMembers.appendChild(card);
            });

        } catch (error) {
            const message = document.createElement("p");
            message.textContent = error.message;
            staffMembers.appendChild(message);
        }
    }

    // =====================================================
    // OWNER WEBSITE SETTINGS
    // =====================================================

    async function loadOwnerSettings() {
        if (
            getUserRole(currentUser) !== "OWNER" ||
            !getElement("ownerControls")
        ) {
            return;
        }

        try {
            const response = await apiRequest("/api/owner/settings");

            const data = response.settings || response.data || response;

            const announcement = getElement("ownerAnnouncement");
            const maintenance = getElement("ownerMaintenance");

            if (announcement && data.announcement !== undefined) {
                announcement.value = data.announcement || "";
            }

            if (maintenance && data.maintenance !== undefined) {
                maintenance.checked = Boolean(data.maintenance);
            }

        } catch (error) {
            console.warn("Could not load owner settings:", error.message);
        }
    }

    const ownerSettingsForm = getElement("ownerSettingsForm");

    if (ownerSettingsForm) {
        ownerSettingsForm.addEventListener("submit", async event => {
            event.preventDefault();

            if (getUserRole(currentUser) !== "OWNER") {
                showToast("Only the OWNER can change website settings.", "error");
                return;
            }

            const announcement =
                getElement("ownerAnnouncement")?.value || "";

            const maintenance =
                getElement("ownerMaintenance")?.checked || false;

            try {
                await apiRequest("/api/owner/settings", {
                    method: "PATCH",
                    body: JSON.stringify({
                        announcement,
                        maintenance
                    })
                });

                showToast("Website settings updated.", "success");

            } catch (error) {
                showToast(error.message, "error");
            }
        });
    }

    // =====================================================
    // NAVIGATION / DASHBOARD VISIBILITY
    // =====================================================

    const dashboardLink = getElement("dashboardLink");

    if (dashboardLink) {
        dashboardLink.addEventListener("click", () => {
            if (!currentUser) {
                showToast("Please log in first.", "error");
                return;
            }

            if (dashboard) {
                dashboard.hidden = false;
            }

            loadDashboard();
        });
    }

    // =====================================================
    // COMMUNITY INVITE
    // =====================================================

    const communityLink = getElement("communityInvite");

    if (communityLink && CONFIG.communityInvite) {
        communityLink.href = CONFIG.communityInvite;
        communityLink.target = "_blank";
        communityLink.rel = "noopener noreferrer";
    }

    // =====================================================
    // INITIALIZE APP DIRECTORY
    // =====================================================

    if (appDirectory) {
        loadApps(1);
    }

    // =====================================================
    // INITIALIZE AUTHENTICATION
    // =====================================================

    checkAuthentication();

    // =====================================================
    // KEYBOARD ACCESSIBILITY
    // =====================================================

    document.addEventListener("keydown", event => {
        if (event.key !== "Escape") return;

        const overlay = getElement("appDetailsOverlay");

        if (overlay) {
            overlay.remove();
        }

        if (accountMenu) {
            accountMenu.hidden = true;
        }
    });

    // =====================================================
    // FOOTER YEAR
    // =====================================================

    const yearElement = getElement("footerYear");

    if (yearElement) {
        yearElement.textContent = new Date().getFullYear();
    }

    console.log("BotForge experience initialized!");
});
