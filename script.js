const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const screens = document.querySelectorAll('.screen');
const playBtn = document.getElementById('playBtn');
const levelsBtn = document.getElementById('levelsBtn');
const levelsGrid = document.getElementById('levelsGrid');
const howToPlayBtn = document.getElementById('howToPlayBtn');
const settingsBtn = document.getElementById('settingsBtn');
const soundToggleBtn = document.getElementById('soundToggleBtn');
const widerWindowToggleBtn = document.getElementById('widerWindowToggleBtn');
const slowLightToggleBtn = document.getElementById('slowLightToggleBtn');
const backButtons = document.querySelectorAll('.back-btn');
const ringButtonsContainer = document.getElementById('ringButtons');
const irisSlider = document.getElementById('irisSlider');
const irisMinusBtn = document.getElementById('irisMinusBtn');
const irisPlusBtn = document.getElementById('irisPlusBtn');
const captureBtn = document.getElementById('captureBtn');
const captureMessage = document.getElementById('captureMessage');
const lightBarFill = document.getElementById('lightBarFill');
const hudLevel = document.getElementById('hudLevel');
const hudTime = document.getElementById('hudTime');
const hudCaptures = document.getElementById('hudCaptures');
const hudScore = document.getElementById('hudScore');
const hudCombo = document.getElementById('hudCombo');
const exitBtn = document.getElementById('exitBtn');
const retryBtn = document.getElementById('retryBtn');
const menuBtn = document.getElementById('menuBtn');
const resultScore = document.getElementById('resultScore');
const resultTimeBonus = document.getElementById('resultTimeBonus');
const resultRetryBtn = document.getElementById('resultRetryBtn');
const resultMenuBtn = document.getElementById('resultMenuBtn');

let lastTime = 0;
let animationFrameId = null;
let isGameRunning = false;

const MIN_RINGS = 2;
const MAX_RINGS = 5;
const IRIS_MIN = 0;
const IRIS_MAX = 1;
const TARGET_MIN = 0.2;
const TARGET_MAX = 0.85;
const IRIS_STEP = 0.02;
const CAPTURE_POINTS = 100;
const COMBO_BONUS = 25;

let score = 0;
let combo = 0;
let levelComplete = false;
let timeBonusAwarded = false;
let pendingTimeouts = [];

function clearPendingTimeouts() {
  pendingTimeouts.forEach((id) => clearTimeout(id));
  pendingTimeouts = [];
}

function getCapturedCount() {
  return rings.filter((r) => r.captured).length;
}

function updateHud() {
  const levelConfig = getCurrentLevelConfig();
  if (hudLevel) {
    hudLevel.textContent = levelConfig.name || `Level ${currentLevelIndex + 1}`;
  }
  if (hudTime) {
    hudTime.textContent = `${Math.ceil(remainingTime)}s`;
  }
  if (hudCaptures) {
    hudCaptures.textContent = `${getCapturedCount()}/${rings.length}`;
  }
  if (hudScore) {
    hudScore.textContent = `${score}`;
  }
  if (hudCombo) {
    hudCombo.textContent = `${combo}`;
  }
}

function resetLevelState() {
  clearPendingTimeouts();
  const levelConfig = getCurrentLevelConfig();
  rings = Array.from({ length: levelConfig.ringCount }, (_, i) => ({
    iris: 0.5,
    target: randomTarget(),
    silhouette: SILHOUETTES[i % SILHOUETTES.length],
    captured: false
  }));
  selectedRingIndex = 0;
  beatPhase = 0;
  score = 0;
  combo = 0;
  levelComplete = false;
  timeBonusAwarded = false;
  charcoalPiece = null;
  charcoalSpawnTimer = 0;
  captureGlows = [];
  setCaptureMessage('');
  renderRingButtons();
  syncIrisSlider();
  resetTimer();
  updateHud();
}

const LEVEL_CONFIGS = [
  { name: 'Level 1: First Spark', ringCount: 2, beatSpeed: 0.70, captureWindow: 0.36, baseTime: 60, hazards: false, linkedRight: false, charcoalDrop: false },
  { name: 'Level 2: Twin Gates', ringCount: 3, beatSpeed: 0.85, captureWindow: 0.26, baseTime: 70, hazards: false, linkedRight: true, charcoalDrop: false },
  { name: 'Level 3: Ember Fall', ringCount: 3, beatSpeed: 1.00, captureWindow: 0.22, baseTime: 75, hazards: false, linkedRight: false, charcoalDrop: true },
  { name: 'Level 4: Linked Forge', ringCount: 4, beatSpeed: 1.15, captureWindow: 0.18, baseTime: 90, hazards: false, linkedRight: true, charcoalDrop: false },
  { name: 'Level 5: Grand Aperture', ringCount: 5, beatSpeed: 1.30, captureWindow: 0.14, baseTime: 110, hazards: true, linkedRight: true, charcoalDrop: true }
];

