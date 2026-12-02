const map = document.querySelector(".operation-map");
const mapContext = map.getContext("2d");
const operationAction = document.querySelector("#operation-action");
const dropPodAction = document.querySelector("#drop-pod-action");
const retryAction = document.querySelector("#retry-action");
const actionLabel = document.querySelector("#operation-action-label");
const campaignLevelLabel = document.querySelector("#campaign-level");
const operationTitle = document.querySelector("#operation-title");
const sectorNameLabel = document.querySelector("#sector-name");
const regionSelect = document.querySelector("#region-select");
const mapInstruction = document.querySelector("#map-instruction");
const cameraToggle = document.querySelector("#camera-toggle");
const imageryToggle = document.querySelector("#imagery-toggle");
const satelliteMapElement = document.querySelector("#satellite-map");
const imageryCredit = document.querySelector("#imagery-credit");
const imageryStatus = document.querySelector("#map-status");
const phaseLabel = document.querySelector("#phase-label");
const clockLabel = document.querySelector("#operation-clock");
const podCountLabel = document.querySelector("#pod-count");
const missionStatus = document.querySelector("#mission-status");
const missionDescription = document.querySelector("#mission-description");
const eventPanel = document.querySelector("#event-panel");
const eventKicker = document.querySelector("#event-kicker");
const eventMessage = document.querySelector("#event-message");
const weatherStatus = document.querySelector("#weather-status");
const droneStatus = document.querySelector("#drone-status");
const batteryLabel = document.querySelector("#battery-label");
const batteryFill = document.querySelector("#battery-fill");
const batteryTrack = batteryFill.parentElement;
const altitudeLabel = document.querySelector("#altitude-label");
const altitudeFill = document.querySelector("#altitude-fill");
const altitudeTrack = altitudeFill.parentElement;
const groundStatus = document.querySelector("#ground-status");
const goHigherButton = document.querySelector("#go-higher");
const goLowerButton = document.querySelector("#go-lower");
const payloadCount = document.querySelector("#payload-count");
const temperatureLabel = document.querySelector("#temperature");
const humidityLabel = document.querySelector("#humidity");
const windLabel = document.querySelector("#wind");
const hint = document.querySelector("#operation-hint");
const podSlots = [...document.querySelectorAll(".pod-slots i")];
const missionFailedFlash = document.querySelector("#mission-failed-flash");
const missionFailedReason = document.querySelector("#mission-failed-reason");

const mapWidth = map.width;
const mapHeight = map.height;
const baseLocation = { x: 86, y: 492 };
const initialBaseLocation = { ...baseLocation };
const maxAltitude = 100;
const altitudeStep = 10;
const worldMetersPerUnit = 75;
const landingSiteCount = 18;
const landingSiteRadius = 11;
const levels = [
  {
    name: "NORTH FORK",
    title: "PRE-SEASON DEPLOYMENT",
    latitude: 45.31,
    longitude: -121.75,
    mapLabel: "OREGON CASCADES / CONIFER FOREST",
    treeDensity: 1,
    battery: 100,
    sensorRange: 178,
    ignitionTick: 7,
    responseWindow: 5,
    spreadLimit: 20,
    temperature: 24,
    humidity: 32,
    wind: 12,
  },
  {
    name: "REDWOOD COAST",
    title: "DRY WIND WATCH",
    latitude: 41.3,
    longitude: -124.0,
    mapLabel: "CALIFORNIA / REDWOOD FOREST",
    treeDensity: 1.15,
    battery: 88,
    sensorRange: 158,
    ignitionTick: 6,
    responseWindow: 4,
    spreadLimit: 16,
    temperature: 31,
    humidity: 24,
    wind: 20,
  },
  {
    name: "FLATHEAD",
    title: "MONTANA MOUNTAIN WATCH",
    latitude: 48.5,
    longitude: -113.9,
    mapLabel: "MONTANA / FLATHEAD MOUNTAINS",
    treeDensity: 1.05,
    battery: 82,
    sensorRange: 150,
    ignitionTick: 6,
    responseWindow: 4,
    spreadLimit: 15,
    temperature: 28,
    humidity: 26,
    wind: 18,
  },
  {
    name: "GRAND CANYON",
    title: "GRAND CANYON WATCH",
    latitude: 36.1,
    longitude: -112.1,
    mapLabel: "ARIZONA / GRAND CANYON",
    treeDensity: 0.3,
    battery: 78,
    sensorRange: 140,
    ignitionTick: 5,
    responseWindow: 3,
    spreadLimit: 13,
    temperature: 37,
    humidity: 16,
    wind: 28,
  },
];
const baseRadius = 48;
const droneSpeed = 170;
const flightDrainRate = 1.8;
const hoverDrainRate = 0.9;
const rechargeRate = 12;
const sensors = [];
const initialLandingSites = [
  { x: 250, y: 120 },
  { x: 465, y: 245 },
  { x: 760, y: 330 },
  { x: 520, y: 455 },
];
const landingSites = initialLandingSites.map((site) => ({ ...site }));
const drone = { x: baseLocation.x, y: baseLocation.y, battery: 100, altitude: 0, airborne: false, crashed: false, headingX: 1, headingY: 0 };
const fire = { active: false, age: 0, visible: false, x: 0, y: 0 };
let phase = "deploy";
let levelIndex = 0;
let tick = 0;
let intervalId = 0;
let flightFrame = 0;
let rechargeFrame = 0;
let lastFlightFrame = 0;
let cameraMode = "top";
let imageryMode = "simulated";
let imageryReady = false;
let missionFlashTimer = 0;
const heldControls = new Set();

let forest = [];
let imageryCenter = { latitude: levels[0].latitude, longitude: levels[0].longitude };
let regionStep = 0;
const terrainProfile = [];
const elevationCache = new Map();
let terrainProfileStatus = "not-loaded";
let terrainProfileRequestAnchor = null;
let terrainProfileRequestId = 0;
const localRandom = (seed) => {
  const raw = Math.sin(seed) * 43758.5453;
  return raw - Math.floor(raw);
};

function getDroneCoordinates() {
  const latitude = imageryCenter.latitude
    + (mapHeight / 2 - drone.y) * worldMetersPerUnit / 111320;
  const longitude = imageryCenter.longitude
    + (drone.x - mapWidth / 2) * worldMetersPerUnit
      / (111320 * Math.cos(latitude * Math.PI / 180));
  return { latitude, longitude };
}

async function getElevation(latitude, longitude) {
  const roundedLatitude = Number(latitude.toFixed(3));
  const roundedLongitude = Number(longitude.toFixed(3));
  const cacheKey = `${roundedLatitude},${roundedLongitude}`;
  if (elevationCache.has(cacheKey)) return elevationCache.get(cacheKey);

  const url = new URL("https://epqs.nationalmap.gov/v1/json");
  url.searchParams.set("x", String(roundedLongitude));
  url.searchParams.set("y", String(roundedLatitude));
  url.searchParams.set("units", "Feet");
  url.searchParams.set("wkid", "4326");
  url.searchParams.set("includeDate", "False");
  const response = await fetch(url);
  if (!response.ok) throw new Error(`USGS elevation request failed (${response.status}).`);

  const result = await response.json();
  if (!Number.isFinite(result.value) || result.value <= -1000) {
    throw new Error("USGS returned an invalid elevation.");
  }
  elevationCache.set(cacheKey, result.value);
  return result.value;
}

async function loadTerrainProfile() {
  if (terrainProfileRequestAnchor
    && distance(drone, terrainProfileRequestAnchor) < 300
    && terrainProfileStatus !== "not-loaded") return;

  const requestId = ++terrainProfileRequestId;
  const anchor = { x: drone.x, y: drone.y };
  terrainProfileRequestAnchor = anchor;
  terrainProfileStatus = "loading";
  const { latitude, longitude } = getDroneCoordinates();
  const offsets = [-500, -250, 0, 250, 500];
  const samples = [];
  let lastError;

  await Promise.all(offsets.map(async (offset) => {
    const sampleLongitude = longitude
      + offset * worldMetersPerUnit / (111320 * Math.cos(latitude * Math.PI / 180));
    try {
      const elevation = await getElevation(latitude, sampleLongitude);
      if (requestId !== terrainProfileRequestId) return;
      samples.push({ x: anchor.x + offset, elevation });
      samples.sort((first, second) => first.x - second.x);
      if (samples.length >= 3) {
        terrainProfile.splice(0, terrainProfile.length, ...samples);
        terrainProfileStatus = "ready";
        drawMap();
      }
    } catch (error) {
      lastError = error;
    }
  }));
  if (requestId !== terrainProfileRequestId) return;

  if (samples.length < 3) {
    terrainProfileStatus = "unavailable";
    terrainProfile.splice(0, terrainProfile.length);
    console.warn("Unable to load enough USGS elevation samples for the terrain profile.", lastError);
  } else {
    terrainProfile.splice(0, terrainProfile.length, ...samples);
    terrainProfileStatus = "ready";
  }
  drawMap();
}

