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

// ===== Enrutamiento de pantallas =====
// Antes del login: config / auth. Después del login: app-shell (con el top bar
// y el contador, siempre visible) + una sub-vista dentro (select / saltarin / mario).
function showTop(name) {
  el('view-config').classList.toggle('hidden', name !== 'config');
  el('view-auth').classList.toggle('hidden', name !== 'auth');
  el('app-shell').classList.toggle('hidden', name !== 'shell');
}

function showSub(name) {
  el('view-select').classList.toggle('hidden', name !== 'select');
  el('view-saltarin').classList.toggle('hidden', name !== 'saltarin');
  el('view-mario').classList.toggle('hidden', name !== 'mario');
  stopSaltarin();
  stopMario();
  if (name === 'saltarin') startSaltarin();
  if (name === 'mario') startMario();
}

function route() {
  if (!getKey()) return showTop('config');
  if (!getToken()) return showTop('auth');
  el('game-user').textContent = getEmail();
  showTop('shell');
  showSub('select');
  startTracking(); // el uso se factura mientras estés dentro del shell, sea cual sea el juego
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
  showTop('config');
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
  stopTracking();
  showSub('select'); // detiene cualquier juego activo
  localStorage.removeItem(LS.token);
  localStorage.removeItem(LS.email);
  route();
});

// ===== Selección de juego =====
el('pick-saltarin').addEventListener('click', () => showSub('saltarin'));
el('pick-mario').addEventListener('click', () => showSub('mario'));
el('back-from-saltarin').addEventListener('click', () => showSub('select'));
el('back-from-mario').addEventListener('click', () => showSub('select'));

// ===== Rastreo de uso (heartbeat con foco + inactividad) =====
// Corre mientras el usuario esté dentro del shell (elección de juego o
// jugando), no solo durante una partida — "usar la app" incluye navegar su UI.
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