const BEST_SCORES_KEY = 'emberApertureBestScores';

function loadBestScores() {
  const defaults = LEVEL_CONFIGS.map(() => 0);
  try {
    const saved = localStorage.getItem(BEST_SCORES_KEY);
    if (!saved) {
      return defaults;
    }
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) {
      return defaults;
    }
    return defaults.map((fallback, i) => {
      const value = Number(parsed[i]);
      return Number.isFinite(value) && value > 0 ? value : fallback;
    });
  } catch (err) {
    return defaults;
  }
}

function saveBestScores() {
  try {
    localStorage.setItem(BEST_SCORES_KEY, JSON.stringify(bestScores));
  } catch (err) {
    // Ignore missing or blocked localStorage.
  }
}

let bestScores = loadBestScores();

let currentLevelIndex = 0;
let beatPhase = 0;
let totalTime = 0;
let remainingTime = 0;
let charcoalPiece = null;
let charcoalSpawnTimer = 0;
let captureGlows = [];
const CHARCOAL_SPAWN_INTERVAL = 2.6;
const CHARCOAL_SPEED = 95;
const CHARCOAL_PENALTY_SECONDS = 4;

function getLevelTotalTime() {
  const { baseTime } = getCurrentLevelConfig();
  const extraRings = Math.max(0, rings.length - 2);
  return baseTime + extraRings * 10;
}

function updateLightBar() {
  if (!lightBarFill) {
    return;
  }
  const ratio = totalTime > 0 ? Math.max(0, Math.min(1, remainingTime / totalTime)) : 0;
  lightBarFill.style.width = `${ratio * 100}%`;
}

function resetTimer() {
  totalTime = getLevelTotalTime();
  remainingTime = totalTime;
  updateLightBar();
}

const SETTINGS_KEY = 'emberApertureSessionSettings';

function loadSessionSettings() {
  const defaults = {
    sound: true,
    widerBeatWindow: false,
    slowLightFade: false
  };
  try {
    const saved = sessionStorage.getItem(SETTINGS_KEY);
    if (!saved) {
      return defaults;
    }
    const parsed = JSON.parse(saved);
    return {
      sound: typeof parsed.sound === 'boolean' ? parsed.sound : defaults.sound,
      widerBeatWindow: typeof parsed.widerBeatWindow === 'boolean' ? parsed.widerBeatWindow : defaults.widerBeatWindow,
      slowLightFade: typeof parsed.slowLightFade === 'boolean' ? parsed.slowLightFade : defaults.slowLightFade
    };
  } catch (err) {
    return defaults;
  }
}

const settings = loadSessionSettings();
let audioCtx = null;

function saveSessionSettings() {
  try {
    sessionStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    // Ignore sessionStorage errors.
  }
}

function playTone(frequency, duration = 0.12, type = 'sine') {
  if (!settings.sound) {
    return;
  }
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      return;
    }
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
      audioCtx.resume().catch(() => {});
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (err) {
    // Keep game running if audio fails or is unavailable.
  }
}

function updateToggleButton(btn, isOn) {
  if (!btn) {
    return;
  }
  btn.textContent = isOn ? 'On' : 'Off';
  btn.setAttribute('aria-pressed', String(isOn));
  btn.classList.toggle('is-on', isOn);
}

function updateSettingButtons() {
  updateToggleButton(soundToggleBtn, settings.sound);
  updateToggleButton(widerWindowToggleBtn, settings.widerBeatWindow);
  updateToggleButton(slowLightToggleBtn, settings.slowLightFade);
}

function getCurrentLevelConfig() {
  return LEVEL_CONFIGS[currentLevelIndex] || LEVEL_CONFIGS[0];
}

function isInCaptureWindow() {
  const { captureWindow } = getCurrentLevelConfig();
  const effectiveWindow = settings.widerBeatWindow
    ? Math.min(0.8, captureWindow + 0.14)
    : captureWindow;
  const half = effectiveWindow / 2;
  return beatPhase <= half || beatPhase >= 1 - half;
}

function randomTarget() {
  return TARGET_MIN + Math.random() * (TARGET_MAX - TARGET_MIN);
}

const SILHOUETTES = ['anvil', 'hammer', 'tongs'];