function terrainElevationAt(x) {
  if (terrainProfile.length === 0) return 0;
  if (x <= terrainProfile[0].x) return terrainProfile[0].elevation;
  const lastPoint = terrainProfile[terrainProfile.length - 1];
  if (x >= lastPoint.x) return lastPoint.elevation;

  const rightIndex = terrainProfile.findIndex((point) => point.x >= x);
  const leftPoint = terrainProfile[rightIndex - 1];
  const rightPoint = terrainProfile[rightIndex];
  const rawProgress = (x - leftPoint.x) / (rightPoint.x - leftPoint.x);
  const progress = rawProgress * rawProgress * (3 - 2 * rawProgress);
  return leftPoint.elevation + (rightPoint.elevation - leftPoint.elevation) * progress;
}

function terrainDescription() {
  if (terrainProfileStatus === "loading" || terrainProfileStatus === "not-loaded") return "USGS TERRAIN LOADING";
  if (terrainProfileStatus === "unavailable") return "USGS TERRAIN UNAVAILABLE";

  const centerElevation = terrainElevationAt(drone.x);
  const nearbyAverage = (terrainElevationAt(drone.x - 180) + terrainElevationAt(drone.x + 180)) / 2;
  const relief = centerElevation - nearbyAverage;
  const terrainType = relief < -120 ? "VALLEY"
    : relief > 120 ? "RIDGELINE"
      : Math.abs(terrainElevationAt(drone.x - 260) - terrainElevationAt(drone.x + 260)) > 180
        ? "SLOPE"
        : "GENTLE TERRAIN";
  return `${terrainType} / ${Math.round(centerElevation).toLocaleString()} FT`;
}

function createForestTree(x, y, seed) {
  const size = levels[levelIndex].treeDensity < 0.5
    ? 3 + localRandom(seed + 73.17) * 7
    : 5 + localRandom(seed + 73.17) * 13;
  if (distance({ x, y }, baseLocation) < baseRadius + size
    || landingSites.some((site) => distance({ x, y }, site) < landingSiteRadius * 1.7 + size)) return null;
  return { x, y, size, shade: Math.floor(localRandom(seed + 11.3) * 3) };
}

function populateForest(seedOffset = 0) {
  const desiredCount = Math.round(520 * levels[levelIndex].treeDensity);
  const maxAttempts = desiredCount * 8;
  let attempts = 0;
  while (forest.length < desiredCount && attempts < maxAttempts) {
    const seed = regionStep * 997 + seedOffset * 31 + attempts * 127.1 + 31.7;
    const tree = createForestTree(localRandom(seed) * mapWidth, localRandom(seed + 19.19) * mapHeight, seed);
    attempts += 1;
    if (!tree || forest.some((existing) => distance(tree, existing) < 8)) continue;
    forest.push(tree);
  }
}

function populateLandingSites(seedOffset = 0) {
  let attempts = 0;
  while (landingSites.length < landingSiteCount && attempts < 900) {
    const seed = regionStep * 1531 + seedOffset * 67 + attempts * 97.31;
    const candidate = {
      x: 35 + localRandom(seed) * (mapWidth - 70),
      y: 35 + localRandom(seed + 23.7) * (mapHeight - 70),
    };
    attempts += 1;
    if (distance(candidate, drone) < 42
      || distance(candidate, baseLocation) < baseRadius + 18
      || landingSites.some((site) => distance(candidate, site) < 48)) continue;
    landingSites.push(candidate);
    for (let index = forest.length - 1; index >= 0; index -= 1) {
      if (distance(candidate, forest[index]) < landingSiteRadius * 1.7) forest.splice(index, 1);
    }
  }
}

function rebaseWorldForDrone() {
  let shiftX = 0;
  let shiftY = 0;
  if (drone.x < mapWidth * 0.2) shiftX = mapWidth * 0.5 - drone.x;
  else if (drone.x > mapWidth * 0.8) shiftX = mapWidth * 0.5 - drone.x;
  if (drone.y < mapHeight * 0.2) shiftY = mapHeight * 0.5 - drone.y;
  else if (drone.y > mapHeight * 0.8) shiftY = mapHeight * 0.5 - drone.y;
  if (shiftX === 0 && shiftY === 0) return false;

  const shift = (point) => {
    point.x += shiftX;
    point.y += shiftY;
  };
  shift(drone);
  shift(baseLocation);
  if (fire.active) shift(fire);
  sensors.forEach(shift);
  landingSites.forEach(shift);
  forest.forEach(shift);
  terrainProfile.forEach((point) => { point.x += shiftX; });
  if (terrainProfileRequestAnchor) {
    terrainProfileRequestAnchor.x += shiftX;
    terrainProfileRequestAnchor.y += shiftY;
  }

  landingSites.splice(0, landingSites.length, ...landingSites.filter((site) =>
    site.x > -70 && site.x < mapWidth + 70 && site.y > -70 && site.y < mapHeight + 70));
  forest.splice(0, forest.length, ...forest.filter((tree) =>
    tree.x > -40 && tree.x < mapWidth + 40 && tree.y > -40 && tree.y < mapHeight + 40));

  const latitudeRadians = imageryCenter.latitude * Math.PI / 180;
  imageryCenter.longitude -= shiftX * worldMetersPerUnit / (111320 * Math.cos(latitudeRadians));
  imageryCenter.latitude += shiftY * worldMetersPerUnit / 111320;
  regionStep += 1;
  populateForest(regionStep);
  populateLandingSites(regionStep);
  if (imageryMode === "satellite" && imageryReady) drawImageryTiles();
  return true;
}

function drawMap() {
  if (cameraMode === "side") {
    drawSideView();
    return;
  }

  mapContext.clearRect(0, 0, mapWidth, mapHeight);
  if (imageryMode === "satellite") {
    drawSatelliteOverlay();
    return;
  }
  mapContext.fillStyle = "#1a2a20";
  mapContext.fillRect(0, 0, mapWidth, mapHeight);

  drawTerrain();
  drawRiskArea();
  drawAccessTrack();
  drawForest();
  drawLandingSites();
  drawMapLabels();
  drawBase();

  for (const sensor of sensors) drawSensor(sensor);
  if (fire.active) drawFire();
  drawDrone();
}

function drawSatelliteOverlay() {
  drawRiskArea();
  drawLandingSites();
  drawMapLabels();
  drawBase();
  for (const sensor of sensors) drawSensor(sensor);
  if (fire.active) drawFire();
  drawDrone();
}

function drawImageryTiles() {
  const width = satelliteMapElement.clientWidth;
  const height = satelliteMapElement.clientHeight;
  if (!width || !height) return;

  const latitude = imageryCenter.latitude * Math.PI / 180;
  const viewportScale = satelliteMapElement.clientWidth / mapWidth;
  const metersPerCssPixel = worldMetersPerUnit / viewportScale;
  const equatorialMetersPerPixel = metersPerCssPixel / Math.cos(latitude);
  const zoom = Math.max(8, Math.min(19, Math.round(Math.log2(2 * Math.PI * 6378137 / (256 * equatorialMetersPerPixel)))));
  const tileSize = 256;
  const tileCount = 2 ** zoom;
  const worldSize = tileSize * tileCount;
  const centerX = ((imageryCenter.longitude + 180) / 360) * worldSize;
  const centerY = (0.5 - Math.log((1 + Math.sin(latitude)) / (1 - Math.sin(latitude))) / (4 * Math.PI)) * worldSize;
  const firstColumn = Math.floor((centerX - width / 2) / tileSize);
  const lastColumn = Math.floor((centerX + width / 2) / tileSize);
  const firstRow = Math.floor((centerY - height / 2) / tileSize);
  const lastRow = Math.floor((centerY + height / 2) / tileSize);
  let failedTile = false;

  satelliteMapElement.replaceChildren();
  for (let row = firstRow; row <= lastRow; row += 1) {
    if (row < 0 || row >= tileCount) continue;
    for (let column = firstColumn; column <= lastColumn; column += 1) {
      const wrappedColumn = ((column % tileCount) + tileCount) % tileCount;
      const tile = document.createElement("img");
      tile.alt = "";
      tile.draggable = false;
      tile.className = "imagery-tile";
      tile.style.left = `${column * tileSize - centerX + width / 2}px`;
      tile.style.top = `${row * tileSize - centerY + height / 2}px`;
      tile.addEventListener("error", () => {
        if (failedTile) return;
        failedTile = true;
        imageryStatus.textContent = "USGS imagery could not load. Switch to the simulated map or try again later.";
        imageryStatus.hidden = false;
      }, { once: true });
      tile.src = `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${zoom}/${row}/${wrappedColumn}`;
      satelliteMapElement.append(tile);
    }
  }
}

