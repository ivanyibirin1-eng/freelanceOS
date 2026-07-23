// ===== Configuración y estado =====
const HEARTBEAT_INTERVAL_MS = 15000; // el navegador avisa cada 15s mientras hay uso activo
const INACTIVITY_MS = 60000; // sin input por 60s -> se pausa el conteo aunque haya foco

const LS = {
  key: 'fos_api_key',
  url: 'fos_url',
  token: 'demo_token',
  email: 'demo_email',
};

const el = (id) => document.getElementById(id);
const getKey = () => localStorage.getItem(LS.key) || '';
const getUrl = () => localStorage.getItem(LS.url) || 'http://localhost:4000';
const getToken = () => localStorage.getItem(LS.token) || '';
const getEmail = () => localStorage.getItem(LS.email) || '';

function showView(name) {
  for (const v of ['config', 'auth', 'game']) {
    el(`view-${v}`).classList.toggle('hidden', v !== name);
  }
  if (name === 'game') startGame();
  else stopGame();
}

function route() {
  if (!getKey()) return showView('config');
  if (!getToken()) return showView('auth');
  el('game-user').textContent = getEmail();
  showView('game');
}

// ===== Paso 1: configuración de API key =====
el('cfg-save').addEventListener('click', () => {
  const key = el('cfg-key').value.trim();
  const url = el('cfg-url').value.trim().replace(/\/$/, '');
  if (!key.startsWith('fos_')) {
    el('cfg-error').textContent = 'La API key debe empezar con "fos_". Cópiala desde Ajustes en FreelanceOS.';
    return;
  }
  localStorage.setItem(LS.key, key);
  localStorage.setItem(LS.url, url || 'http://localhost:4000');
  route();
});

el('btn-reconfig').addEventListener('click', () => {
  el('cfg-key').value = getKey();
  el('cfg-url').value = getUrl();
  showView('config');
});

// ===== Paso 2: autenticación =====
async function auth(path) {
  const email = el('auth-email').value.trim().toLowerCase();
  const password = el('auth-pass').value;
  el('auth-error').textContent = '';
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Error');
    localStorage.setItem(LS.token, data.token);
    localStorage.setItem(LS.email, data.email);
    route();
  } catch (e) {
    el('auth-error').textContent = e.message;
  }
}
el('btn-login').addEventListener('click', () => auth('/auth/login'));
el('btn-register').addEventListener('click', () => auth('/auth/register'));

el('btn-logout').addEventListener('click', () => {
  endSessionBeacon();
  localStorage.removeItem(LS.token);
  localStorage.removeItem(LS.email);
  route();
});

// ===== Rastreo de uso (heartbeat con foco + inactividad) =====
let lastInputAt = Date.now();
let localActiveSeconds = 0;
let heartbeatTimer = null;
let counterTimer = null;

['keydown', 'mousemove', 'click', 'scroll', 'pointerdown'].forEach((ev) =>
  window.addEventListener(ev, () => { lastInputAt = Date.now(); })
);

function isActive() {
  return document.hasFocus() && Date.now() - lastInputAt < INACTIVITY_MS;
}