let rings = [
  { iris: 0.72, target: randomTarget(), silhouette: 'anvil', captured: false },
  { iris: 0.45, target: randomTarget(), silhouette: 'hammer', captured: false },
  { iris: 0.60, target: randomTarget(), silhouette: 'tongs', captured: false }
];

let selectedRingIndex = 0;
let ringPositions = [];

function setRingCount(count) {
  const clamped = Math.max(MIN_RINGS, Math.min(MAX_RINGS, Math.round(count)));
  rings = Array.from({ length: clamped }, (_, i) => ({
    iris: rings[i] ? rings[i].iris : 0.6,
    target: rings[i] ? rings[i].target : randomTarget(),
    silhouette: rings[i] ? rings[i].silhouette : SILHOUETTES[i % SILHOUETTES.length],
    captured: rings[i] ? Boolean(rings[i].captured) : false
  }));
  if (selectedRingIndex >= clamped) {
    selectedRingIndex = clamped - 1;
  }
  renderRingButtons();
  syncIrisSlider();
}

function syncIrisSlider() {
  if (!irisSlider || !rings[selectedRingIndex]) {
    return;
  }
  irisSlider.value = Math.round(rings[selectedRingIndex].iris * 100);
}

function setSelectedIris(value) {
  const ring = rings[selectedRingIndex];
  if (!ring || ring.captured) {
    syncIrisSlider();
    return;
  }
  const prevIris = ring.iris;
  const nextIris = Math.max(IRIS_MIN, Math.min(IRIS_MAX, value));
  const delta = nextIris - prevIris;
  ring.iris = nextIris;

  if (delta !== 0 && getCurrentLevelConfig().linkedRight) {
    const rightRing = rings[selectedRingIndex + 1];
    if (rightRing && !rightRing.captured) {
      rightRing.iris = Math.max(IRIS_MIN, Math.min(IRIS_MAX, rightRing.iris + delta));
    }
  }

  syncIrisSlider();
}

function adjustSelectedIris(delta) {
  const ring = rings[selectedRingIndex];
  if (!ring) {
    return;
  }
  setSelectedIris(ring.iris + delta);
}

function selectRing(index) {
  if (rings.length === 0) {
    return;
  }
  const nextIndex = ((index % rings.length) + rings.length) % rings.length;
  if (charcoalPiece && nextIndex !== charcoalPiece.ringIndex) {
    charcoalPiece = null;
    charcoalSpawnTimer = 0;
    setCaptureMessage('Charcoal dodged!');
  }
  selectedRingIndex = nextIndex;
  updateRingButtonStates();
  syncIrisSlider();
}

function renderRingButtons() {
  if (!ringButtonsContainer) {
    return;
  }
  ringButtonsContainer.innerHTML = '';
  rings.forEach((_, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ring-btn' + (i === selectedRingIndex ? ' selected' : '');
    btn.textContent = `Ring ${i + 1}`;
    btn.addEventListener('click', () => selectRing(i));
    ringButtonsContainer.appendChild(btn);
  });
}

function updateRingButtonStates() {
  if (!ringButtonsContainer) {
    return;
  }
  const buttons = ringButtonsContainer.querySelectorAll('.ring-btn');
  buttons.forEach((btn, i) => {
    btn.classList.toggle('selected', i === selectedRingIndex);
  });
}

function isRingSharp(ring) {
  const diff = Math.abs(ring.iris - ring.target);
  const blur = Math.max(0, Math.min(1, diff / 0.35));
  return blur <= 0.04;
}

function setCaptureMessage(text) {
  if (captureMessage) {
    captureMessage.textContent = text;
  }
}

function selectNextUncapturedRing() {
  for (let offset = 1; offset <= rings.length; offset++) {
    const nextIndex = (selectedRingIndex + offset) % rings.length;
    if (!rings[nextIndex].captured) {
      selectRing(nextIndex);
      return;
    }
  }
}

function completeLevel() {
  if (levelComplete) {
    return;
  }
  if (rings.length < MIN_RINGS || getCapturedCount() !== rings.length) {
    return;
  }
  levelComplete = true;
  stopGameLoop();

  let timeBonus = 0;
  if (!timeBonusAwarded) {
    timeBonus = Math.round(remainingTime) * 10;
    score += timeBonus;
    timeBonusAwarded = true;
  }

  if (score > bestScores[currentLevelIndex]) {
    bestScores[currentLevelIndex] = score;
    saveBestScores();
  }

  const resultHeading = document.querySelector('#resultScreen .heading');
  const isFinalLevel = currentLevelIndex === LEVEL_CONFIGS.length - 1;
  if (resultHeading) {
    resultHeading.textContent = isFinalLevel ? 'Game complete' : 'Level Complete';
  }

  if (resultScore) {
    resultScore.textContent = `Score: ${score}`;
  }
  if (resultTimeBonus) {
    resultTimeBonus.textContent = `Time Bonus: +${timeBonus}`;
  }

  showScreen('resultScreen');

  if (isFinalLevel) {
    const returnId = setTimeout(() => {
      showScreen('titleScreen');
    }, 1000);
    pendingTimeouts.push(returnId);
  }
}