function drawSideView() {
  mapContext.clearRect(0, 0, mapWidth, mapHeight);
  const sky = mapContext.createLinearGradient(0, 0, 0, mapHeight);
  sky.addColorStop(0, "#192925");
  sky.addColorStop(0.65, "#33453a");
  sky.addColorStop(1, "#18271e");
  const groundY = mapHeight * 0.76;
  mapContext.fillStyle = sky;
  mapContext.fillRect(0, 0, mapWidth, mapHeight);

  const altitudePixelsPerFoot = 1.8;
  const centerElevation = terrainElevationAt(drone.x);
  const terrainYAtWorldX = (worldX) => {
    if (terrainProfile.length === 0) return groundY - 30 * Math.sin((worldX - drone.x) / 260);
    const reliefFeet = terrainElevationAt(worldX) - centerElevation;
    return groundY - Math.max(-100, Math.min(100, reliefFeet * 0.065));
  };
  const terrainYAtScreenX = (screenX) =>
    terrainYAtWorldX(drone.x + (screenX - mapWidth * 0.5) / 0.88);
  const treesInView = forest
    .filter((tree) => Math.abs(tree.y - drone.y) < 230)
    .sort((first, second) => second.y - first.y);

  const groundFill = mapContext.createLinearGradient(0, groundY - 110, 0, mapHeight);
  groundFill.addColorStop(0, "rgba(42, 64, 43, 0.96)");
  groundFill.addColorStop(0.45, "rgba(29, 46, 33, 0.97)");
  groundFill.addColorStop(1, "rgba(14, 23, 18, 0.98)");
  mapContext.fillStyle = groundFill;
  mapContext.beginPath();
  mapContext.moveTo(0, terrainYAtScreenX(0));
  for (let x = 18; x < mapWidth; x += 18) mapContext.lineTo(x, terrainYAtScreenX(x));
  mapContext.lineTo(mapWidth, terrainYAtScreenX(mapWidth));
  mapContext.lineTo(mapWidth, mapHeight);
  mapContext.lineTo(0, mapHeight);
  mapContext.closePath();
  mapContext.fill();
  mapContext.strokeStyle = "rgba(154, 177, 123, 0.42)";
  mapContext.lineWidth = 1.5;
  mapContext.beginPath();
  mapContext.moveTo(0, terrainYAtScreenX(0));
  for (let x = 18; x < mapWidth; x += 18) mapContext.lineTo(x, terrainYAtScreenX(x));
  mapContext.lineTo(mapWidth, terrainYAtScreenX(mapWidth));
  mapContext.stroke();

  for (let index = 0; index < 38; index += 1) {
    const seed = index * 43.17 + 17.3;
    const x = localRandom(seed) * mapWidth;
    const treeGroundY = terrainYAtScreenX(x);
    const treeHeight = 24 + localRandom(seed + 11.7) * 34;
    const width = treeHeight * 0.38;
    mapContext.fillStyle = index % 3 === 0 ? "rgba(33, 56, 39, 0.88)" : "rgba(40, 66, 45, 0.82)";
    mapContext.beginPath();
    mapContext.moveTo(x, treeGroundY - treeHeight);
    mapContext.lineTo(x - width, treeGroundY + 3);
    mapContext.lineTo(x + width, treeGroundY + 3);
    mapContext.closePath();
    mapContext.fill();
  }

  for (const tree of treesInView) {
    const relativeX = tree.x - drone.x;
    const x = mapWidth * 0.5 + relativeX * 0.88;
    if (x < -40 || x > mapWidth + 40) continue;
    const depthScale = Math.max(0.72, Math.min(1.18, 1 + (tree.y - drone.y) / 650));
    const treeHeight = (tree.size * 4 + 5) * altitudePixelsPerFoot * depthScale;
    const width = treeHeight * 0.42;
    const treeGroundY = terrainYAtWorldX(tree.x);
    const top = treeGroundY - treeHeight;
    const colors = ["#294532", "#34533a", "#3e6042"];
    mapContext.fillStyle = "#493f2a";
    mapContext.fillRect(x - 2, treeGroundY - treeHeight * 0.12, 4, treeHeight * 0.17);
    mapContext.fillStyle = colors[tree.shade];
    mapContext.beginPath();
    mapContext.moveTo(x, top);
    mapContext.lineTo(x - width, treeGroundY);
    mapContext.lineTo(x + width, treeGroundY);
    mapContext.closePath();
    mapContext.fill();
    mapContext.fillStyle = "rgba(115, 145, 92, 0.32)";
    mapContext.beginPath();
    mapContext.moveTo(x, top + treeHeight * 0.16);
    mapContext.lineTo(x - width * 0.42, treeGroundY - treeHeight * 0.3);
    mapContext.lineTo(x + width * 0.32, treeGroundY - treeHeight * 0.3);
    mapContext.closePath();
    mapContext.fill();
  }

  mapContext.strokeStyle = "rgba(186, 197, 143, 0.62)";
  mapContext.lineWidth = 2;
  mapContext.beginPath();
  mapContext.moveTo(0, terrainYAtScreenX(0));
  for (let x = 18; x < mapWidth; x += 18) mapContext.lineTo(x, terrainYAtScreenX(x));
  mapContext.lineTo(mapWidth, terrainYAtScreenX(mapWidth));
  mapContext.stroke();

  mapContext.strokeStyle = "rgba(211, 239, 131, 0.65)";
  mapContext.setLineDash([5, 6]);
  mapContext.beginPath();
  const droneGroundY = terrainYAtWorldX(drone.x);
  mapContext.moveTo(mapWidth * 0.5, droneGroundY);
  mapContext.lineTo(mapWidth * 0.5, droneGroundY - maxAltitude * altitudePixelsPerFoot);
  mapContext.stroke();
  mapContext.setLineDash([]);

  for (let feet = 0; feet <= maxAltitude; feet += 20) {
    const y = droneGroundY - feet * altitudePixelsPerFoot;
    mapContext.strokeStyle = "rgba(225, 233, 214, 0.22)";
    mapContext.beginPath();
    mapContext.moveTo(mapWidth * 0.5 - 8, y);
    mapContext.lineTo(mapWidth * 0.5 + 8, y);
    mapContext.stroke();
    if (feet !== drone.altitude) {
      mapContext.fillStyle = "rgba(225, 233, 214, 0.72)";
      mapContext.font = '9px "DM Mono", monospace';
      mapContext.fillText(`${feet} FT`, mapWidth * 0.5 + 18, y + 3);
    }
  }

  const droneY = droneGroundY - drone.altitude * altitudePixelsPerFoot;
  mapContext.save();
  mapContext.translate(mapWidth * 0.5, droneY);
  mapContext.strokeStyle = drone.crashed ? "#f07865" : "#d3ef83";
  mapContext.fillStyle = "rgba(211, 239, 131, 0.18)";
  mapContext.lineWidth = 2;
  mapContext.beginPath();
  mapContext.arc(0, 0, 6, 0, Math.PI * 2);
  mapContext.fill();
  mapContext.stroke();
  mapContext.beginPath();
  mapContext.moveTo(-11, 0);
  mapContext.lineTo(11, 0);
  mapContext.moveTo(-6, -5);
  mapContext.lineTo(6, 5);
  mapContext.moveTo(-6, 5);
  mapContext.lineTo(6, -5);
  mapContext.stroke();
  mapContext.fillStyle = "#e8e7dc";
  mapContext.font = '8px "DM Mono", monospace';
  mapContext.textAlign = "center";
  mapContext.fillText("UAV 01", 0, -13);
  mapContext.textAlign = "start";
  mapContext.restore();

  mapContext.fillStyle = "#e8e7dc";
  mapContext.font = '11px "DM Mono", monospace';
  mapContext.fillText(`SIDE CAMERA  /  ${drone.altitude} FT AGL  /  ${drone.altitude === 0 ? "LANDED" : "IN THE AIR"}  /  ${terrainDescription()}`, 22, 29);
  mapContext.fillStyle = "rgba(220, 228, 211, 0.72)";
  mapContext.fillText(terrainProfileStatus === "ready"
    ? "USGS 3DEP ELEVATION PROFILE — TERRAIN SHAPE TRACKS DRONE LOCATION"
    : terrainProfileStatus === "unavailable"
      ? "LOCAL CANOPY PROFILE — USGS TERRAIN DATA UNAVAILABLE"
      : "LOCAL CANOPY PROFILE — USGS TERRAIN LOADING", 22, mapHeight - 22);

  if (fire.active) {
    const fireX = mapWidth * 0.5 + (fire.x - drone.x) * 0.88;
    if (fireX > 12 && fireX < mapWidth - 12) {
      mapContext.fillStyle = "#f08c54";
      mapContext.beginPath();
      mapContext.arc(fireX, terrainYAtWorldX(fire.x) - 8, 6, 0, Math.PI * 2);
      mapContext.fill();
      mapContext.fillStyle = "#ffd9af";
      mapContext.fillText("FIRE", fireX + 13, terrainYAtWorldX(fire.x) - 7);
    }
  }
}

