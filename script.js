const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const screens = document.querySelectorAll('.screen');
const playBtn = document.getElementById('playBtn');
const levelsBtn = document.getElementById('levelsBtn');
const howToPlayBtn = document.getElementById('howToPlayBtn');
const settingsBtn = document.getElementById('settingsBtn');
const backButtons = document.querySelectorAll('.back-btn');

let lastTime = 0;
let animationFrameId = null;
let isGameRunning = false;

const MIN_RINGS = 2;
const MAX_RINGS = 5;

let rings = [
  { iris: 0.72 },
  { iris: 0.45 },
  { iris: 0.60 }
];

function setRingCount(count) {
  const clamped = Math.max(MIN_RINGS, Math.min(MAX_RINGS, Math.round(count)));
  rings = Array.from({ length: clamped }, (_, i) => ({
    iris: rings[i] ? rings[i].iris : 0.6
  }));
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

function drawApertureRing(cx, cy, outerRadius, iris) {
  const clampedIris = Math.max(0, Math.min(1, iris));
  const innerRadius = outerRadius * 0.84;
  const maxOpening = innerRadius * 0.86;
  const openingRadius = Math.max(0, maxOpening * clampedIris);

  // Outer hexagon frame
  drawHexagonPath(cx, cy, outerRadius);
  ctx.fillStyle = '#2a183d';
  ctx.fill();
  ctx.lineWidth = 3;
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
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ff6b2b';
    ctx.stroke();
  }

  ctx.restore();
}

function update(dt) {
  // Game state updates will go here.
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

  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const ringsInThisRow = row === rows - 1 ? count - row * cols : cols;
    const rowWidth = ringsInThisRow * ringWidth + (ringsInThisRow - 1) * gapX;
    const startX = (canvas.width - rowWidth) / 2 + ringWidth / 2;

    const cx = startX + col * (ringWidth + gapX);
    const cy = startY + row * (ringHeight + gapY);
    drawApertureRing(cx, cy, outerRadius, rings[i].iris);
  }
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
  animationFrameId = requestAnimationFrame(gameLoop);
}

function stopGameLoop() {
  isGameRunning = false;
  if (animationFrameId !== null) {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }
  lastTime = 0;
}

function showScreen(screenId) {
  screens.forEach((screen) => {
    screen.classList.toggle('active', screen.id === screenId);
  });

  if (screenId === 'gameScreen') {
    startGameLoop();
  } else {
    stopGameLoop();
  }
}

playBtn.addEventListener('click', () => showScreen('gameScreen'));
levelsBtn.addEventListener('click', () => showScreen('levelsScreen'));
howToPlayBtn.addEventListener('click', () => showScreen('howToPlayScreen'));
settingsBtn.addEventListener('click', () => showScreen('settingsScreen'));
backButtons.forEach((btn) => {
  btn.addEventListener('click', () => showScreen('titleScreen'));
});

showScreen('titleScreen');
