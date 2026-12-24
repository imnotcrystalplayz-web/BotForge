
// ===================================
// BOTFORGE - INTERACTIVE EXPERIENCE
// ===================================

document.addEventListener("DOMContentLoaded", () => {

    // Entrance animation
    document.body.classList.add("loaded");

    // Smooth scrolling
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

    // Button click feedback
    document.querySelectorAll(".buttons a").forEach(button => {
        button.addEventListener("click", () => {
            button.classList.add("clicked");

            setTimeout(() => {
                button.classList.remove("clicked");
            }, 250);
        });
    });

    // Background music
    const backgroundMusic = new Audio(
        "assets/sounds/intro-loop.mp3"
    );

    backgroundMusic.loop = true;
    backgroundMusic.volume = 0.35;

    // Sound toggle
    const soundToggle = document.getElementById("soundToggle");

    let soundEnabled = false;

    function updateSoundButton() {
        soundToggle.textContent = soundEnabled
            ? "Sound: ON"
            : "Sound: OFF";
    }

    soundToggle.addEventListener("click", async () => {
        soundEnabled = !soundEnabled;

        if (soundEnabled) {
            try {
                await backgroundMusic.play();
            } catch (error) {
                soundEnabled = false;
                console.error("Could not play background music:", error);
            }
        } else {
            backgroundMusic.pause();
            backgroundMusic.currentTime = 0;
        }

        updateSoundButton();
    });

    updateSoundButton();

    // Current year
    const footer = document.querySelector("footer");

    if (footer) {
        footer.textContent =
            `BotForge Community © ${new Date().getFullYear()}`;
    }

    console.log("BotForge experience initialized!");
});