function drawTerrain() {
  const terrain = mapContext.createLinearGradient(0, 0, mapWidth, mapHeight);
  terrain.addColorStop(0, "rgba(102, 125, 70, 0.13)");
  terrain.addColorStop(0.52, "rgba(55, 79, 48, 0.05)");
  terrain.addColorStop(1, "rgba(134, 108, 57, 0.1)");
  mapContext.fillStyle = terrain;
  mapContext.fillRect(0, 0, mapWidth, mapHeight);

  mapContext.strokeStyle = "rgba(180, 193, 145, 0.1)";
  mapContext.lineWidth = 1;
  for (let index = 0; index < 5; index += 1) {
    const centerY = 76 + index * 106;
    mapContext.beginPath();
    mapContext.ellipse(510, centerY, 420, 83, -0.17, 0, Math.PI * 2);
    mapContext.stroke();
  }

  mapContext.strokeStyle = "rgba(219, 225, 195, 0.08)";
  mapContext.setLineDash([3, 7]);
  mapContext.beginPath();
  mapContext.moveTo(300, 0);
  mapContext.lineTo(300, mapHeight);
  mapContext.moveTo(600, 0);
  mapContext.lineTo(600, mapHeight);
  mapContext.stroke();
  mapContext.setLineDash([]);
}

function drawRiskArea() {
  mapContext.save();
  const riskPatches = [
    { x: 690, y: 192, radiusX: 174, radiusY: 132, angle: -0.28 },
    { x: 360, y: 286, radiusX: 155, radiusY: 112, angle: 0.18 },
    { x: 742, y: 432, radiusX: 148, radiusY: 76, angle: -0.2 },
    { x: 176, y: 138, radiusX: 112, radiusY: 74, angle: 0.12 },
  ];
  mapContext.fillStyle = "rgba(206, 132, 66, 0.09)";
  mapContext.strokeStyle = "rgba(226, 167, 97, 0.32)";
  mapContext.lineWidth = 1;
  mapContext.setLineDash([5, 6]);
  for (const patch of riskPatches) {
    mapContext.beginPath();
    mapContext.ellipse(patch.x, patch.y, patch.radiusX, patch.radiusY, patch.angle, 0, Math.PI * 2);
    mapContext.fill();
    mapContext.stroke();
  }
  mapContext.setLineDash([]);
  mapContext.restore();
}

function drawAccessTrack() {
  mapContext.beginPath();
  mapContext.moveTo(-20, 416);
  mapContext.bezierCurveTo(180, 344, 303, 480, 501, 372);
  mapContext.bezierCurveTo(658, 287, 761, 400, 922, 312);
  mapContext.lineWidth = 13;
  mapContext.strokeStyle = "rgba(26, 34, 25, 0.72)";
  mapContext.stroke();
  mapContext.lineWidth = 1;
  mapContext.setLineDash([4, 7]);
  mapContext.strokeStyle = "rgba(198, 185, 143, 0.58)";
  mapContext.stroke();
  mapContext.setLineDash([]);
}

function drawForest() {
  const canopies = [
    { dark: "#203528", mid: "#294532", light: "#3a5740", trunk: "#493f2a" },
    { dark: "#263c2d", mid: "#315039", light: "#426146", trunk: "#4b422c" },
    { dark: "#2b422f", mid: "#38563b", light: "#4a684a", trunk: "#50442d" },
  ];

  for (const tree of forest) {
    const burned = fire.active && distance(tree, fire) < Math.min(115, fire.age * 5);
    const colors = burned
      ? { dark: "#241f1a", mid: "#35291f", light: "#53402c", trunk: "#30271e" }
      : canopies[tree.shade];
    const height = tree.size;
    const halfWidth = height * 0.39;

    mapContext.fillStyle = colors.trunk;
    mapContext.fillRect(tree.x - height * 0.045, tree.y - height * 0.12, height * 0.09, height * 0.22);

    mapContext.fillStyle = colors.dark;
    mapContext.beginPath();
    mapContext.moveTo(tree.x, tree.y - height);
    mapContext.lineTo(tree.x - halfWidth, tree.y + height * 0.12);
    mapContext.lineTo(tree.x + halfWidth, tree.y + height * 0.12);
    mapContext.fill();

    mapContext.fillStyle = colors.mid;
    mapContext.beginPath();
    mapContext.moveTo(tree.x, tree.y - height * 0.79);
    mapContext.lineTo(tree.x - halfWidth * 0.79, tree.y - height * 0.03);
    mapContext.lineTo(tree.x + halfWidth * 0.79, tree.y - height * 0.03);
    mapContext.fill();

    mapContext.fillStyle = colors.light;
    mapContext.beginPath();
    mapContext.moveTo(tree.x, tree.y - height * 0.56);
    mapContext.lineTo(tree.x - halfWidth * 0.55, tree.y - height * 0.12);
    mapContext.lineTo(tree.x + halfWidth * 0.55, tree.y - height * 0.12);
    mapContext.fill();

    if (fire.active && distance(tree, fire) < Math.min(115, fire.age * 5)) {
      const emberPulse = (Math.sin(performance.now() * 0.008 + tree.x) + 1) * 0.5;
      if (emberPulse > 0.86) {
        mapContext.beginPath();
        mapContext.arc(tree.x, tree.y - height * 0.65, 1 + emberPulse, 0, Math.PI * 2);
        mapContext.fillStyle = "rgba(244, 133, 69, 0.85)";
        mapContext.fill();
      }
    }
  }
}

function drawLandingSites() {
  for (const site of landingSites) {
    mapContext.beginPath();
    mapContext.arc(site.x, site.y, landingSiteRadius, 0, Math.PI * 2);
    mapContext.fillStyle = "rgba(142, 211, 194, 0.12)";
    mapContext.fill();
    mapContext.strokeStyle = "rgba(142, 211, 194, 0.58)";
    mapContext.lineWidth = 1.5;
    mapContext.setLineDash([2, 3]);
    mapContext.stroke();
    mapContext.setLineDash([]);
    mapContext.font = '7px "DM Mono", monospace';
    mapContext.fillStyle = "rgba(174, 223, 208, 0.86)";
    mapContext.fillText("LAND", site.x - 12, site.y + 3);
  }
}

function drawMapLabels() {
  mapContext.fillStyle = "rgba(221, 224, 199, 0.72)";
  mapContext.font = '10px "DM Mono", monospace';
  mapContext.fillText("N", 19, 24);
  mapContext.beginPath();
  mapContext.moveTo(23, 31);
  mapContext.lineTo(23, 47);
  mapContext.strokeStyle = "rgba(211, 239, 131, 0.8)";
  mapContext.lineWidth = 1;
  mapContext.stroke();

  mapContext.fillStyle = "rgba(232, 194, 146, 0.88)";
  mapContext.font = '9px "DM Mono", monospace';
  mapContext.fillText(levels[levelIndex].mapLabel, 430, 40);
  mapContext.fillStyle = "rgba(192, 197, 174, 0.62)";
  mapContext.fillText(`${levels[levelIndex].name} ACCESS TRACK`, 50, 440);
}

function drawBase() {
  mapContext.beginPath();
  mapContext.arc(baseLocation.x, baseLocation.y, 22, 0, Math.PI * 2);
  mapContext.fillStyle = "rgba(211, 239, 131, 0.08)";
  mapContext.fill();
  mapContext.strokeStyle = "rgba(211, 239, 131, 0.7)";
  mapContext.lineWidth = 1;
  mapContext.stroke();
  mapContext.strokeRect(baseLocation.x - 12, baseLocation.y - 12, 24, 24);
  mapContext.beginPath();
  mapContext.moveTo(baseLocation.x - 7, baseLocation.y);
  mapContext.lineTo(baseLocation.x + 7, baseLocation.y);
  mapContext.moveTo(baseLocation.x, baseLocation.y - 7);
  mapContext.lineTo(baseLocation.x, baseLocation.y + 7);
  mapContext.stroke();
  mapContext.font = '9px "DM Mono", monospace';
  mapContext.fillStyle = "#d3ef83";
  mapContext.fillText("DRONE BASE", baseLocation.x - 32, baseLocation.y + 34);
}

