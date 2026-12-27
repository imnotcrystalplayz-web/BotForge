/* General page effects: footer year, loader, particles, scrolling, and audio. */
(function (global) {
  "use strict";
  global.BotForgeModules = global.BotForgeModules || {};
  global.BotForgeModules.initializePageEffects = function ({ $, $$, create, toast }) {
/* =========================================================
   GENERAL PAGE SETUP
========================================================= */

document.body.classList.add("loaded");

const footerYear = $("#footerYear");

if (footerYear) {
  footerYear.textContent = new Date().getFullYear();
} else {
  const footer = $("footer");
  if (footer) {
    let yearElement = $(".botforge-footer-year", footer);

    if (!yearElement) {
      yearElement = create("span", "botforge-footer-year");
      footer.appendChild(yearElement);
    }

    yearElement.textContent = ` ${new Date().getFullYear()}`;
  }
}

/* Shared modules loaded before this controller. */
const toast = window.BotForgeModules.toast;

/* =========================================================
   LOADING SCREEN
========================================================= */

const loadingScreen = $("#loadingScreen");
const loadingProgress = $(".loading-progress");
const loadingGears = $("#loadingGears");
const particleCanvas = $("#loadingParticles");

let particleAnimation = null;
let particleRunning = false;
let particles = [];
let lastParticleTime = 0;
let particleSpawnTimer = 0;

const loadingDuration = 3000 + Math.random() * 2000;

if (loadingProgress) {
  loadingProgress.style.animation =
    `loadingProgress ${loadingDuration}ms linear forwards`;
}

if (loadingGears) {
  loadingGears.replaceChildren();

  for (let i = 0; i < 8; i++) {
    const gear = create("span", "loading-gear", "⚙︎");

    const size = 28 + Math.random() * 45;
    const duration = 4 + Math.random() * 12;
    const direction = Math.random() > 0.5 ? "normal" : "reverse";

    gear.style.left = `${Math.random() * 100}%`;
    gear.style.top = `${Math.random() * 100}%`;
    gear.style.fontSize = `${size}px`;
    gear.style.opacity = `${0.04 + Math.random() * 0.08}`;
    gear.style.animationDuration = `${duration}s`;
    gear.style.animationDirection = direction;
    gear.style.transform = `rotate(${Math.random() * 360}deg)`;

    loadingGears.appendChild(gear);
  }
}

if (particleCanvas) {
  const ctx = particleCanvas.getContext("2d");

  if (ctx) {
    let canvasWidth = 0;
    let canvasHeight = 0;
    let pixelRatio = 1;

    const resizeCanvas = () => {
      pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvasWidth = window.innerWidth;
      canvasHeight = window.innerHeight;

      particleCanvas.width = canvasWidth * pixelRatio;
      particleCanvas.height = canvasHeight * pixelRatio;
      particleCanvas.style.width = `${canvasWidth}px`;
      particleCanvas.style.height = `${canvasHeight}px`;

      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    };

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    const spawnParticle = () => {
      if (particles.length >= 60) return;

      const colors = [
        "255,255,255",
        "0,157,255",
        "128,85,255"
      ];

      particles.push({
        x: Math.random() * canvasWidth,
        y: canvasHeight + 10,
        vx: (Math.random() - 0.5) * 0.7,
        vy: -(0.3 + Math.random() * 1.1),
        size: 1 + Math.random() * 3,
        alpha: 0.25 + Math.random() * 0.65,
        fade: 0.001 + Math.random() * 0.003,
        color: colors[Math.floor(Math.random() * colors.length)]
      });
    };

    const drawParticles = (timestamp) => {
      if (!particleRunning) return;

      const delta = Math.min(timestamp - lastParticleTime, 40);
      lastParticleTime = timestamp;

      ctx.clearRect(0, 0, canvasWidth, canvasHeight);

      particleSpawnTimer += delta;

      if (particleSpawnTimer >= 100) {
        spawnParticle();
        particleSpawnTimer = 0;
      }

      particles = particles.filter((particle) => {
        particle.x += particle.vx * (delta / 16);
        particle.y += particle.vy * (delta / 16);
        particle.alpha -= particle.fade * (delta / 16);
        particle.size *= 0.999;

        if (particle.alpha <= 0 || particle.y < -20) return false;

        ctx.beginPath();
        ctx.arc(
          particle.x,
          particle.y,
          particle.size,
          0,
          Math.PI * 2
        );

        ctx.fillStyle =
          `rgba(${particle.color},${particle.alpha})`;

        ctx.fill();
        return true;
      });

      particleAnimation = requestAnimationFrame(drawParticles);
    };

    const startParticles = () => {
      if (particleRunning || document.hidden) return;

      particleRunning = true;
      lastParticleTime = performance.now();
      particleAnimation = requestAnimationFrame(drawParticles);
    };

    const stopParticles = () => {
      particleRunning = false;

      if (particleAnimation) {
        cancelAnimationFrame(particleAnimation);
        particleAnimation = null;
      }

      ctx.clearRect(0, 0, canvasWidth, canvasHeight);
    };

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopParticles();
      } else if (loadingScreen && !loadingScreen.classList.contains("hidden")) {
        startParticles();
      }
    });

    startParticles();

    window.addEventListener("beforeunload", stopParticles);
  }
}

window.setTimeout(() => {
  if (!loadingScreen) return;

  loadingScreen.classList.add("hidden");
  particleRunning = false;

  if (particleAnimation) {
    cancelAnimationFrame(particleAnimation);
    particleAnimation = null;
  }

  if (particleCanvas) {
    const ctx = particleCanvas.getContext("2d");
    ctx?.clearRect(0, 0, particleCanvas.width, particleCanvas.height);
  }

  particles = [];

  if (loadingGears) loadingGears.replaceChildren();

  window.setTimeout(() => loadingScreen.remove(), 850);
}, loadingDuration);

/* =========================================================
   SMOOTH SCROLLING
========================================================= */

$$('a[href^="#"]').forEach((link) => {
  link.addEventListener("click", (event) => {
    const targetId = link.getAttribute("href");
    if (!targetId || targetId === "#") return;

    const target = $(targetId);
    if (!target) return;

    event.preventDefault();

    target.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  });
});

$$(".buttons a").forEach((button) => {
  button.addEventListener("click", () => {
    button.classList.add("button-clicked");

    window.setTimeout(() => {
      button.classList.remove("button-clicked");
    }, 250);
  });
});

/* =========================================================
   BACKGROUND MUSIC
========================================================= */

let soundEnabled = false;

const backgroundMusic = new Audio("assets/sounds/intro-loop.mp3");
backgroundMusic.loop = true;
backgroundMusic.volume = 1;

const soundToggle = $("#soundToggle");

function updateSoundUI() {
  if (soundToggle) {
    soundToggle.textContent = soundEnabled ? "Sound: ON" : "Sound: OFF";
    soundToggle.setAttribute("aria-pressed", String(soundEnabled));
  }
}

function toggleSound() {
  soundEnabled = !soundEnabled;

  if (soundEnabled) {
    backgroundMusic.play().catch(() => {
      toast("Tap the sound button again to start music.", "info");
    });
  } else {
    backgroundMusic.pause();
  }

  updateSoundUI();
}

soundToggle?.addEventListener("click", toggleSound);
updateSoundUI();
  };
})(window);