function attemptCapture() {
  const ring = rings[selectedRingIndex];
  if (!ring || ring.captured || levelComplete) {
    return;
  }

  const sharp = isRingSharp(ring);
  const onBeat = isInCaptureWindow();

  if (!sharp && !onBeat) {
    combo = 0;
    playTone(180, 0.16, 'triangle');
    setCaptureMessage('Too blurry and off-beat.');
    updateHud();
    return;
  }
  if (!sharp) {
    combo = 0;
    playTone(180, 0.16, 'triangle');
    setCaptureMessage('Too blurry — sharpen the silhouette first.');
    updateHud();
    return;
  }
  if (!onBeat) {
    combo = 0;
    playTone(180, 0.16, 'triangle');
    setCaptureMessage('Off-beat — wait for the beat circle to glow.');
    updateHud();
    return;
  }

  ring.captured = true;
  combo += 1;
  playTone(440 + (combo - 1) * 60, 0.14, 'sine');
  const pos = ringPositions[selectedRingIndex];
  if (pos) {
    captureGlows.push({
      cx: pos.cx,
      cy: pos.cy,
      radius: pos.outerRadius * 0.9,
      alpha: 0.95
    });
  }
  const gained = CAPTURE_POINTS + (combo - 1) * COMBO_BONUS;
  score += gained;
  setCaptureMessage(`Captured! +${gained}`);
  updateHud();

  if (getCapturedCount() === rings.length) {
    completeLevel();
    return;
  }

  selectNextUncapturedRing();
}

function getRingStatusLabel(ring, isSelected) {
  if (ring.captured) {
    return 'Captured';
  }
  if (isRingSharp(ring)) {
    return 'Sharp';
  }
  if (isSelected) {
    return 'Selected';
  }
  return 'Blurry';
}

function drawAnvilSilhouette(size) {
  const s = size * 0.5;
  ctx.beginPath();
  // Top face and horn
  ctx.moveTo(-s * 1.05, -s * 0.18);
  ctx.lineTo(-s * 0.42, -s * 0.32);
  ctx.lineTo(s * 0.78, -s * 0.32);
  ctx.lineTo(s * 0.78, -s * 0.06);
  ctx.lineTo(s * 0.34, 0);
  // Waist
  ctx.lineTo(s * 0.24, s * 0.28);
  // Base right
  ctx.lineTo(s * 0.66, s * 0.52);
  ctx.lineTo(s * 0.66, s * 0.66);
  ctx.lineTo(-s * 0.56, s * 0.66);
  ctx.lineTo(-s * 0.56, s * 0.52);
  // Base left to waist
  ctx.lineTo(-s * 0.18, s * 0.28);
  ctx.lineTo(-s * 0.26, 0);
  ctx.lineTo(-s * 0.48, -s * 0.04);
  ctx.closePath();
  ctx.fill();
}

function drawHammerSilhouette(size) {
  const s = size * 0.5;
  ctx.beginPath();
  // Hammer head
  ctx.rect(-s * 0.52, -s * 0.66, s * 1.04, s * 0.40);
  // Handle
  ctx.rect(-s * 0.11, -s * 0.26, s * 0.22, s * 0.96);
  ctx.fill();
}