function drawDrone() {
  if (drone.airborne) {
    mapContext.beginPath();
    mapContext.moveTo(baseLocation.x, baseLocation.y);
    mapContext.lineTo(drone.x, drone.y);
    mapContext.setLineDash([3, 7]);
    mapContext.strokeStyle = "rgba(211, 239, 131, 0.3)";
    mapContext.lineWidth = 1;
    mapContext.stroke();
    mapContext.setLineDash([]);
  }

  mapContext.save();
  mapContext.translate(drone.x, drone.y);
  mapContext.rotate(Math.atan2(drone.headingY, drone.headingX));
  mapContext.strokeStyle = drone.crashed || drone.battery <= 20 ? "#ec9363" : "#d3ef83";
  mapContext.fillStyle = drone.airborne ? "rgba(211, 239, 131, 0.2)" : "rgba(211, 239, 131, 0.1)";
  mapContext.lineWidth = 2;
  mapContext.beginPath();
  mapContext.arc(0, 0, drone.airborne ? 9 : 8, 0, Math.PI * 2);
  mapContext.fill();
  mapContext.stroke();
  mapContext.beginPath();
  mapContext.moveTo(-5, -4);
  mapContext.lineTo(5, 4);
  mapContext.moveTo(-5, 4);
  mapContext.lineTo(5, -4);
  mapContext.moveTo(-4, 0);
  mapContext.lineTo(5, 0);
  mapContext.stroke();
  for (const side of [-1, 1]) {
    for (const forward of [-1, 1]) {
      mapContext.beginPath();
      mapContext.arc(forward * 5, side * 4, 1.7, 0, Math.PI * 2);
      mapContext.fillStyle = "#d3ef83";
      mapContext.fill();
    }
  }
  mapContext.restore();

  mapContext.font = '9px "DM Mono", monospace';
  mapContext.fillStyle = drone.battery <= 20 ? "#ec9363" : "#e8e7dc";
  const droneLabel = drone.crashed
    ? "UAV 01 / CRASHED"
    : drone.battery <= 0
      ? "UAV 01 / EMERGENCY LANDED"
    : drone.airborne
      ? "UAV 01 / AIRBORNE"
      : "UAV 01 / DOCKED";
  mapContext.fillText(droneLabel, drone.x + 14, drone.y - 10);
}

function drawSensor(sensor) {
  mapContext.beginPath();
  mapContext.arc(sensor.x, sensor.y, levels[levelIndex].sensorRange, 0, Math.PI * 2);
  mapContext.fillStyle = "rgba(211, 239, 131, 0.045)";
  mapContext.fill();
  mapContext.strokeStyle = "rgba(211, 239, 131, 0.38)";
  mapContext.lineWidth = 1;
  mapContext.setLineDash([4, 6]);
  mapContext.stroke();
  mapContext.setLineDash([]);

  mapContext.beginPath();
  mapContext.arc(sensor.x, sensor.y, 13, 0, Math.PI * 2);
  mapContext.fillStyle = "rgba(211, 239, 131, 0.16)";
  mapContext.fill();
  mapContext.strokeStyle = "#d3ef83";
  mapContext.lineWidth = 2;
  mapContext.stroke();
  mapContext.fillStyle = "#e8e7dc";
  mapContext.font = '9px "DM Mono", monospace';
  mapContext.textAlign = "center";
  mapContext.fillText(`POD 0${sensors.indexOf(sensor) + 1}`, sensor.x, sensor.y + 3);
  mapContext.textAlign = "start";
}

function drawFire() {
  if (!fire.active) return;
  if (phase === "monitoring" && !fire.visible) {
    if (fire.age < 1) return;
    for (let ring = 3; ring > 0; ring -= 1) {
      mapContext.beginPath();
      mapContext.arc(fire.x + ring * 3, fire.y - ring * 7, ring * 7 + fire.age, 0, Math.PI * 2);
      mapContext.fillStyle = `rgba(174, 178, 153, ${0.08 + ring * 0.025})`;
      mapContext.fill();
    }
    mapContext.font = '9px "DM Mono", monospace';
    mapContext.fillStyle = "#e6d5b3";
    mapContext.fillText("UNCONFIRMED SMOKE", fire.x + 17, fire.y - 17);
    return;
  }

  const pulse = 1 + Math.sin(performance.now() * 0.006) * 0.12;
  const radius = (phase === "responding" || phase === "won") ? 11 : 9 + fire.age * 0.55;

  mapContext.beginPath();
  mapContext.arc(fire.x, fire.y, Math.min(65, radius * 2.7), 0, Math.PI * 2);
  mapContext.fillStyle = "rgba(226, 100, 52, 0.13)";
  mapContext.fill();
  mapContext.beginPath();
  mapContext.arc(fire.x, fire.y, radius * pulse, 0, Math.PI * 2);
  mapContext.fillStyle = "#f08c54";
  mapContext.fill();
  mapContext.beginPath();
  mapContext.arc(fire.x, fire.y, radius * 0.43, 0, Math.PI * 2);
  mapContext.fillStyle = "#ffd589";
  mapContext.fill();
  mapContext.font = '9px "DM Mono", monospace';
  mapContext.fillStyle = "#ffd9af";
  mapContext.fillText(phase === "responding" || phase === "won" ? "RESPONSE TEAM" : "HEAT SIGNATURE", fire.x + 17, fire.y - 14);
}

function updateDeploymentUI() {
  podCountLabel.textContent = String(sensors.length);
  payloadCount.textContent = `${3 - sensors.length} / 3`;
  podSlots.forEach((slot, index) => slot.classList.toggle("is-deployed", index < sensors.length));
  updateBatteryUI();
  updateAltitudeUI();

  const atBase = distance(drone, baseLocation) <= baseRadius;
  const atRechargeSite = atBase || landingSites.some((site) => distance(drone, site) <= landingSiteRadius * 1.4);
  const tooCloseToSensor = sensors.some((sensor) => distance(drone, sensor) < 70);
  dropPodAction.hidden = phase !== "deploy" || drone.airborne;
  dropPodAction.disabled = sensors.length >= 3 || atBase || tooCloseToSensor;
  goHigherButton.disabled = phase !== "deploy" || !drone.airborne || drone.altitude >= maxAltitude;
  goLowerButton.disabled = phase !== "deploy" || !drone.airborne;

  if (phase !== "deploy") {
    const shouldOfferResponse = fire.active && (phase === "monitoring" || phase === "alert");
    operationAction.hidden = !shouldOfferResponse;
    operationAction.disabled = !shouldOfferResponse;
    if (shouldOfferResponse) actionLabel.textContent = "REQUEST RESPONSE TEAM";
    return;
  }

  if (drone.airborne) {
    droneStatus.textContent = "AIRBORNE";
    operationAction.hidden = true;
    mapInstruction.textContent = `AIRBORNE ${drone.altitude} FT — LOWER TO LAND / DROP AT A CLEAR SITE`;
    return;
  }

  droneStatus.textContent = atRechargeSite
    ? drone.battery < 99 ? atBase ? "RECHARGING AT BASE" : "RECHARGING IN FIELD" : atBase ? "LANDED AT BASE" : "LANDED AT FIELD SITE"
    : "LANDED IN FIELD";
  operationAction.hidden = false;
  if (sensors.length === 3) {
    operationAction.disabled = drone.battery < 15;
    actionLabel.textContent = atBase ? "BEGIN MONITORING" : "TAKE OFF / RETURN TO BASE";
    mapInstruction.textContent = atBase
      ? "NETWORK READY — ALL PODS DEPLOYED AND DRONE AT BASE"
      : "ALL PODS DEPLOYED — RETURN TO BASE TO MONITOR";
  } else {
    operationAction.disabled = drone.battery < 15;
    actionLabel.textContent = drone.battery < 15 ? "RECHARGE AT BASE" : "TAKE OFF / CONTINUE FLIGHT";
    mapInstruction.textContent = `LANDED — ${sensors.length} / 3 PODS DEPLOYED — DROP POD WHILE LANDED`;
  }
}

function updateBatteryUI() {
  const battery = Math.ceil(drone.battery);
  batteryLabel.textContent = `${battery}%`;
  batteryFill.style.width = `${drone.battery}%`;
  batteryFill.parentElement.setAttribute("aria-valuenow", String(battery));
  batteryTrack.classList.toggle("is-low", drone.battery <= 20);
}

function updateAltitudeUI() {
  const landed = drone.altitude === 0;
  altitudeLabel.textContent = `${drone.altitude} FT`;
  groundStatus.textContent = drone.crashed ? "CRASHED" : landed ? "LANDED" : "AIRBORNE";
  altitudeFill.style.width = `${(drone.altitude / maxAltitude) * 100}%`;
  altitudeTrack.setAttribute("aria-valuenow", String(drone.altitude));
  altitudeFill.style.background = drone.crashed ? "#ec9363" : "#8ed3c2";
}

function takeOff() {
  if (phase !== "deploy" || drone.airborne || drone.battery < 15) return;
  window.cancelAnimationFrame(rechargeFrame);
  const launchAltitude = 40;
  const launchCollision = findTreeCollision(drone.x, drone.y, launchAltitude);
  if (launchCollision) {
    failOperation("The drone struck a tree while taking off.", true);
    return;
  }
  drone.altitude = launchAltitude;
  drone.airborne = true;
  lastFlightFrame = performance.now();
  heldControls.clear();
  setEvent("DRONE AIRBORNE", "UAV 01 is airborne at 40 feet. Stay above the treetops, then lower to a clear site to land.");
  missionStatus.textContent = "PILOT DRONE TO DEPLOY PODS";
  missionDescription.textContent = "Fly above the canopy, use the side camera to judge your height, and land in a clear area before dropping each pod.";
  hint.textContent = "W / A / S / D TO FLY  •  GO HIGHER / LOWER TO CHANGE ALTITUDE  •  TREES CAN CAUSE A CRASH";
  updateDeploymentUI();
  drawMap();
  flightFrame = window.requestAnimationFrame(updateFlight);
}

