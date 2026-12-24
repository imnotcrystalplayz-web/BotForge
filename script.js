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

    // Current year in footer
    const footer = document.querySelector("footer");

    if (footer) {
        footer.innerHTML =
            `BotForge Community © ${new Date().getFullYear()}`;
    }

    console.log("BotForge experience initialized!");
});
