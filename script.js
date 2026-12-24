
document.addEventListener("DOMContentLoaded", () => {

    // ===================================
    // GENERAL
    // ===================================

    document.body.classList.add("loaded");

    const footer = document.querySelector("footer");

    if (footer) {
        footer.textContent =
            `BotForge Community © ${new Date().getFullYear()}`;
    }

    // ===================================
    // LOADING SCREEN
    // ===================================

    const loadingScreen = document.getElementById("loadingScreen");
    const loadingProgress = document.querySelector(".loading-progress");

    if (loadingScreen) {
        const loadingSound = new Audio("assets/sounds/loading.mp3");
        loadingSound.volume = 0.25;

        loadingSound.play().catch(() => {
            console.log("Loading sound autoplay was blocked.");
        });

        const loadingDuration = 7000 + Math.random() * 3000;

        if (loadingProgress) {
            loadingProgress.style.animation =
                `loadingProgress ${loadingDuration}ms linear forwards`;
        }

        // ===================================
        // GEARS
        // ===================================

        const gearContainer = document.getElementById("loadingGears");
        const gearCount = 24;

        function createGears() {
            if (!gearContainer) return;

            const fragment = document.createDocumentFragment();

            for (let i = 0; i < gearCount; i++) {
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

        // ===================================
        // PARTICLES
        // ===================================

        const particleCanvas =
            document.getElementById("loadingParticles");

        const ctx = particleCanvas
            ? particleCanvas.getContext("2d", {
                alpha: true
            })
            : null;

        let particles = [];
        let particleAnimationFrame = null;
        let lastParticleTime = 0;
        let particleSpawnAccumulator = 0;
        let loadingFinished = false;

        const MAX_PARTICLES = 90;
        const MAX_PIXEL_RATIO = 1.5;
        const PARTICLE_SPAWN_INTERVAL = 0.075;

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
                MAX_PIXEL_RATIO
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

        const loadingIcon =
            document.querySelector(".loading-icon");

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
            if (particles.length >= MAX_PARTICLES) return;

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
                !loadingScreen ||
                loadingFinished
            ) {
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

            if (
                particleSpawnAccumulator >=
                PARTICLE_SPAWN_INTERVAL
            ) {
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

                particle.vy +=
                    particle.gravity * deltaTime;

                particle.x +=
                    particle.vx * deltaTime;

                particle.y +=
                    particle.vy * deltaTime;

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

        // Pause rendering when the browser tab is hidden.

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

        // ===================================
        // FINISH LOADING
        // ===================================

        setTimeout(() => {
            loadingFinished = true;

            loadingScreen.classList.add("hidden");

            stopParticleAnimation();

            particles = [];

            if (gearContainer) {
                gearContainer.replaceChildren();
            }

            setTimeout(() => {
                loadingScreen.remove();
            }, 850);

        }, loadingDuration);
    }

    // ===================================
    // SMOOTH SCROLLING
    // ===================================

    document.querySelectorAll('a[href^="#"]').forEach(link => {
        link.addEventListener("click", event => {
            const target = document.querySelector(
                link.getAttribute("href")
            );

            if (target) {
                event.preventDefault();

                target.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            }
        });
    });

    // ===================================
    // BUTTON FEEDBACK
    // ===================================

    document.querySelectorAll(".buttons a").forEach(button => {
        button.addEventListener("click", () => {
            button.classList.add("clicked");

            setTimeout(() => {
                button.classList.remove("clicked");
            }, 250);
        });
    });

    // ===================================
    // BACKGROUND MUSIC
    // ===================================

    const soundTracks = [
        {
            name: "Intro",
            audio: new Audio("assets/sounds/intro-loop.mp3"),
            volume: 1.0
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

    const soundToggle = document.getElementById("soundToggle");
    const soundSwitch = document.getElementById("soundSwitch");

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
                    console.error(
                        "Could not play background music:",
                        error
                    );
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

                    console.error(
                        "Could not switch background music:",
                        error
                    );
                }
            }

            updateSoundButtons();
        });
    }

    updateSoundButtons();

    // ===================================
    // SETTINGS
    // ===================================

    const SETTINGS_KEY = "botforge_settings_v1";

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
            const saved =
                localStorage.getItem(SETTINGS_KEY);

            if (!saved) {
                return { ...defaultSettings };
            }

            const parsed = JSON.parse(saved);

            const loaded = {
                ...defaultSettings,
                ...parsed
            };

            delete loaded.theme;

            if (!allowedAccents.includes(loaded.accentColor)) {
                loaded.accentColor =
                    defaultSettings.accentColor;
            }

            if (!allowedBackgrounds.includes(loaded.backgroundColor)) {
                loaded.backgroundColor =
                    defaultSettings.backgroundColor;
            }

            loaded.codeTheme = "dark";

            return loaded;

        } catch (error) {
            console.error(
                "Could not load BotForge settings:",
                error
            );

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

            const status =
                document.getElementById("saveStatus");

            if (status) {
                status.textContent = "All changes saved.";
            }

        } catch (error) {
            console.error(
                "Could not save BotForge settings:",
                error
            );

            const status =
                document.getElementById("saveStatus");

            if (status) {
                status.textContent =
                    "Could not save preferences.";
            }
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

        root.style.setProperty(
            "--accent",
            settings.accentColor
        );

        root.style.setProperty(
            "--background",
            settings.backgroundColor
        );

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

        root.style.setProperty(
            "--flow-secondary",
            selectedFlow[0]
        );

        root.style.setProperty(
            "--flow-tertiary",
            selectedFlow[1]
        );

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
    }

    function populateSettings() {
        Object.entries(settings).forEach(([key, value]) => {
            const element =
                document.getElementById(key);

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
            const element =
                document.getElementById(key);

            if (!element) return;

            const eventName =
                element.type === "checkbox"
                    ? "change"
                    : "input";

            element.addEventListener(eventName, () => {
                let value =
                    element.type === "checkbox"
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

    // ===================================
    // RESET APPEARANCE
    // ===================================

    const resetAppearance =
        document.getElementById("resetAppearance");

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

    // ===================================
    // RESET ALL SETTINGS
    // ===================================

    const resetAllSettings =
        document.getElementById("resetAllSettings");

    if (resetAllSettings) {
        resetAllSettings.addEventListener("click", () => {
            if (!confirm(
                "Reset all BotForge settings to their defaults?"
            )) {
                return;
            }

            settings = { ...defaultSettings };

            populateSettings();
            saveSettings();
        });
    }

    // ===================================
    // SETTINGS SIDEBAR NAVIGATION
    // ===================================

    const settingsLinks =
        document.querySelectorAll(".settings-nav");

    const settingsSections =
        document.querySelectorAll(".settings-section");

    if (settingsLinks.length && settingsSections.length) {
        const observer = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;

                settingsLinks.forEach(link => {
                    link.classList.toggle(
                        "active",
                        link.getAttribute("href") ===
                        `#${entry.target.id}`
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

    console.log("BotForge experience initialized!");
});