function updateFlight(now) {
  if (!drone.airborne || phase !== "deploy") return;
  const elapsed = Math.min((now - lastFlightFrame) / 1000, 0.1);
  lastFlightFrame = now;
  const horizontal = Number(heldControls.has("right")) - Number(heldControls.has("left"));
  const vertical = Number(heldControls.has("down")) - Number(heldControls.has("up"));
  const magnitude = Math.hypot(horizontal, vertical);
  const moving = magnitude > 0;

  if (moving) {
    const directionX = horizontal / magnitude;
    const directionY = vertical / magnitude;
    const nextX = drone.x + directionX * droneSpeed * elapsed;
    const nextY = drone.y + directionY * droneSpeed * elapsed;
    const collision = findTreeCollision(nextX, nextY, drone.altitude, drone.x, drone.y);
    if (collision) {
      drone.x = nextX;
      drone.y = nextY;
      failOperation("The drone crashed into a tree canopy.", true);
      return;
    }
    drone.x = nextX;
    drone.y = nextY;
    rebaseWorldForDrone();
    drone.headingX = directionX;
    drone.headingY = directionY;
    if (cameraMode === "side") loadTerrainProfile();
  }

  drone.battery = Math.max(0, drone.battery - elapsed * (moving ? flightDrainRate : hoverDrainRate));
  updateDeploymentUI();
  drawMap();

  if (drone.battery <= 0) {
    failOperation("The flight battery ran out before the drone returned to base.");
    return;
  }
  flightFrame = window.requestAnimationFrame(updateFlight);
}

function changeAltitude(amount) {
  if (phase !== "deploy" || !drone.airborne) return;
  const nextAltitude = Math.max(0, Math.min(maxAltitude, drone.altitude + amount));
  if (nextAltitude === drone.altitude) return;

  const collision = findTreeCollision(drone.x, drone.y, nextAltitude);
  if (collision) {
    failOperation(nextAltitude === 0
      ? "The drone tried to land in the trees."
      : "The drone hit a tree while changing altitude.", true);
    return;
  }

  drone.altitude = nextAltitude;
  if (drone.altitude === 0) {
    drone.airborne = false;
    window.cancelAnimationFrame(flightFrame);
    flightFrame = 0;
    clearControls();
    if (atRechargeSite()) {
      lastFlightFrame = performance.now();
      const atBase = distance(drone, baseLocation) <= baseRadius;
      setEvent(atBase ? "DRONE LANDED AT BASE" : "DRONE LANDED AT FIELD SITE",
        "UAV 01 is safely landed. Battery is charging while you prepare for the next flight.");
      hint.textContent = atBase ? "LANDED AT BASE  •  BATTERY RECHARGES AUTOMATICALLY" : "LANDED AT A CLEARING  •  BATTERY RECHARGES AUTOMATICALLY";
      rechargeFrame = window.requestAnimationFrame(rechargeFromBase);
    } else {
      setEvent("DRONE LANDED", "Clear landing confirmed. You can drop a sensor pod here or take off to continue.");
      hint.textContent = "LANDED IN A CLEARING  •  DROP A SENSOR POD OR TAKE OFF AGAIN";
    }
  } else {
    setEvent("ALTITUDE UPDATED", `Drone altitude is now ${drone.altitude} feet above ground.`);
  }

  updateDeploymentUI();
  drawMap();
}

function rechargeFromBase(now) {
  if (phase !== "deploy" || drone.airborne || !atRechargeSite() || drone.battery >= 100) return;
  const elapsed = Math.min((now - lastFlightFrame) / 1000, 0.2);
  lastFlightFrame = now;
  drone.battery = Math.min(100, drone.battery + elapsed * rechargeRate);
  updateDeploymentUI();

  if (drone.battery < 100) {
    rechargeFrame = window.requestAnimationFrame(rechargeFromBase);
  } else {
    drone.battery = 100;
    updateDeploymentUI();
    drawMap();
    setEvent("BATTERY CHARGED", "UAV 01 is fully charged and ready for the next sortie.");
  }
}

function atRechargeSite() {
  return distance(drone, baseLocation) <= baseRadius
    || landingSites.some((site) => distance(drone, site) <= landingSiteRadius * 1.4);
}

function dropSensorPod() {
  if (drone.airborne || phase !== "deploy" || sensors.length >= 3) return;
  if (distance(drone, baseLocation) <= baseRadius) {
    setEvent("DEPLOYMENT BLOCKED", "Take off and land in a field clearing before dropping a sensor pod.");
    return;
  }
  if (sensors.some((sensor) => distance(drone, sensor) < 70)) {
    setEvent("DEPLOYMENT BLOCKED", "This pod would overlap the existing sensor network. Take off and land at a new site.");
    return;
  }

  sensors.push({ x: drone.x, y: drone.y });
  setEvent("SENSOR POD DEPLOYED", `Pod 0${sensors.length} is active. ${3 - sensors.length} pod${sensors.length === 2 ? "" : "s"} remaining in the payload.`);
  updateDeploymentUI();
  drawMap();
}

function findTreeCollision(x, y, altitude, fromX = x, fromY = y) {
  const pathX = x - fromX;
  const pathY = y - fromY;
  const pathLengthSquared = pathX * pathX + pathY * pathY;
  return forest.find((tree) => {
    const canopyClearance = tree.size * 4 + 5;
    const collisionRadius = tree.size * 0.39 + 5;
    if (altitude >= canopyClearance) return false;
    const projection = pathLengthSquared === 0
      ? 0
      : Math.max(0, Math.min(1, ((tree.x - fromX) * pathX + (tree.y - fromY) * pathY) / pathLengthSquared));
    const closestX = fromX + pathX * projection;
    const closestY = fromY + pathY * projection;
    return Math.hypot(closestX - tree.x, closestY - tree.y) < collisionRadius;
  });
}

function failOperation(reason, crashed = false) {
  drone.crashed = crashed;
  if (crashed) drone.airborne = false;
  window.cancelAnimationFrame(flightFrame);
  window.cancelAnimationFrame(rechargeFrame);
  window.clearInterval(intervalId);
  intervalId = 0;
  flightFrame = 0;
  rechargeFrame = 0;
  clearControls();
  phase = "lost";
  droneStatus.textContent = crashed ? "CRASHED" : drone.battery === 0 ? "EMERGENCY LANDED" : "OPERATION FAILED";
  if (!crashed && drone.battery === 0) {
    drone.airborne = false;
    drone.altitude = 0;
  }
  phaseLabel.textContent = crashed ? "DRONE CRASH / OPERATION FAILED" : "OPERATION FAILED";
  missionStatus.textContent = crashed ? "DRONE CRASHED" : "MISSION FAILED";
  missionDescription.textContent = reason;
  mapInstruction.textContent = "MISSION FAILED — RESTART THE OPERATION";
  hint.textContent = "MISSION FAILED  •  RESTART TO TRY AGAIN";
  setEvent(crashed ? "AIRCRAFT LOST" : "MISSION FAILED", reason, true);
  operationAction.hidden = true;
  dropPodAction.hidden = true;
  retryAction.hidden = false;
  updateDeploymentUI();
  updateBatteryUI();
  updateAltitudeUI();
  drawMap();
  missionFailedReason.textContent = reason;
  missionFailedFlash.hidden = false;
  window.clearTimeout(missionFlashTimer);
  missionFailedFlash.style.animation = "none";
  void missionFailedFlash.offsetWidth;
  missionFailedFlash.style.animation = "";
  missionFlashTimer = window.setTimeout(() => {
    missionFailedFlash.hidden = true;
  }, 1700);
}

function pressControl(control, event) {
  if (!drone.airborne || phase !== "deploy") return;
  event.preventDefault();
  heldControls.add(control);
  document.querySelector(`[data-control="${control}"]`)?.classList.add("is-pressed");
}

function releaseControl(control) {
  heldControls.delete(control);
  document.querySelector(`[data-control="${control}"]`)?.classList.remove("is-pressed");
}

function clearControls() {
  heldControls.clear();
  document.querySelectorAll("[data-control]").forEach((button) => button.classList.remove("is-pressed"));
}

function setEvent(kicker, text, isAlert = false) {
  eventKicker.textContent = kicker;
  eventMessage.textContent = text;
  eventPanel.classList.toggle("is-alert", isAlert);
}

