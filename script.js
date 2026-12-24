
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

            setTimeout(() => {
                button.classList.remove("clicked");
            }, 250);
        });
    });


    // Background music tracks
    const soundTracks = [
    {
        name: "Intro",
        audio: new Audio("assets/sounds/intro-loop.mp3"),
        volume: 1.0
    },
    {
        name: "Loading",
        audio: new Audio("assets/sounds/loading.mp3"),
        volume: 0.125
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

            const currentAudio = soundTracks[selectedTrack].audio;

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
                const oldAudio = soundTracks[selectedTrack].audio;

                oldAudio.pause();
                oldAudio.currentTime = 0;
            }

            // Select next track
            selectedTrack =
                (selectedTrack + 1) % soundTracks.length;

            // Play the newly selected track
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


    // Current year
    const footer = document.querySelector("footer");

    if (footer) {
        footer.textContent =
            `BotForge Community © ${new Date().getFullYear()}`;
    }

    console.log("BotForge experience initialized!");

});