let trackingStarted = false;
function startTracking() {
  if (trackingStarted) return;
  trackingStarted = true;
  localActiveSeconds = 0;
  lastInputAt = Date.now();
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
  trackingStarted = false;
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

// ===== Juego 1: El Saltarín (runner 2D) =====
let saltarinCtx = null, saltarinRAF = null, saltarinRunning = false;
const SG = { w: 720, h: 260, groundY: 210 };
let sPlayer, sObstacles, sSpeed, sScore, sGameOver, sSpawnCountdown;

function resetSaltarin() {
  sPlayer = { x: 60, y: SG.groundY - 32, vy: 0, w: 28, h: 32, onGround: true };
  sObstacles = [];
  sSpeed = 6;
  sScore = 0;
  sGameOver = false;
  sSpawnCountdown = 60;
}

function saltarinJump() {
  if (sGameOver) { resetSaltarin(); return; }
  if (sPlayer.onGround) { sPlayer.vy = -14; sPlayer.onGround = false; }
}

function saltarinKeyDown(e) {
  if (e.code === 'ArrowUp' || e.code === 'Space') {
    e.preventDefault();
    saltarinJump();
  }
}

function startSaltarin() {
  if (saltarinRunning) return;
  saltarinRunning = true;
  const canvas = el('game-saltarin');
  saltarinCtx = canvas.getContext('2d');
  resetSaltarin();
  window.addEventListener('keydown', saltarinKeyDown);
  canvas.addEventListener('pointerdown', saltarinJump);
  saltarinLoop();
}
function stopSaltarin() {
  saltarinRunning = false;
  cancelAnimationFrame(saltarinRAF);
  window.removeEventListener('keydown', saltarinKeyDown);
  el('game-saltarin').removeEventListener('pointerdown', saltarinJump);
}

function saltarinLoop() {
  if (!saltarinRunning) return;
  saltarinRAF = requestAnimationFrame(saltarinLoop);
  const ctx = saltarinCtx;
  ctx.clearRect(0, 0, SG.w, SG.h);

  ctx.strokeStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(0, SG.groundY);
  ctx.lineTo(SG.w, SG.groundY);
  ctx.stroke();

  if (!sGameOver) {
    sPlayer.vy += 0.9;
    sPlayer.y += sPlayer.vy;
    if (sPlayer.y >= SG.groundY - sPlayer.h) {
      sPlayer.y = SG.groundY - sPlayer.h;
      sPlayer.vy = 0;
      sPlayer.onGround = true;
    }

    sSpawnCountdown--;
    if (sSpawnCountdown <= 0) {
      const height = 24 + Math.floor((sScore % 3) * 10);
      sObstacles.push({ x: SG.w, w: 20, h: height });
      sSpawnCountdown = 55 + ((sScore * 7) % 40);
    }
    for (const o of sObstacles) o.x -= sSpeed;
    sObstacles = sObstacles.filter((o) => o.x + o.w > 0);

    for (const o of sObstacles) {
      const oy = SG.groundY - o.h;
      if (sPlayer.x < o.x + o.w && sPlayer.x + sPlayer.w > o.x && sPlayer.y + sPlayer.h > oy) {
        sGameOver = true;
      }
    }

    sScore++;
    if (sScore % 400 === 0) sSpeed += 0.6;
  }

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(sPlayer.x, sPlayer.y, sPlayer.w, sPlayer.h);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(sPlayer.x + 18, sPlayer.y + 6, 5, 5);

  ctx.fillStyle = '#16a34a';
  for (const o of sObstacles) ctx.fillRect(o.x, SG.groundY - o.h, o.w, o.h);

  ctx.fillStyle = '#334155';
  ctx.font = '16px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`Puntos: ${Math.floor(sScore / 10)}`, SG.w - 16, 28);

  if (sGameOver) {
    ctx.fillStyle = 'rgba(15,23,42,.75)';
    ctx.fillRect(0, 0, SG.w, SG.h);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('¡Chocaste! 💥', SG.w / 2, SG.h / 2 - 8);
    ctx.font = '15px sans-serif';
    ctx.fillText('Presiona ↑ / espacio para reintentar', SG.w / 2, SG.h / 2 + 22);
  }
}

// ===== Juego 2: Saltos y Monedas (plataformas estilo Mario) =====
let marioCtx = null, marioRAF = null, marioRunning = false;
const MG = { w: 720, h: 260, groundY: 230 };
const MARIO_PLATFORMS = [
  { x: 0, y: MG.groundY, w: MG.w, h: 30 }, // suelo
  { x: 150, y: 180, w: 110, h: 14 },
  { x: 340, y: 130, w: 100, h: 14 },
  { x: 520, y: 180, w: 120, h: 14 },
];
let mPlayer, mKeys, mEnemy, mCoins, mScore, mMessage, mMessageTimer;

function resetMario() {
  mPlayer = { x: 40, y: MG.groundY - 30, vx: 0, vy: 0, w: 26, h: 30, onGround: true, facing: 1 };
  mKeys = { left: false, right: false };
  mEnemy = { x: 560, y: MG.groundY - 22, w: 24, h: 22, vx: -1.5, minX: 530, maxX: 630, alive: true };
  mCoins = MARIO_COIN_LAYOUT();
  mScore = 0;
  mMessage = '';
  mMessageTimer = 0;
}
function MARIO_COIN_LAYOUT() {
  return [
    { x: 190, y: 155, taken: false },
    { x: 220, y: 155, taken: false },
    { x: 380, y: 105, taken: false },
    { x: 410, y: 105, taken: false },
    { x: 560, y: 155, taken: false },
    { x: 590, y: 155, taken: false },
  ];
}

function marioKeyDown(e) {
  if (e.code === 'ArrowLeft') mKeys.left = true;
  if (e.code === 'ArrowRight') mKeys.right = true;
  if (e.code === 'ArrowUp' || e.code === 'Space') {
    e.preventDefault();
    if (mPlayer.onGround) { mPlayer.vy = -12.5; mPlayer.onGround = false; }
  }
}
function marioKeyUp(e) {
  if (e.code === 'ArrowLeft') mKeys.left = false;
  if (e.code === 'ArrowRight') mKeys.right = false;
}

function startMario() {
  if (marioRunning) return;
  marioRunning = true;
  const canvas = el('game-mario');
  marioCtx = canvas.getContext('2d');
  resetMario();
  window.addEventListener('keydown', marioKeyDown);
  window.addEventListener('keyup', marioKeyUp);
  marioLoop();
}
function stopMario() {
  marioRunning = false;
  cancelAnimationFrame(marioRAF);
  window.removeEventListener('keydown', marioKeyDown);
  window.removeEventListener('keyup', marioKeyUp);
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function marioLoop() {
  if (!marioRunning) return;
  marioRAF = requestAnimationFrame(marioLoop);
  const ctx = marioCtx;
  ctx.clearRect(0, 0, MG.w, MG.h);
  ctx.fillStyle = '#bfe3ff';
  ctx.fillRect(0, 0, MG.w, MG.h);

  // Movimiento horizontal
  const SPEED = 3.2;
  if (mKeys.left && !mKeys.right) { mPlayer.vx = -SPEED; mPlayer.facing = -1; }
  else if (mKeys.right && !mKeys.left) { mPlayer.vx = SPEED; mPlayer.facing = 1; }
  else mPlayer.vx = 0;

  mPlayer.vy += 0.6; // gravedad
  const prevBottom = mPlayer.y + mPlayer.h;
  mPlayer.x = Math.max(0, Math.min(MG.w - mPlayer.w, mPlayer.x + mPlayer.vx));
  mPlayer.y += mPlayer.vy;
  mPlayer.onGround = false;

  for (const p of MARIO_PLATFORMS) {
    const willLand = mPlayer.vy >= 0 && prevBottom <= p.y + 1 && mPlayer.y + mPlayer.h >= p.y;
    const horizontallyOver = mPlayer.x + mPlayer.w > p.x && mPlayer.x < p.x + p.w;
    if (willLand && horizontallyOver) {
      mPlayer.y = p.y - mPlayer.h;
      mPlayer.vy = 0;
      mPlayer.onGround = true;
    }
  }
  if (mPlayer.y > MG.h) { resetMario(); } // se cayó del mapa

  // Enemigo patrullando
  if (mEnemy.alive) {
    mEnemy.x += mEnemy.vx;
    if (mEnemy.x < mEnemy.minX || mEnemy.x + mEnemy.w > mEnemy.maxX) mEnemy.vx *= -1;

    if (rectsOverlap(mPlayer, mEnemy)) {
      const playerFalling = mPlayer.vy > 0 && prevBottom <= mEnemy.y + mEnemy.h * 0.5;
      if (playerFalling) {
        mEnemy.alive = false;
        mPlayer.vy = -9; // rebote
        mScore += 50;
        mMessage = '¡Enemigo vencido! +50';
        mMessageTimer = 90;
      } else {
        // golpe: reinicia posición del jugador, no reinicia el puntaje del todo
        mPlayer.x = 40;
        mPlayer.y = MG.groundY - mPlayer.h;
        mPlayer.vy = 0;
        mMessage = '¡Auch! Vuelve a intentarlo';
        mMessageTimer = 90;
      }
    }
  } else if (Math.random() < 0.003) {
    // reaparece el enemigo pasado un rato para que el juego siga entreteniendo
    mEnemy.alive = true;
    mEnemy.x = 560;
  }

  // Monedas
  for (const c of mCoins) {
    if (c.taken) continue;
    const coinBox = { x: c.x - 8, y: c.y - 8, w: 16, h: 16 };
    if (rectsOverlap(mPlayer, coinBox)) {
      c.taken = true;
      mScore += 10;
    }
  }
  if (mCoins.every((c) => c.taken)) mCoins = MARIO_COIN_LAYOUT();

  // ---- Dibujo ----
  ctx.fillStyle = '#5a8f3c';
  for (const p of MARIO_PLATFORMS) ctx.fillRect(p.x, p.y, p.w, p.h);

  ctx.fillStyle = '#facc15';
  for (const c of mCoins) {
    if (c.taken) continue;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  if (mEnemy.alive) {
    ctx.fillStyle = '#a16207';
    ctx.fillRect(mEnemy.x, mEnemy.y, mEnemy.w, mEnemy.h);
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(mEnemy.x + 4, mEnemy.y + 4, 5, 5);
    ctx.fillRect(mEnemy.x + mEnemy.w - 9, mEnemy.y + 4, 5, 5);
  }

  ctx.fillStyle = '#dc2626';
  ctx.fillRect(mPlayer.x, mPlayer.y, mPlayer.w, mPlayer.h);
  ctx.fillStyle = '#fde68a';
  ctx.fillRect(mPlayer.x + (mPlayer.facing > 0 ? mPlayer.w - 10 : 4), mPlayer.y + 4, 8, 8);

  ctx.fillStyle = '#1e293b';
  ctx.font = '16px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`Monedas: ${mScore}`, MG.w - 16, 28);

  if (mMessageTimer > 0) {
    mMessageTimer--;
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(mMessage, MG.w / 2, 30);
  }
}

// ===== Arranque =====
route();