function startMonitoring() {
  if (phase !== "deploy" || drone.airborne || sensors.length !== 3) return;
  window.cancelAnimationFrame(rechargeFrame);
  phase = "monitoring";
  tick = 0;
  fire.active = false;
  fire.age = 0;
  fire.visible = false;
  fire.x = 0;
  fire.y = 0;
  operationAction.hidden = true;
  dropPodAction.hidden = true;
  phaseLabel.textContent = "MONITORING LIVE";
  missionStatus.textContent = "MONITORING SECTOR";
  missionDescription.textContent = "Watch the live conditions. Sensor pods will flag heat anomalies inside their coverage zones.";
  mapInstruction.textContent = "MONITORING ACTIVE — WATCH FOR ANOMALIES";
  weatherStatus.textContent = "LIVE";
  hint.textContent = "SENSORS ONLINE  •  CLICK VISIBLE SMOKE TO VERIFY A FIRE";
  setEvent("NETWORK ONLINE", "Three field pods are reporting. Conditions are dry and the afternoon wind is rising.");
  updateWeather();
  window.clearInterval(intervalId);
  intervalId = window.setInterval(advanceTime, 1800);
  drawMap();
}

function advanceTime() {
  tick += 1;
  if (fire.active) fire.age += 1;

  updateClock();
  updateWeather();

  if (tick === levels[levelIndex].ignitionTick) {
    const ignition = pickFireLocation();
    fire.x = ignition.x;
    fire.y = ignition.y;
    fire.active = true;
    const detected = sensors.some((sensor) => distance(sensor, fire) <= levels[levelIndex].sensorRange);
    if (detected) {
      confirmFire("SENSOR ALERT", `Thermal anomaly confirmed in the ${describeFireSector()}. Request a response team?`);
    } else {
      setEvent("VISUAL CHECK NEEDED", `Smoke reported in the ${describeFireSector()}. Click its marker on the map to verify.`);
      mapInstruction.textContent = "UNCONFIRMED SMOKE — SCAN THE MAP AND VERIFY";
      hint.textContent = "SMOKE REPORTED IN THE WOODLAND  •  FIND AND VERIFY IT ON THE MAP";
      operationAction.hidden = false;
      operationAction.disabled = false;
      actionLabel.textContent = "REQUEST RESPONSE TEAM";
    }
    drawMap();
  }

  if (phase === "responding" && fire.age >= levels[levelIndex].responseWindow) {
    finishOperation(true);
    return;
  }

  if ((phase === "monitoring" || phase === "alert") && fire.age >= levels[levelIndex].spreadLimit) {
    finishOperation(false);
    return;
  }

  drawMap();
}

function confirmFire(kicker, text) {
  if (phase !== "monitoring") return;
  phase = "alert";
  window.clearInterval(intervalId);
  phaseLabel.textContent = "INCIDENT DETECTED";
  missionStatus.textContent = "POTENTIAL FIRE CONFIRMED";
  missionDescription.textContent = `A heat source has been verified in the ${describeFireSector()}. Decide whether to request an initial response team.`;
  mapInstruction.textContent = "CONFIRMED INCIDENT — SELECT YOUR RESPONSE";
  hint.textContent = "INCIDENT VERIFIED  •  REQUEST A RESPONSE TEAM BEFORE IT SPREADS";
  setEvent(kicker, text, true);
  operationAction.hidden = false;
  operationAction.disabled = false;
  dropPodAction.hidden = true;
  actionLabel.textContent = "REQUEST RESPONSE TEAM";
  drawMap();
}

function requestResponse() {
  if (!fire.active || (phase !== "alert" && phase !== "monitoring")) return;
  phase = "responding";
  phaseLabel.textContent = "TEAM EN ROUTE";
  missionStatus.textContent = "RESPONSE DISPATCHED";
  missionDescription.textContent = "The initial response team is en route. Keep the incident contained until they reach the ridgeline.";
  mapInstruction.textContent = "RESPONSE TEAM EN ROUTE";
  actionLabel.textContent = "RESPONSE TEAM EN ROUTE";
  operationAction.disabled = true;
  setEvent("TEAM DISPATCHED", "Initial response team requested. Estimated arrival in 50 field minutes.", true);
  window.clearInterval(intervalId);
  intervalId = window.setInterval(advanceTime, 1100);
  hint.textContent = "TEAM ETA: 50 FIELD MINUTES  •  KEEP MONITORING THE INCIDENT";
  drawMap();
}

function finishOperation(success) {
  window.clearInterval(intervalId);
  intervalId = 0;
  phase = success ? "won" : "lost";
  phaseLabel.textContent = success ? "INCIDENT CONTAINED" : "OPERATION FAILED";
  missionStatus.textContent = success
    ? levelIndex === levels.length - 1 ? "CAMPAIGN COMPLETE" : "FIRE CONTAINED"
    : "FIRE ESCAPED INITIAL ATTACK";
  missionDescription.textContent = success
    ? levelIndex === levels.length - 1
      ? `All ${levels.length} regions are secure. Your intelligence network caught each fire in time for responders to contain it.`
      : `Sector ${levels[levelIndex].name} is secure. The next operation has a different landscape and a more demanding response window.`
    : "The fire spread beyond the initial response window. Review your sensor coverage and try the operation again.";
  mapInstruction.textContent = success ? "SECTOR SECURE" : "INCIDENT SPREAD BEYOND CONTROL";
  hint.textContent = success ? "OPERATION COMPLETE  •  YOUR EARLY DETECTION PROTECTED THE SECTOR" : "REVIEW COVERAGE AND REDEPLOY YOUR SENSOR NETWORK";
  setEvent(success ? (levelIndex === levels.length - 1 ? "CAMPAIGN COMPLETE" : "MISSION COMPLETE") : "MISSION FAILED", success
    ? levelIndex === levels.length - 1
      ? "Excellent work, operator. You protected every sector in the campaign."
      : "Good work, operator. The next sector brings new terrain, forests, and operational challenges."
    : "No timely response reached the fire. Adjust the placement of your sensor pods.", !success);
  operationAction.hidden = true;
  retryAction.hidden = false;
  retryAction.textContent = success
    ? levelIndex === levels.length - 1 ? "REPLAY CAMPAIGN" : "NEXT LEVEL"
    : "RESTART LEVEL";
  drawMap();
}

function updateWeather() {
  const conditions = levels[levelIndex];
  temperatureLabel.textContent = `${conditions.temperature + Math.min(tick, 16)}°`;
  humidityLabel.textContent = `${Math.max(8, conditions.humidity - tick)}%`;
  windLabel.textContent = String(conditions.wind + Math.min(Math.floor(tick / 2), 13));
}

function pickFireLocation() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const candidate = {
      x: 36 + Math.random() * (mapWidth - 72),
      y: 42 + Math.random() * (mapHeight - 84),
    };
    if (distance(candidate, baseLocation) > 90) return candidate;
  }
  return { x: mapWidth * 0.72, y: mapHeight * 0.32 };
}

function describeFireSector() {
  const column = fire.x < mapWidth / 3 ? "western" : fire.x > mapWidth * 2 / 3 ? "eastern" : "central";
  const row = fire.y < mapHeight / 3 ? "northern" : fire.y > mapHeight * 2 / 3 ? "southern" : "mid";
  return row === "mid" && column === "central" ? "central woodland" : `${row} ${column} woodland`;
}

function updateClock() {
  const totalMinutes = 6 * 60 + tick * 10;
  const hours = String(Math.floor(totalMinutes / 60) % 24).padStart(2, "0");
  const minutes = String(totalMinutes % 60).padStart(2, "0");
  clockLabel.textContent = `DAY 01 / ${hours}:${minutes}`;
}

function distance(first, second) {
  return Math.hypot(first.x - second.x, first.y - second.y);
}

function handleMapClick(event) {
  if (cameraMode !== "top") return;
  const bounds = map.getBoundingClientRect();
  const point = {
    x: ((event.clientX - bounds.left) / bounds.width) * mapWidth,
    y: ((event.clientY - bounds.top) / bounds.height) * mapHeight,
  };

  if ((phase === "monitoring" || phase === "alert") && fire.active) {
    if (distance(point, fire) < 70) {
      fire.visible = true;
      if (phase === "monitoring") {
        confirmFire("VISUAL CONFIRMATION", `You verified smoke in the ${describeFireSector()}. Request a response team?`);
      } else {
        setEvent("VISUAL CONFIRMATION", `Fire location confirmed in the ${describeFireSector()}. Request a response team now.`, true);
      }
      return;
    }

    failOperation("Smoke was reported, but you marked the wrong location.");
  }
}

