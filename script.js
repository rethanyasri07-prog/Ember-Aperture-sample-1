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

function update(dt) {
  // Game state updates will go here.
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#1a1614';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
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