function drawTongsSilhouette(size) {
  const s = size * 0.5;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = s * 0.18;
  ctx.strokeStyle = ctx.fillStyle;

  // Left arm (crosses through pivot)
  ctx.beginPath();
  ctx.moveTo(-s * 0.42, s * 0.68);
  ctx.lineTo(0, -s * 0.08);
  ctx.quadraticCurveTo(s * 0.32, -s * 0.36, s * 0.18, -s * 0.68);
  ctx.stroke();

  // Right arm (crosses through pivot)
  ctx.beginPath();
  ctx.moveTo(s * 0.42, s * 0.68);
  ctx.lineTo(0, -s * 0.08);
  ctx.quadraticCurveTo(-s * 0.32, -s * 0.36, -s * 0.18, -s * 0.68);
  ctx.stroke();

  // Pivot rivet
  ctx.beginPath();
  ctx.arc(0, -s * 0.08, s * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSilhouetteShape(type, size) {
  if (type === 'hammer') {
    drawHammerSilhouette(size);
  } else if (type === 'tongs') {
    drawTongsSilhouette(size);
  } else {
    drawAnvilSilhouette(size);
  }
}

function drawSilhouette(cx, cy, size, type, iris, target) {
  const diff = Math.abs(iris - target);
  const blur = Math.max(0, Math.min(1, diff / 0.35));

  ctx.save();
  if (blur <= 0.04) {
    // Sharp: one solid shape
    ctx.translate(cx, cy);
    ctx.fillStyle = '#f7ead7';
    drawSilhouetteShape(type, size);
  } else {
    // Blurry: overlapping offset copies that converge as iris nears target
    const spread = blur * size * 0.22;
    const offsets = [
      { dx: -spread, dy: -spread * 0.45, color: 'rgba(184, 156, 230, 0.38)' },
      { dx: spread, dy: spread * 0.45, color: 'rgba(255, 107, 43, 0.38)' },
      { dx: spread * 0.35, dy: -spread * 0.6, color: 'rgba(247, 234, 215, 0.32)' },
      { dx: -spread * 0.35, dy: spread * 0.6, color: 'rgba(247, 234, 215, 0.32)' },
      { dx: 0, dy: 0, color: 'rgba(247, 234, 215, 0.52)' }
    ];

    offsets.forEach((copy) => {
      ctx.save();
      ctx.translate(cx + copy.dx, cy + copy.dy);
      ctx.fillStyle = copy.color;
      drawSilhouetteShape(type, size);
      ctx.restore();
    });
  }
  ctx.restore();
}

function drawHexagonPath(x, y, radius) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    const vx = x + Math.cos(angle) * radius;
    const vy = y + Math.sin(angle) * radius;
    if (i === 0) {
      ctx.moveTo(vx, vy);
    } else {
      ctx.lineTo(vx, vy);
    }
  }
  ctx.closePath();
}

function drawApertureRing(cx, cy, outerRadius, iris, silhouette = 'anvil', target = iris, isSelected = false) {
  const clampedIris = Math.max(0, Math.min(1, iris));
  const innerRadius = outerRadius * 0.84;
  const maxOpening = innerRadius * 0.86;
  const openingRadius = Math.max(0, maxOpening * clampedIris);

  // Highlight selected ring
  if (isSelected) {
    ctx.save();
    drawHexagonPath(cx, cy, outerRadius + 7);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#f7ead7';
    ctx.shadowColor = '#ff6b2b';
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.restore();
  }

  // Outer hexagon frame
  drawHexagonPath(cx, cy, outerRadius);
  ctx.fillStyle = '#2a183d';
  ctx.fill();
  ctx.lineWidth = isSelected ? 4 : 3;
  ctx.strokeStyle = '#ff6b2b';
  ctx.stroke();

  // Clip shutter blades inside the inner hexagon
  ctx.save();
  drawHexagonPath(cx, cy, innerRadius);
  ctx.fillStyle = '#181022';
  ctx.fill();
  ctx.clip();

  // Draw 6 shutter blades around the circular opening
  const bladeCount = 6;
  const bladeDepth = outerRadius;
  const twist = (1 - clampedIris) * 0.55;

  for (let i = 0; i < bladeCount; i++) {
    const baseAngle = (Math.PI * 2 * i) / bladeCount + twist;
    const nextAngle = (Math.PI * 2 * (i + 1)) / bladeCount + twist;

    const ix1 = cx + Math.cos(baseAngle) * openingRadius;
    const iy1 = cy + Math.sin(baseAngle) * openingRadius;
    const ox1 = cx + Math.cos(baseAngle + 0.35) * bladeDepth;
    const oy1 = cy + Math.sin(baseAngle + 0.35) * bladeDepth;
    const ox2 = cx + Math.cos(nextAngle + 0.35) * bladeDepth;
    const oy2 = cy + Math.sin(nextAngle + 0.35) * bladeDepth;
    const ix2 = cx + Math.cos(nextAngle) * openingRadius;
    const iy2 = cy + Math.sin(nextAngle) * openingRadius;

    ctx.beginPath();
    ctx.moveTo(ix1, iy1);
    ctx.lineTo(ox1, oy1);
    ctx.lineTo(ox2, oy2);
    ctx.lineTo(ix2, iy2);
    ctx.closePath();

    ctx.fillStyle = i % 2 === 0 ? '#3b2552' : '#311e45';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#b89ce6';
    ctx.stroke();
  }

  // Circular opening cutout and rim
  if (openingRadius > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, openingRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#1a1614';
    ctx.fill();

    // Draw silhouette inside the circular opening
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, openingRadius, 0, Math.PI * 2);
    ctx.clip();
    drawSilhouette(cx, cy, innerRadius * 0.65, silhouette, clampedIris, target);
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, openingRadius, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ff6b2b';
    ctx.stroke();
  }

  ctx.restore();
}

