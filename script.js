
// ===================================
// BOTFORGE - INTERACTIVE EXPERIENCE
// ===================================

document.addEventListener("DOMContentLoaded", () => {
    // Entrance animation
    document.body.classList.add("loaded");

    // Loading screen and sound effect
    const loadingScreen = document.getElementById("loadingScreen");

    const loadingSound = new Audio("assets/sounds/loading.mp3");
    loadingSound.volume = 0.25;

    loadingSound.play().catch(() => {
        console.log("Loading sound autoplay was blocked.");
    });

    // Random loading duration: 4–5 seconds
    const loadingDuration = 4000 + Math.random() * 1000;

    const loadingProgress = document.querySelector(".loading-progress");

    if (loadingProgress) {
        loadingProgress.style.animation =
            `loadingProgress ${loadingDuration}ms linear forwards`;
    }

    setTimeout(() => {
        if (loadingScreen) {
            loadingScreen.classList.add("hidden");

            setTimeout(() => {
                loadingScreen.remove();
            }, 750);
        }
    }, loadingDuration);

    // Smooth scrolling
    document.querySelectorAll('a[href^="#"]').forEach(link => {
        link.addEventListener("click", event => {
            const target = document.querySelector(link.getAttribute("href"));

            if (target) {
                event.preventDefault();
                target.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            }
        });
    });

    // Button click feedback
    document.querySelectorAll(".buttons a").forEach(button => {
        button.addEventListener("click", () => {
            button.classList.add("clicked");
            setTimeout(() => button.classList.remove("clicked"), 250);
        });
    });

    // Background music
    const backgroundMusic = new Audio("assets/sounds/intro-loop.mp3");
    backgroundMusic.loop = true;
    backgroundMusic.volume = 1.0;

    // Sound toggle
    const soundToggle = document.getElementById("soundToggle");
    let soundEnabled = false;

    if (soundToggle) {
        soundToggle.textContent = "Sound: OFF";

        backgroundMusic.play()
            .then(() => {
                soundEnabled = true;
                soundToggle.textContent = "Sound: ON";
            })
            .catch(() => {
                soundEnabled = false;
                soundToggle.textContent = "Sound: OFF";
            });

        soundToggle.addEventListener("click", async () => {
            if (!soundEnabled) {
                try {
                    await backgroundMusic.play();
                    soundEnabled = true;
                } catch (error) {
                    console.error("Could not play background music:", error);
                }
            } else {
                backgroundMusic.pause();
                backgroundMusic.currentTime = 0;
                soundEnabled = false;
            }

            soundToggle.textContent = soundEnabled
                ? "Sound: ON"
                : "Sound: OFF";
        });
    }

    // Current year
    const footer = document.querySelector("footer");

    if (footer) {
        footer.textContent = `BotForge Community © ${new Date().getFullYear()}`;
    }

    console.log("BotForge experience initialized!");
});
