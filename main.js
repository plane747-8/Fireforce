const canvas = document.querySelector(".landscape");
const context = canvas.getContext("2d");
const message = document.querySelector(".menu-message");
const settingsDialog = document.querySelector(".settings-dialog");
const motionToggle = document.querySelector("#motion-toggle");
const screen = document.querySelector(".screen");
const hero = document.querySelector(".hero");
const operation = document.querySelector(".operation");
const mapStatus = document.querySelector("#map-status");

let width = 0;
let height = 0;
let animationFrame = 0;
let reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let mapsLoading = false;
const embers = Array.from({ length: 42 }, (_, index) => ({
  x: (index * 0.61803398875) % 1,
  y: (index * 0.7548776662) % 1,
  size: 0.5 + ((index * 7) % 10) / 10,
  speed: 0.000035 + ((index * 13) % 8) * 0.000009,
  phase: index * 1.7,
}));

function resizeCanvas() {
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  drawLandscape(performance.now());
}

function drawLandscape(time) {
  context.clearRect(0, 0, width, height);

  const glow = context.createRadialGradient(width * 0.78, height * 0.65, 0, width * 0.78, height * 0.65, width * 0.43);
  glow.addColorStop(0, "rgba(188, 112, 52, 0.17)");
  glow.addColorStop(0.33, "rgba(105, 94, 49, 0.09)");
  glow.addColorStop(1, "rgba(31, 45, 28, 0)");
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);

  drawTreeLine(0.68, "rgba(41, 58, 38, 0.62)", 16, 0.045);
  drawTreeLine(0.79, "rgba(28, 43, 31, 0.78)", 12, 0.09);
  drawTreeLine(0.92, "rgba(19, 31, 23, 0.9)", 8, 0.15);

  for (const ember of embers) {
    const drift = reducedMotion ? 0 : (time * ember.speed) % 0.07;
    const x = ember.x * width + Math.sin(time * 0.0003 + ember.phase) * 10;
    const y = ((ember.y - drift + 1) % 1) * height;
    const alpha = 0.13 + (Math.sin(time * 0.001 + ember.phase) + 1) * 0.17;
    context.fillStyle = `rgba(218, 172, 103, ${alpha})`;
    context.beginPath();
    context.arc(x, y, ember.size, 0, Math.PI * 2);
    context.fill();
  }

  if (!reducedMotion) {
    animationFrame = window.requestAnimationFrame(drawLandscape);
  }
}

function drawTreeLine(horizon, color, spacing, sway) {
  const baseY = height * horizon;
  const scale = Math.max(0.55, width / 1440);
  context.fillStyle = color;

  for (let x = -spacing * 2; x < width + spacing * 2; x += spacing * scale) {
    const wave = Math.sin(x * 0.013 + horizon * 9) * height * 0.025;
    const treeHeight = (height * (0.12 + ((Math.sin(x * 0.027) + 1) * 0.065))) * (1 + horizon * 0.3);
    const center = x + (reducedMotion ? 0 : Math.sin(performance.now() * 0.00018 + x) * sway);
    const top = baseY + wave - treeHeight;
    const halfWidth = treeHeight * 0.34;
    context.beginPath();
    context.moveTo(center, top);
    context.lineTo(center - halfWidth, baseY + wave);
    context.lineTo(center + halfWidth, baseY + wave);
    context.closePath();
    context.fill();
    context.fillRect(center - spacing * 0.018, baseY + wave - 4, spacing * 0.036, height - baseY);
  }
}

function setReducedMotion(enabled) {
  reducedMotion = enabled;
  document.documentElement.classList.toggle("reduced-motion", enabled);
  window.cancelAnimationFrame(animationFrame);
  drawLandscape(performance.now());
}

function initializeSatelliteImagery() {
  if (!window.FIREFORCE_MAPS_API_KEY) {
    mapStatus.textContent = "Google satellite imagery needs a restricted Maps API key.";
    mapStatus.hidden = false;
    return;
  }
  if (window.google?.maps) {
    window.initializeFireforceSatelliteMap();
    return;
  }
  if (mapsLoading) return;

  mapsLoading = true;
  window.onFireforceMapsReady = () => {
    mapsLoading = false;
    window.initializeFireforceSatelliteMap();
  };
  const script = document.createElement("script");
  script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(window.FIREFORCE_MAPS_API_KEY)}&callback=onFireforceMapsReady`;
  script.async = true;
  script.onerror = () => {
    mapsLoading = false;
    mapStatus.textContent = "Google Maps could not load. Check the API key, enabled API, and site restrictions.";
    mapStatus.hidden = false;
  };
  document.head.append(script);
}

document.querySelectorAll("[data-action]").forEach((button) => {
  button.addEventListener("click", () => {
    const action = button.dataset.action;
    message.textContent = "";

    if (action === "settings") {
      settingsDialog.showModal();
      return;
    }

    if (action === "solo") {
      window.cancelAnimationFrame(animationFrame);
      hero.hidden = true;
      operation.hidden = false;
      screen.classList.add("is-operating");
      window.dispatchEvent(new Event("start-solo-operation"));
      initializeSatelliteImagery();
      return;
    }

    if (action === "home") {
      operation.hidden = true;
      hero.hidden = false;
      screen.classList.remove("is-operating");
      resizeCanvas();
      window.dispatchEvent(new Event("stop-solo-operation"));
      return;
    }

    message.textContent = "The multiplayer lobby is the next step in development.";
  });
});

motionToggle.addEventListener("change", () => setReducedMotion(motionToggle.checked));
window.addEventListener("resize", () => {
  if (!screen.classList.contains("is-operating")) resizeCanvas();
});
resizeCanvas();