function resetOperation() {
  window.clearInterval(intervalId);
  window.cancelAnimationFrame(flightFrame);
  window.cancelAnimationFrame(rechargeFrame);
  window.clearTimeout(missionFlashTimer);
  intervalId = 0;
  flightFrame = 0;
  rechargeFrame = 0;
  missionFlashTimer = 0;
  missionFailedFlash.hidden = true;
  sensors.length = 0;
  baseLocation.x = initialBaseLocation.x;
  baseLocation.y = initialBaseLocation.y;
  landingSites.splice(0, landingSites.length, ...initialLandingSites.map((site) => ({ ...site })));
  forest = [];
  regionStep = 0;
  imageryCenter.latitude = levels[levelIndex].latitude
    + (baseLocation.y - mapHeight / 2) * worldMetersPerUnit / 111320;
  imageryCenter.longitude = levels[levelIndex].longitude
    + (mapWidth / 2 - baseLocation.x) * worldMetersPerUnit
      / (111320 * Math.cos(levels[levelIndex].latitude * Math.PI / 180));
  drone.x = baseLocation.x;
  drone.y = baseLocation.y;
  drone.battery = levels[levelIndex].battery;
  drone.altitude = 0;
  drone.airborne = false;
  drone.crashed = false;
  drone.headingX = 1;
  drone.headingY = 0;
  terrainProfile.splice(0, terrainProfile.length);
  terrainProfileRequestAnchor = null;
  terrainProfileRequestId += 1;
  terrainProfileStatus = "not-loaded";
  clearControls();
  phase = "deploy";
  tick = 0;
  fire.active = false;
  fire.age = 0;
  fire.visible = false;
  phaseLabel.textContent = "DEPLOYMENT PHASE";
  clockLabel.textContent = "DAY 01 / 06:00";
  campaignLevelLabel.textContent = `LEVEL ${String(levelIndex + 1).padStart(2, "0")} / ${String(levels.length).padStart(2, "0")}`;
  regionSelect.value = String(levelIndex);
  operationTitle.textContent = levels[levelIndex].title;
  sectorNameLabel.textContent = levels[levelIndex].name;
  missionStatus.textContent = "PILOT DRONE TO DEPLOY PODS";
  missionDescription.textContent = levelIndex === 0
    ? "Fly above the canopy, use the side camera to judge your height, and land in clearings before dropping sensor pods."
    : `Deploy three pods, return to base, and monitor ${levels[levelIndex].name}. Conditions are severe; cover the sector carefully and respond fast.`;
  mapInstruction.textContent = "DRONE AT BASE — TAKE OFF TO BEGIN FLIGHT";
  hint.textContent = "TAKE OFF  •  PILOT WITH W / A / S / D OR ARROW KEYS  •  RETURN TO BASE";
  temperatureLabel.textContent = `${levels[levelIndex].temperature}°`;
  humidityLabel.textContent = `${levels[levelIndex].humidity}%`;
  windLabel.textContent = String(levels[levelIndex].wind);
  weatherStatus.textContent = "FORECAST";
  setEvent("FIELD INTELLIGENCE", levelIndex === 0
    ? "No active incidents. Sensors will report heat anomalies once monitoring begins."
    : `Forecast: ${levels[levelIndex].temperature}°C, ${levels[levelIndex].humidity}% humidity, winds ${levels[levelIndex].wind} km/h. Ignition risk is elevated.`);
  operationAction.hidden = false;
  retryAction.hidden = true;
  retryAction.textContent = "RESTART LEVEL";
  cameraMode = "top";
  cameraToggle.textContent = "CAMERA: TOP-DOWN";
  cameraToggle.setAttribute("aria-pressed", "false");
  if (imageryMode !== "satellite") imageryMode = "simulated";
  imageryToggle.textContent = imageryMode === "satellite" ? "MAP: USGS AERIAL" : "MAP: SIMULATED";
  imageryToggle.setAttribute("aria-pressed", String(imageryMode === "satellite"));
  satelliteMapElement.hidden = imageryMode !== "satellite";
  imageryCredit.hidden = imageryMode !== "satellite";
  map.classList.toggle("is-satellite-overlay", imageryMode === "satellite");
  if (imageryMode === "satellite" && imageryReady) drawImageryTiles();
  populateForest();
  populateLandingSites();
  updateDeploymentUI();
  drawMap();
}

map.addEventListener("click", handleMapClick);
operationAction.addEventListener("click", () => {
  if (fire.active && (phase === "monitoring" || phase === "alert")) {
    requestResponse();
    return;
  }
  if (phase !== "deploy") return;

  if (drone.airborne) return;
  if (sensors.length === 3 && distance(drone, baseLocation) <= baseRadius) {
    startMonitoring();
  } else {
    takeOff();
  }
});
dropPodAction.addEventListener("click", dropSensorPod);
goHigherButton.addEventListener("click", () => changeAltitude(altitudeStep));
goLowerButton.addEventListener("click", () => changeAltitude(-altitudeStep));
cameraToggle.addEventListener("click", () => {
  cameraMode = cameraMode === "top" ? "side" : "top";
  cameraToggle.textContent = cameraMode === "top" ? "CAMERA: TOP-DOWN" : "CAMERA: SIDE VIEW";
  cameraToggle.setAttribute("aria-pressed", String(cameraMode === "side"));
  map.setAttribute("aria-label", cameraMode === "top"
    ? "Forest sector map. Pilot the drone with WASD, arrow keys, or the directional pad."
    : "Side camera showing drone altitude, nearby treetops, and forest floor.");
  if (cameraMode === "side") loadTerrainProfile();
  drawMap();
});
imageryToggle.addEventListener("click", () => {
  if (!imageryReady) return;
  imageryMode = imageryMode === "satellite" ? "simulated" : "satellite";
  satelliteMapElement.hidden = imageryMode !== "satellite";
  imageryCredit.hidden = imageryMode !== "satellite";
  map.classList.toggle("is-satellite-overlay", imageryMode === "satellite");
  imageryToggle.textContent = imageryMode === "satellite" ? "MAP: USGS AERIAL" : "MAP: SIMULATED";
  imageryToggle.setAttribute("aria-pressed", String(imageryMode === "satellite"));
  imageryStatus.hidden = true;
  drawMap();
});
window.initializeFireforceImagery = () => {
  satelliteMapElement.hidden = false;
  drawImageryTiles();
  imageryReady = true;
  imageryMode = "satellite";
  imageryToggle.disabled = false;
  imageryToggle.textContent = "MAP: USGS AERIAL";
  satelliteMapElement.hidden = false;
  imageryCredit.hidden = false;
  map.classList.add("is-satellite-overlay");
  imageryToggle.setAttribute("aria-pressed", "true");
  imageryStatus.hidden = true;
  drawMap();
};
retryAction.addEventListener("click", () => {
  if (phase === "won") {
    levelIndex = levelIndex === levels.length - 1 ? 0 : levelIndex + 1;
  }
  resetOperation();
});
regionSelect.addEventListener("change", () => {
  const nextLevelIndex = Number(regionSelect.value);
  if (!Number.isInteger(nextLevelIndex) || !levels[nextLevelIndex]) {
    regionSelect.value = String(levelIndex);
    return;
  }
  if (nextLevelIndex === levelIndex) return;

  const operationHasProgress = phase !== "deploy"
    || drone.airborne
    || sensors.length > 0
    || tick > 0
    || distance(drone, baseLocation) > 1;
  if (operationHasProgress
    && !window.confirm("Switching regions will restart this operation. Continue?")) {
    regionSelect.value = String(levelIndex);
    return;
  }

  levelIndex = nextLevelIndex;
  resetOperation();
});
window.addEventListener("start-solo-operation", resetOperation);
window.addEventListener("stop-solo-operation", () => {
  window.clearInterval(intervalId);
  window.cancelAnimationFrame(flightFrame);
  window.cancelAnimationFrame(rechargeFrame);
  flightFrame = 0;
  rechargeFrame = 0;
  clearControls();
});
window.addEventListener("resize", () => {
  drawMap();
  if (imageryMode === "satellite" && imageryReady) drawImageryTiles();
});

const keyControls = {
  ArrowUp: "up",
  w: "up",
  ArrowLeft: "left",
  a: "left",
  ArrowDown: "down",
  s: "down",
  ArrowRight: "right",
  d: "right",
};

window.addEventListener("keydown", (event) => {
  if (event.key.toLowerCase() === "r") {
    changeAltitude(altitudeStep);
    return;
  }
  if (event.key.toLowerCase() === "f") {
    changeAltitude(-altitudeStep);
    return;
  }
  const control = keyControls[event.key] || keyControls[event.key.toLowerCase()];
  if (!control || !drone.airborne || phase !== "deploy") return;
  pressControl(control, event);
});

window.addEventListener("keyup", (event) => {
  const control = keyControls[event.key];
  if (control) releaseControl(control);
});

window.addEventListener("blur", clearControls);

document.querySelectorAll("[data-control]").forEach((button) => {
  const control = button.dataset.control;
  button.addEventListener("pointerdown", (event) => {
    pressControl(control, event);
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener("pointerup", () => releaseControl(control));
  button.addEventListener("pointercancel", () => releaseControl(control));
  button.addEventListener("lostpointercapture", () => releaseControl(control));
});

resetOperation();