async function sendHeartbeat() {
  if (!isActive()) return;
  try {
    const res = await fetch(`${getUrl()}/api/track/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: getKey(), email: getEmail() }),
    });
    const data = await res.json();
    if (res.ok) {
      el('hb-status').textContent = `✓ Enviado a FreelanceOS · uso registrado en el servidor: ${data.activeSeconds}s`;
    } else {
      el('hb-status').textContent = `⚠ ${data.error || 'Error al registrar uso'}`;
    }
  } catch {
    el('hb-status').textContent = '⚠ No se pudo conectar con FreelanceOS (¿está corriendo el backend?)';
  }
}

function endSessionBeacon() {
  try {
    const blob = new Blob([JSON.stringify({ api_key: getKey(), email: getEmail() })], { type: 'application/json' });
    navigator.sendBeacon(`${getUrl()}/api/track/end`, blob);
  } catch {
    /* nada */
  }
}
window.addEventListener('pagehide', endSessionBeacon);

function startTracking() {
  stopTracking();
  sendHeartbeat();
  heartbeatTimer = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);
  counterTimer = setInterval(() => {
    const active = isActive();
    if (active) {
      localActiveSeconds++;
      el('usage-time').textContent = formatDuration(localActiveSeconds);
    }
    el('usage-state').textContent = active ? '● Contando' : '⏸ En pausa (sin foco o inactivo)';
    el('usage-state').style.color = active ? '#4ade80' : '#94a3b8';
  }, 1000);
}
function stopTracking() {
  clearInterval(heartbeatTimer);
  clearInterval(counterTimer);
  heartbeatTimer = counterTimer = null;
}

function formatDuration(s) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (h) return `${h}h ${m}m ${sec}s`;
  if (m) return `${m}m ${sec}s`;
  return `${sec}s`;
}

// ===== Juego 2D (runner) =====
let gameCtx = null, gameRAF = null, gameStarted = false;
const G = { w: 720, h: 260, groundY: 210 };
let player, obstacles, speed, score, gameOver, spawnCountdown;

function resetGame() {
  player = { x: 60, y: G.groundY - 32, vy: 0, w: 28, h: 32, onGround: true };
  obstacles = [];
  speed = 6;
  score = 0;
  gameOver = false;
  spawnCountdown = 60;
}

function jump() {
  if (gameOver) { resetGame(); return; }
  if (player.onGround) { player.vy = -14; player.onGround = false; }
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'ArrowUp' || e.code === 'Space') {
    if (!el('view-game').classList.contains('hidden')) { e.preventDefault(); jump(); }
  }
});

function startGame() {
  if (gameStarted) return;
  gameStarted = true;
  const canvas = el('game');
  gameCtx = canvas.getContext('2d');
  canvas.addEventListener('pointerdown', jump);
  resetGame();
  localActiveSeconds = 0;
  lastInputAt = Date.now();
  el('usage-time').textContent = '0s';
  loop();
  startTracking();
}
function stopGame() {
  if (!gameStarted) return;
  gameStarted = false;
  cancelAnimationFrame(gameRAF);
  stopTracking();
}

function loop() {
  gameRAF = requestAnimationFrame(loop);
  const ctx = gameCtx;
  ctx.clearRect(0, 0, G.w, G.h);

  // Suelo
  ctx.strokeStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(0, G.groundY);
  ctx.lineTo(G.w, G.groundY);
  ctx.stroke();

  if (!gameOver) {
    // Física del jugador
    player.vy += 0.9;
    player.y += player.vy;
    if (player.y >= G.groundY - player.h) {
      player.y = G.groundY - player.h;
      player.vy = 0;
      player.onGround = true;
    }

    // Obstáculos
    spawnCountdown--;
    if (spawnCountdown <= 0) {
      const height = 24 + Math.floor((score % 3) * 10);
      obstacles.push({ x: G.w, w: 20, h: height });
      spawnCountdown = 55 + ((score * 7) % 40);
    }
    for (const o of obstacles) o.x -= speed;
    obstacles = obstacles.filter((o) => o.x + o.w > 0);

    // Colisión
    for (const o of obstacles) {
      const oy = G.groundY - o.h;
      if (player.x < o.x + o.w && player.x + player.w > o.x && player.y + player.h > oy) {
        gameOver = true;
      }
    }

    score++;
    if (score % 400 === 0) speed += 0.6;
  }

  // Dibujo jugador
  gameCtx.fillStyle = '#0f172a';
  gameCtx.fillRect(player.x, player.y, player.w, player.h);
  gameCtx.fillStyle = '#f8fafc';
  gameCtx.fillRect(player.x + 18, player.y + 6, 5, 5); // ojo

  // Dibujo obstáculos
  gameCtx.fillStyle = '#16a34a';
  for (const o of obstacles) gameCtx.fillRect(o.x, G.groundY - o.h, o.w, o.h);

  // Puntaje
  gameCtx.fillStyle = '#334155';
  gameCtx.font = '16px monospace';
  gameCtx.textAlign = 'right';
  gameCtx.fillText(`Puntos: ${Math.floor(score / 10)}`, G.w - 16, 28);

  if (gameOver) {
    gameCtx.fillStyle = 'rgba(15,23,42,.75)';
    gameCtx.fillRect(0, 0, G.w, G.h);
    gameCtx.fillStyle = '#f8fafc';
    gameCtx.textAlign = 'center';
    gameCtx.font = 'bold 26px sans-serif';
    gameCtx.fillText('¡Chocaste! 💥', G.w / 2, G.h / 2 - 8);
    gameCtx.font = '15px sans-serif';
    gameCtx.fillText('Presiona ↑ / espacio para reintentar', G.w / 2, G.h / 2 + 22);
  }
}

// ===== Arranque =====
route();
