// ===================================
// BOTFORGE - INTERACTIVE EXPERIENCE
// ===================================

document.addEventListener("DOMContentLoaded", () => {

    // Entrance animation
    document.body.classList.add("loaded");

    // ===================================
    // LOADING SCREEN
    // ===================================

    const loadingScreen = document.getElementById("loadingScreen");
    const loadingProgress = document.querySelector(".loading-progress");

    const loadingSound = new Audio("assets/sounds/loading.mp3");
    loadingSound.volume = 0.25;

    loadingSound.play().catch(() => {
        console.log("Loading sound autoplay was blocked.");
    });

    // Random loading duration: 7–10 seconds
    const loadingDuration = 7000 + Math.random() * 3000;

    // Progress bar
    if (loadingProgress) {
        loadingProgress.style.animation =
            `loadingProgress ${loadingDuration}ms linear forwards`;
    }

    // ===================================
    // RANDOM ROTATING GEARS
    // ===================================

    const gearContainer = document.getElementById("loadingGears");

    const gearCount = 18;

    function createGears() {

        if (!gearContainer) return;

        const gears = ["⚙︎"];

        for (let i = 0; i < gearCount; i++) {

            const gear = document.createElement("span");

            gear.className = "loading-gear";
            gear.textContent = gears[0];

            const size = 18 + Math.random() * 48;
            const duration = 2.5 + Math.random() * 12;
            const opacity = 0.07 + Math.random() * 0.17;

            const clockwise = Math.random() > 0.5;

            gear.style.left = `${Math.random() * 100}%`;
            gear.style.top = `${Math.random() * 100}%`;

            gear.style.setProperty(
                "--gear-size",
                `${size}px`
            );

            gear.style.setProperty(
                "--gear-duration",
                `${duration}s`
            );

            gear.style.setProperty(
                "--gear-opacity",
                opacity
            );

            gear.style.setProperty(
                "--gear-direction",
                clockwise ? "normal" : "reverse"
            );

            // Random starting rotation
            gear.style.transform =
                `rotate(${Math.random() * 360}deg)`;

            gearContainer.appendChild(gear);
        }
    }

    createGears();

    // ===================================
    // GRAVITY-BASED SPARKLE PARTICLES
    // ===================================

    const particleCanvas = document.getElementById("loadingParticles");
    const ctx = particleCanvas
        ? particleCanvas.getContext("2d")
        : null;

    let particles = [];
    let particleAnimationFrame = null;
    let lastParticleTime = 0;
    let particleSpawnAccumulator = 0;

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
            2
        );

        particleCanvas.width =
            window.innerWidth * pixelRatio;

        particleCanvas.height =
            window.innerHeight * pixelRatio;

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

    window.addEventListener("resize", resizeParticleCanvas);

    // Find the centre of the BotForge icon
    function getParticleOrigin() {

        const icon = document.querySelector(".loading-icon");

        if (!icon) {
            return {
                x: window.innerWidth / 2,
                y: window.innerHeight / 2
            };
        }

        const rect = icon.getBoundingClientRect();

        return {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2
        };
    }

    // Create one particle
    function createParticle() {

        const origin = getParticleOrigin();

        const angle = Math.random() * Math.PI * 2;

        // Random initial speed
        const speed = 35 + Math.random() * 125;

        // Small or normal-sized particles
        const size = Math.random() > 0.5
            ? 1.2 + Math.random() * 1.1
            : 2.2 + Math.random() * 1.5;

        // Random particle lifetime
        const lifetime = 1.2 + Math.random() * 2.2;

        // Different gravity strengths
        const gravity = 35 + Math.random() * 100;

        // Different shrinking speeds
        const shrinkSpeed = 0.45 + Math.random() * 0.9;

        // Different fading speeds
        const fadeSpeed = 0.65 + Math.random() * 1.1;

        // Slightly random spawn position around the logo
        const spawnRadius = 12 + Math.random() * 48;

        const color = particleColors[
            Math.floor(Math.random() * particleColors.length)
        ];

        particles.push({

            x: origin.x + Math.cos(angle) * spawnRadius,
            y: origin.y + Math.sin(angle) * spawnRadius,

            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,

            gravity: gravity,

            size: size,
            originalSize: size,

            lifetime: lifetime,
            age: 0,

            shrinkSpeed: shrinkSpeed,
            fadeSpeed: fadeSpeed,

            alpha: 1,

            color: color

        });
    }

    // Draw and update particles
    function animateParticles(timestamp) {

        if (!ctx || !particleCanvas || !loadingScreen) {
            return;
        }

        if (loadingScreen.classList.contains("hidden")) {
            return;
        }

        if (!lastParticleTime) {
            lastParticleTime = timestamp;
        }

        let deltaTime = (timestamp - lastParticleTime) / 1000;

        deltaTime = Math.min(deltaTime, 0.05);

        lastParticleTime = timestamp;

        ctx.clearRect(
            0,
            0,
            window.innerWidth,
            window.innerHeight
        );

        // Continuous particle spawning
        particleSpawnAccumulator += deltaTime;

        const spawnInterval = 0.035 + Math.random() * 0.035;

        if (particleSpawnAccumulator >= spawnInterval) {

            particleSpawnAccumulator = 0;

            // Spawn a small random group
            const amount = 1 + Math.floor(Math.random() * 3);

            for (let i = 0; i < amount; i++) {
                createParticle();
            }
        }

        // Update existing particles
        for (let i = particles.length - 1; i >= 0; i--) {

            const particle = particles[i];

            particle.age += deltaTime;

            // Gravity gradually pulls particles downward
            particle.vy += particle.gravity * deltaTime;

            // Move particles
            particle.x += particle.vx * deltaTime;
            particle.y += particle.vy * deltaTime;

            // Shrink particles at different rates
            particle.size = Math.max(
                0,
                particle.originalSize *
                (1 - particle.shrinkSpeed *
                (particle.age / particle.lifetime))
            );

            // Fade particles at different rates
            const lifeProgress =
                particle.age / particle.lifetime;

            particle.alpha = Math.max(
                0,
                1 - lifeProgress * particle.fadeSpeed
            );

            // Remove expired particles
            if (
                particle.age >= particle.lifetime ||
                particle.size <= 0.1 ||
                particle.alpha <= 0
            ) {
                particles.splice(i, 1);
                continue;
            }

            // Draw particle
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

    // Start particle animation
    if (ctx && loadingScreen) {
        particleAnimationFrame =
            requestAnimationFrame(animateParticles);
    }

    // ===================================
    // END LOADING SCREEN
    // ===================================

    setTimeout(() => {

        if (loadingScreen) {

            loadingScreen.classList.add("hidden");

            // Stop particle animation
            if (particleAnimationFrame) {
                cancelAnimationFrame(particleAnimationFrame);
            }

            particles = [];

            if (ctx) {
                ctx.clearRect(
                    0,
                    0,
                    window.innerWidth,
                    window.innerHeight
                );
            }

            // Remove loading screen after fade-out
            setTimeout(() => {
                loadingScreen.remove();
            }, 850);
        }

    }, loadingDuration);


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
    // BUTTON CLICK FEEDBACK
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


    // Update button labels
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


    // Sound ON/OFF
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


    // Switch between Intro and Loading
    if (soundSwitch) {

        soundSwitch.addEventListener("click", async () => {

            const wasPlaying = soundEnabled;

            // Stop current track
            if (wasPlaying) {

                const oldAudio =
                    soundTracks[selectedTrack].audio;

                oldAudio.pause();
                oldAudio.currentTime = 0;
            }

            // Select next track
            selectedTrack =
                (selectedTrack + 1) % soundTracks.length;

            // Play newly selected track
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
    // CURRENT YEAR
    // ===================================

    const footer = document.querySelector("footer");

    if (footer) {

        footer.textContent =
            `BotForge Community © ${new Date().getFullYear()}`;
    }

    console.log("BotForge experience initialized!");

});