function drawBeatCircle() {
  const cx = canvas.width / 2;
  const cy = canvas.height - 46;
  const baseRadius = 22;
  const active = isInCaptureWindow();

  // Smooth pulse peaking at beatPhase === 0 / 1
  const pulse = (Math.cos(beatPhase * Math.PI * 2) + 1) / 2;
  const currentRadius = baseRadius * (0.65 + pulse * 0.55);

  ctx.save();
  // Outer guide ring
  ctx.beginPath();
  ctx.arc(cx, cy, baseRadius * 1.15, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = active ? '#ff6b2b' : '#b89ce6';
  ctx.stroke();

  // Pulsing beat circle
  ctx.beginPath();
  ctx.arc(cx, cy, currentRadius, 0, Math.PI * 2);
  if (active) {
    ctx.fillStyle = '#ff6b2b';
    ctx.shadowColor = '#ff6b2b';
    ctx.shadowBlur = 24;
  } else {
    ctx.fillStyle = '#3b2552';
  }
  ctx.fill();

  if (active) {
    ctx.beginPath();
    ctx.arc(cx, cy, currentRadius * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = '#f7ead7';
    ctx.fill();
  }
  ctx.restore();
}

function drawCharcoal() {
  if (!charcoalPiece) {
    return;
  }
  const { x, y, radius } = charcoalPiece;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(-radius, -radius * 0.2);
  ctx.lineTo(-radius * 0.4, -radius);
  ctx.lineTo(radius * 0.7, -radius * 0.6);
  ctx.lineTo(radius, radius * 0.3);
  ctx.lineTo(radius * 0.2, radius);
  ctx.lineTo(-radius * 0.8, radius * 0.6);
  ctx.closePath();
  ctx.fillStyle = '#1c171b';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ff6b2b';
  ctx.stroke();

  // Glowing ember crack
  ctx.beginPath();
  ctx.moveTo(-radius * 0.3, -radius * 0.2);
  ctx.lineTo(radius * 0.1, radius * 0.15);
  ctx.lineTo(radius * 0.4, -radius * 0.1);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#ff6b2b';
  ctx.stroke();
  ctx.restore();
}

function updateCharcoal(dt) {
  if (!getCurrentLevelConfig().charcoalDrop || levelComplete) {
    return;
  }

  if (!charcoalPiece) {
    charcoalSpawnTimer += dt;
    if (charcoalSpawnTimer >= CHARCOAL_SPAWN_INTERVAL) {
      const targetRing = rings[selectedRingIndex];
      const pos = ringPositions[selectedRingIndex];
      if (targetRing && !targetRing.captured && pos) {
        charcoalPiece = {
          ringIndex: selectedRingIndex,
          x: pos.cx,
          y: 18,
          radius: 14,
          speed: CHARCOAL_SPEED
        };
        charcoalSpawnTimer = 0;
      }
    }
    return;
  }

  charcoalPiece.y += charcoalPiece.speed * dt;
  const pos = ringPositions[charcoalPiece.ringIndex];
  const hitY = pos ? pos.cy - pos.outerRadius * 0.55 : canvas.height;

  if (charcoalPiece.y >= hitY) {
    const ring = rings[charcoalPiece.ringIndex];
    if (ring && !ring.captured && charcoalPiece.ringIndex === selectedRingIndex) {
      remainingTime = Math.max(0, remainingTime - CHARCOAL_PENALTY_SECONDS);
      updateLightBar();
      const blurShift = ring.target > 0.5 ? -0.25 : 0.25;
      ring.iris = Math.max(IRIS_MIN, Math.min(IRIS_MAX, ring.iris + blurShift));
      syncIrisSlider();
      setCaptureMessage('Charcoal hit! -4s');
      if (remainingTime === 0) {
        showScreen('gameOverScreen');
      }
    }
    charcoalPiece = null;
    charcoalSpawnTimer = 0;
  }
}

function drawCaptureGlows() {
  captureGlows.forEach((glow) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(glow.cx, glow.cy, glow.radius, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = `rgba(255, 107, 43, ${glow.alpha})`;
    ctx.shadowColor = '#ff6b2b';
    ctx.shadowBlur = 24;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(glow.cx, glow.cy, glow.radius * 0.85, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = `rgba(247, 234, 215, ${glow.alpha * 0.8})`;
    ctx.stroke();
    ctx.restore();
  });
}

function updateCaptureGlows(dt) {
  for (let i = captureGlows.length - 1; i >= 0; i--) {
    const glow = captureGlows[i];
    glow.radius += 110 * dt;
    glow.alpha -= 1.6 * dt;
    if (glow.alpha <= 0) {
      captureGlows.splice(i, 1);
    }
  }
}

function update(dt) {
  const { beatSpeed } = getCurrentLevelConfig();
  beatPhase = (beatPhase + dt * beatSpeed) % 1;

  updateCharcoal(dt);
  updateCaptureGlows(dt);

  if (remainingTime > 0) {
    const fadeMultiplier = settings.slowLightFade ? 0.7 : 1;
    remainingTime = Math.max(0, remainingTime - dt * fadeMultiplier);
    updateLightBar();
    updateHud();
    if (remainingTime === 0) {
      showScreen('gameOverScreen');
    }
  }
}

function getRingWidth() {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--ring-size').trim();
  const parsed = parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 200;
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#1a1614';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const count = Math.max(MIN_RINGS, Math.min(MAX_RINGS, rings.length));
  const ringWidth = getRingWidth();
  // Pointy-top hexagon width = sqrt(3) * outerRadius
  const outerRadius = ringWidth / Math.sqrt(3);
  const ringHeight = outerRadius * 2;
  const gapX = 20;
  const gapY = 20;
  const padX = 20;

  const usableWidth = Math.max(ringWidth, canvas.width - padX * 2);
  const maxPerRow = Math.max(1, Math.floor((usableWidth + gapX) / (ringWidth + gapX)));
  const cols = count <= maxPerRow ? count : maxPerRow;
  const rows = Math.ceil(count / cols);

  const totalHeight = rows * ringHeight + (rows - 1) * gapY;
  const startY = (canvas.height - totalHeight) / 2 + outerRadius;

  ringPositions = [];

  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const ringsInThisRow = row === rows - 1 ? count - row * cols : cols;
    const rowWidth = ringsInThisRow * ringWidth + (ringsInThisRow - 1) * gapX;
    const startX = (canvas.width - rowWidth) / 2 + ringWidth / 2;

    const cx = startX + col * (ringWidth + gapX);
    const cy = startY + row * (ringHeight + gapY);
    const isSelected = i === selectedRingIndex;

    ringPositions.push({ cx, cy, outerRadius });
    drawApertureRing(cx, cy, outerRadius, rings[i].iris, rings[i].silhouette, rings[i].target, isSelected);

    // Status label below each ring (no numeric value pairs)
    const label = getRingStatusLabel(rings[i], isSelected);
    ctx.save();
    ctx.font = '600 14px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = label === 'Captured' || label === 'Sharp'
      ? '#ff6b2b'
      : isSelected
        ? '#f7ead7'
        : '#b89ce6';
    ctx.fillText(label, cx, cy + outerRadius + 10);
    ctx.restore();
  }

  drawBeatCircle();
  drawCharcoal();
  drawCaptureGlows();
}

function gameLoop(timestamp) {
  if (!isGameRunning) {
    return;
  }

  if (lastTime === 0) {
    lastTime = timestamp;
  }

  const dt = (timestamp - lastTime) / 1000;
  lastTime = timestamp;

  update(dt);
  render();

  animationFrameId = requestAnimationFrame(gameLoop);
}

function startGameLoop() {
  if (isGameRunning) {
    return;
  }
  isGameRunning = true;
  lastTime = 0;
  resetLevelState();
  animationFrameId = requestAnimationFrame(gameLoop);
}

function stopGameLoop() {
  isGameRunning = false;
  clearPendingTimeouts();
  if (animationFrameId !== null) {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }
  lastTime = 0;
}

function renderLevelButtons() {
  if (!levelsGrid) {
    return;
  }
  levelsGrid.innerHTML = '';
  LEVEL_CONFIGS.forEach((level, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'level-btn';

    const nameSpan = document.createElement('span');
    nameSpan.textContent = level.name;

    const bestSpan = document.createElement('span');
    bestSpan.className = 'level-best';
    bestSpan.textContent = `Best: ${bestScores[i]}`;

    btn.appendChild(nameSpan);
    btn.appendChild(bestSpan);
    btn.addEventListener('click', () => {
      currentLevelIndex = i;
      showScreen('gameScreen');
    });
    levelsGrid.appendChild(btn);
  });
}

function showScreen(screenId) {
  const leavingGame = isGameRunning && screenId !== 'gameScreen';
  clearPendingTimeouts();
  screens.forEach((screen) => {
    screen.classList.toggle('active', screen.id === screenId);
  });

  if (screenId === 'levelsScreen') {
    renderLevelButtons();
  }

  if (screenId === 'gameScreen') {
    startGameLoop();
  } else {
    stopGameLoop();
    if (leavingGame) {
      resetLevelState();
    }
  }
}

playBtn.addEventListener('click', () => showScreen('gameScreen'));
levelsBtn.addEventListener('click', () => showScreen('levelsScreen'));
howToPlayBtn.addEventListener('click', () => showScreen('howToPlayScreen'));
settingsBtn.addEventListener('click', () => showScreen('settingsScreen'));

soundToggleBtn.addEventListener('click', () => {
  settings.sound = !settings.sound;
  saveSessionSettings();
  updateSettingButtons();
});

widerWindowToggleBtn.addEventListener('click', () => {
  settings.widerBeatWindow = !settings.widerBeatWindow;
  saveSessionSettings();
  updateSettingButtons();
});

slowLightToggleBtn.addEventListener('click', () => {
  settings.slowLightFade = !settings.slowLightFade;
  saveSessionSettings();
  updateSettingButtons();
});

backButtons.forEach((btn) => {
  btn.addEventListener('click', () => showScreen('titleScreen'));
});

canvas.addEventListener('click', (event) => {
  if (!isGameRunning) {
    return;
  }
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const x = (event.clientX - rect.left) * scaleX;
  const y = (event.clientY - rect.top) * scaleY;

  if (charcoalPiece) {
    const cDist = Math.hypot(x - charcoalPiece.x, y - charcoalPiece.y);
    if (cDist <= charcoalPiece.radius + 10) {
      charcoalPiece = null;
      charcoalSpawnTimer = 0;
      setCaptureMessage('Charcoal cleared!');
      return;
    }
  }

  for (let i = 0; i < ringPositions.length; i++) {
    const pos = ringPositions[i];
    const dist = Math.hypot(x - pos.cx, y - pos.cy);
    if (dist <= pos.outerRadius) {
      selectRing(i);
      break;
    }
  }
});

window.addEventListener('keydown', (event) => {
  if (!isGameRunning) {
    return;
  }
  if (
    event.code === 'Space' ||
    event.code === 'ArrowUp' ||
    event.code === 'ArrowDown' ||
    event.code === 'ArrowLeft' ||
    event.code === 'ArrowRight'
  ) {
    event.preventDefault();
  }
  const key = event.key.toLowerCase();
  if (key === 'a') {
    selectRing(selectedRingIndex - 1);
  } else if (key === 'd') {
    selectRing(selectedRingIndex + 1);
  } else if (key === 'w') {
    adjustSelectedIris(IRIS_STEP);
  } else if (key === 's') {
    adjustSelectedIris(-IRIS_STEP);
  } else if (event.code === 'Space') {
    event.preventDefault();
    attemptCapture();
  }
});

canvas.addEventListener('wheel', (event) => {
  if (!isGameRunning) {
    return;
  }
  event.preventDefault();
  const direction = event.deltaY < 0 ? 1 : -1;
  adjustSelectedIris(direction * IRIS_STEP);
}, { passive: false });

irisSlider.addEventListener('input', () => {
  setSelectedIris(Number(irisSlider.value) / 100);
});

irisMinusBtn.addEventListener('click', () => {
  adjustSelectedIris(-IRIS_STEP);
});

irisPlusBtn.addEventListener('click', () => {
  adjustSelectedIris(IRIS_STEP);
});

captureBtn.addEventListener('click', () => {
  attemptCapture();
});

exitBtn.addEventListener('click', () => {
  stopGameLoop();
  clearPendingTimeouts();
  resetLevelState();
  showScreen('titleScreen');
});

retryBtn.addEventListener('click', () => {
  showScreen('gameScreen');
});

menuBtn.addEventListener('click', () => {
  showScreen('titleScreen');
});

resultRetryBtn.addEventListener('click', () => {
  showScreen('gameScreen');
});

resultMenuBtn.addEventListener('click', () => {
  showScreen('titleScreen');
});

renderRingButtons();
renderLevelButtons();
updateSettingButtons();
syncIrisSlider();
showScreen('titleScreen');
