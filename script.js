
// ===================================
// BOTFORGE - INTERACTIVE EXPERIENCE
// ===================================

document.addEventListener("DOMContentLoaded", () => {

    // ===================================
    // LOADING SCREEN
    // ===================================

    const loadingScreen = document.getElementById("loadingScreen");
    const loadingProgress = document.getElementById("loadingProgress");

    const loadingAudio = new Audio("assets/sounds/loading.mp3");

    loadingAudio.loop = false;
    loadingAudio.volume = 0;

    const targetLoadingVolume = 0.25;
    const fadeDuration = 600;

    // Smooth audio fade
    function fadeAudio(audio, from, to, duration, callback) {
        const startTime = performance.now();

        audio.volume = from;

        function updateVolume(currentTime) {
            const progress = Math.min(
                (currentTime - startTime) / duration,
                1
            );

            audio.volume = from + (to - from) * progress;

            if (progress < 1) {
                requestAnimationFrame(updateVolume);
            } else {
                audio.volume = to;

                if (callback) callback();
            }
        }

        requestAnimationFrame(updateVolume);
    }

    // Start loading music after 0.05 seconds
    setTimeout(() => {
        loadingAudio.volume = 0;

        loadingAudio.play()
            .then(() => {
                fadeAudio(
                    loadingAudio,
                    0,
                    targetLoadingVolume,
                    fadeDuration
                );
            })
            .catch(error => {
                console.log("Loading audio autoplay blocked:", error);
            });

    }, 50);

    // Random loading duration: 4–5 seconds
    const loadingDuration = 4000 + Math.random() * 1000;

    // Animate loading progress
    if (loadingProgress) {
        loadingProgress.style.transition =
            `width ${loadingDuration}ms linear`;

        requestAnimationFrame(() => {
            loadingProgress.style.width = "100%";
        });
    }

    // Finish loading
    setTimeout(() => {

        // Fade out loading music
        if (!loadingAudio.paused) {
            fadeAudio(
                loadingAudio,
                loadingAudio.volume,
                0,
                fadeDuration,
                () => {
                    loadingAudio.pause();
                    loadingAudio.currentTime = 0;
                }
            );
        }

        // Fade out loading screen
        if (loadingScreen) {
            loadingScreen.classList.add("fade-out");

            setTimeout(() => {
                loadingScreen.remove();
            }, 700);
        }

        // Show website
        document.body.classList.add("loaded");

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

    const backgroundMusic = new Audio(
        "assets/sounds/intro-loop.mp3"
    );

    backgroundMusic.loop = true;
    backgroundMusic.volume = 1.0;

    const soundToggle = document.getElementById("soundToggle");

    let soundEnabled = false;

    if (soundToggle) {

        soundToggle.textContent = "Sound: OFF";

        // Try autoplay
        backgroundMusic.play()
            .then(() => {
                soundEnabled = true;
                soundToggle.textContent = "Sound: ON";
            })
            .catch(() => {
                soundEnabled = false;
                soundToggle.textContent = "Sound: OFF";
            });

        // Manual sound toggle
        soundToggle.addEventListener("click", async () => {

            if (!soundEnabled) {
                try {
                    await backgroundMusic.play();
                    soundEnabled = true;
                } catch (error) {
                    console.error(
                        "Could not play background music:",
                        error
                    );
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


    // ===================================
    // FOOTER YEAR
    // ===================================

    const footer = document.querySelector("footer");

    if (footer) {
        footer.textContent =
            `BotForge Community © ${new Date().getFullYear()}`;
    }


    console.log("BotForge experience initialized!");

});
