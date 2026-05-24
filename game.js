// =====================================================
// TANK WAR — Classic Battle City style
// =====================================================

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const TILE = 16;        // tile size in pixels
const COLS = 32;        // 32 * 16 = 512 px wide
const ROWS = 32;
const W = COLS * TILE;
const H = ROWS * TILE;
const TANK = 32;        // tank sprite size (2x2 tiles)

// Tile types
const T = {
  EMPTY: 0,
  BRICK: 1,
  STEEL: 2,
  WATER: 3,
  GRASS: 4,
  BASE:  5,
  BASE_DEAD: 6,
};

const DIR = { UP: 0, RIGHT: 1, DOWN: 2, LEFT: 3 };

// =====================================================
// MAP
// =====================================================
let map = [];

function emptyMap() {
  const m = [];
  for (let r = 0; r < ROWS; r++) {
    m.push(new Array(COLS).fill(T.EMPTY));
  }
  return m;
}

function buildLevel() {
  const m = emptyMap();

  // brick clusters arranged for cover & corridors
  function rect(r1, c1, r2, c2, val) {
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        if (r >= 0 && r < ROWS && c >= 0 && c < COLS) m[r][c] = val;
      }
    }
  }

  // Outer brick patches
  rect(2, 2, 5, 3, T.BRICK);
  rect(2, 6, 3, 10, T.BRICK);
  rect(2, 21, 3, 25, T.BRICK);
  rect(2, 28, 5, 29, T.BRICK);

  rect(6, 14, 8, 17, T.BRICK);

  rect(10, 2, 11, 8, T.BRICK);
  rect(10, 23, 11, 29, T.BRICK);

  rect(14, 4, 17, 5, T.BRICK);
  rect(14, 26, 17, 27, T.BRICK);

  rect(13, 12, 14, 19, T.BRICK);
  rect(17, 12, 18, 19, T.BRICK);
  rect(15, 12, 16, 13, T.BRICK);
  rect(15, 18, 16, 19, T.BRICK);

  rect(20, 2, 21, 8, T.BRICK);
  rect(20, 23, 21, 29, T.BRICK);

  // Steel blocks
  rect(6, 6, 7, 7, T.STEEL);
  rect(6, 24, 7, 25, T.STEEL);
  rect(15, 0, 16, 1, T.STEEL);
  rect(15, 30, 16, 31, T.STEEL);
  rect(24, 6, 25, 7, T.STEEL);
  rect(24, 24, 25, 25, T.STEEL);

  // Water
  rect(11, 13, 12, 18, T.WATER);
  rect(19, 13, 20, 18, T.WATER);

  // Grass
  rect(8, 0, 9, 3, T.GRASS);
  rect(8, 28, 9, 31, T.GRASS);
  rect(22, 0, 23, 3, T.GRASS);
  rect(22, 28, 23, 31, T.GRASS);
  rect(26, 13, 27, 18, T.GRASS);

  // Base + protective bricks
  // base occupies a 2x2 block at the bottom-center
  rect(29, 14, 30, 15, T.BASE);  // 2x2 base region
  // brick wall around base
  rect(28, 13, 28, 16, T.BRICK);
  rect(29, 13, 30, 13, T.BRICK);
  rect(29, 16, 30, 16, T.BRICK);

  return m;
}

// =====================================================
// GAME STATE
// =====================================================
const state = {
  running: false,
  paused: false,
  stage: 1,
  lives: 3,
  score: 0,
  enemiesRemaining: 20,
  enemiesOnField: 0,
  maxOnField: 4,
  player: null,
  enemies: [],
  bullets: [],
  effects: [],     // explosions, etc.
  spawnTimer: 0,
  baseAlive: true,
  gameOver: false,
  won: false,
  keys: {},
};

// =====================================================
// INPUT
// =====================================================
window.addEventListener("keydown", (e) => {
  state.keys[e.key.toLowerCase()] = true;
  if (e.key === " " || e.key === "ArrowUp" || e.key === "ArrowDown" ||
      e.key === "ArrowLeft" || e.key === "ArrowRight") e.preventDefault();
  if (e.key.toLowerCase() === "p" && state.running) togglePause();
});
window.addEventListener("keyup", (e) => {
  state.keys[e.key.toLowerCase()] = false;
});

function togglePause() {
  state.paused = !state.paused;
  const overlay = document.getElementById("overlay");
  if (state.paused) {
    document.getElementById("overlay-title").textContent = "PAUSED";
    document.getElementById("overlay-text").textContent = "Press P to resume";
    document.getElementById("start-btn").textContent = "RESUME";
    overlay.classList.add("show");
  } else {
    overlay.classList.remove("show");
  }
}

// =====================================================
// ENTITIES
// =====================================================
function makeTank(opts) {
  return {
    x: opts.x, y: opts.y,
    dir: opts.dir ?? DIR.UP,
    speed: opts.speed ?? 1.2,
    type: opts.type,            // 'player' | 'enemy'
    color: opts.color ?? "#dccc44",
    bulletSpeed: opts.bulletSpeed ?? 3,
    reload: 0,
    reloadTime: opts.reloadTime ?? 45,
    moving: false,
    moveAnim: 0,
    spawnInvuln: opts.spawnInvuln ?? 60,
    aiTimer: 0,
    aiShootTimer: 30,
    alive: true,
  };
}

// =====================================================
// COLLISIONS
// =====================================================
function tankBoxAt(x, y) {
  return { x, y, w: TANK, h: TANK };
}

function intersects(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function canMoveTo(tank, nx, ny) {
  // out of bounds
  if (nx < 0 || ny < 0 || nx + TANK > W || ny + TANK > H) return false;

  // tile collisions
  const c1 = Math.floor(nx / TILE);
  const r1 = Math.floor(ny / TILE);
  const c2 = Math.floor((nx + TANK - 1) / TILE);
  const r2 = Math.floor((ny + TANK - 1) / TILE);
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      const t = map[r][c];
      if (t === T.BRICK || t === T.STEEL || t === T.WATER || t === T.BASE) return false;
    }
  }

  // tank-tank collisions
  const box = { x: nx, y: ny, w: TANK, h: TANK };
  const others = [];
  if (state.player && state.player !== tank && state.player.alive) others.push(state.player);
  for (const e of state.enemies) if (e !== tank && e.alive) others.push(e);
  for (const o of others) {
    if (intersects(box, { x: o.x, y: o.y, w: TANK, h: TANK })) return false;
  }
  return true;
}

function moveTank(tank, dir) {
  tank.dir = dir;
  let dx = 0, dy = 0;
  if (dir === DIR.UP) dy = -tank.speed;
  else if (dir === DIR.DOWN) dy = tank.speed;
  else if (dir === DIR.LEFT) dx = -tank.speed;
  else if (dir === DIR.RIGHT) dx = tank.speed;

  // try aligning to grid when turning to allow sliding into gaps
  const stepX = tank.x + dx;
  const stepY = tank.y + dy;

  if (canMoveTo(tank, stepX, stepY)) {
    tank.x = stepX;
    tank.y = stepY;
    tank.moving = true;
    return true;
  }

  // try a small alignment nudge perpendicular to movement
  // (helps tank slip past tile edges when nearly aligned)
  const ALIGN = TILE;
  if (dir === DIR.UP || dir === DIR.DOWN) {
    const aligned = Math.round(tank.x / ALIGN) * ALIGN;
    const dxA = aligned - tank.x;
    if (dxA !== 0 && Math.abs(dxA) <= tank.speed + 0.01) {
      if (canMoveTo(tank, tank.x + dxA, tank.y)) {
        tank.x += dxA;
        return true;
      }
    }
  } else {
    const aligned = Math.round(tank.y / ALIGN) * ALIGN;
    const dyA = aligned - tank.y;
    if (dyA !== 0 && Math.abs(dyA) <= tank.speed + 0.01) {
      if (canMoveTo(tank, tank.x, tank.y + dyA)) {
        tank.y += dyA;
        return true;
      }
    }
  }

  tank.moving = false;
  return false;
}

// =====================================================
// BULLETS
// =====================================================
function fireBullet(tank) {
  if (tank.reload > 0) return;
  // bullet limit per tank: 1 active
  const active = state.bullets.filter(b => b.owner === tank).length;
  if (active >= 1) return;

  tank.reload = tank.reloadTime;

  let bx = tank.x + TANK / 2 - 2;
  let by = tank.y + TANK / 2 - 2;
  if (tank.dir === DIR.UP)    by = tank.y - 4;
  if (tank.dir === DIR.DOWN)  by = tank.y + TANK;
  if (tank.dir === DIR.LEFT)  bx = tank.x - 4;
  if (tank.dir === DIR.RIGHT) bx = tank.x + TANK;

  state.bullets.push({
    x: bx, y: by, w: 4, h: 4,
    dir: tank.dir,
    speed: tank.bulletSpeed,
    owner: tank,
    side: tank.type, // 'player' | 'enemy'
    alive: true,
  });
}

function updateBullets() {
  for (const b of state.bullets) {
    if (!b.alive) continue;
    if (b.dir === DIR.UP)    b.y -= b.speed;
    if (b.dir === DIR.DOWN)  b.y += b.speed;
    if (b.dir === DIR.LEFT)  b.x -= b.speed;
    if (b.dir === DIR.RIGHT) b.x += b.speed;

    // out of bounds
    if (b.x < 0 || b.y < 0 || b.x + b.w > W || b.y + b.h > H) {
      b.alive = false;
      spawnEffect(b.x - 4, b.y - 4, "spark");
      continue;
    }

    // tile collision
    const c1 = Math.floor(b.x / TILE);
    const r1 = Math.floor(b.y / TILE);
    const c2 = Math.floor((b.x + b.w - 1) / TILE);
    const r2 = Math.floor((b.y + b.h - 1) / TILE);
    let hitTile = false;
    for (let r = r1; r <= r2 && !hitTile; r++) {
      for (let c = c1; c <= c2 && !hitTile; c++) {
        const t = map[r][c];
        if (t === T.BRICK) {
          map[r][c] = T.EMPTY;
          hitTile = true;
        } else if (t === T.STEEL) {
          hitTile = true;
        } else if (t === T.BASE) {
          // destroy base
          for (let rr = 0; rr < ROWS; rr++)
            for (let cc = 0; cc < COLS; cc++)
              if (map[rr][cc] === T.BASE) map[rr][cc] = T.BASE_DEAD;
          state.baseAlive = false;
          spawnEffect(b.x - 12, b.y - 12, "boom");
          hitTile = true;
        }
      }
    }
    if (hitTile) {
      b.alive = false;
      spawnEffect(b.x - 4, b.y - 4, "spark");
      continue;
    }

    // tank collision
    const box = { x: b.x, y: b.y, w: b.w, h: b.h };
    if (b.side === "player") {
      for (const e of state.enemies) {
        if (e.alive && intersects(box, { x: e.x, y: e.y, w: TANK, h: TANK })) {
          e.alive = false;
          state.score += 100;
          spawnEffect(e.x, e.y, "boom");
          b.alive = false;
          break;
        }
      }
    } else {
      // enemy bullet
      const p = state.player;
      if (p && p.alive && p.spawnInvuln <= 0 &&
          intersects(box, { x: p.x, y: p.y, w: TANK, h: TANK })) {
        p.alive = false;
        spawnEffect(p.x, p.y, "boom");
        b.alive = false;
        state.lives -= 1;
        scheduleRespawn();
      }
      // bullet-vs-bullet
      for (const ob of state.bullets) {
        if (ob !== b && ob.alive && ob.side !== b.side &&
            intersects(box, { x: ob.x, y: ob.y, w: ob.w, h: ob.h })) {
          ob.alive = false;
          b.alive = false;
          spawnEffect(b.x - 4, b.y - 4, "spark");
          break;
        }
      }
    }
  }
  state.bullets = state.bullets.filter(b => b.alive);
}

// =====================================================
// EFFECTS
// =====================================================
function spawnEffect(x, y, kind) {
  state.effects.push({ x, y, kind, t: 0, life: kind === "boom" ? 24 : 8 });
}

function updateEffects() {
  for (const e of state.effects) e.t++;
  state.effects = state.effects.filter(e => e.t < e.life);
}

// =====================================================
// ENEMIES & SPAWNING
// =====================================================
const spawnPoints = [
  { x: 0, y: 0 },
  { x: (COLS / 2 - 1) * TILE, y: 0 },
  { x: (COLS - 2) * TILE, y: 0 },
];

function trySpawnEnemy() {
  if (state.enemiesRemaining <= 0) return;
  if (state.enemiesOnField >= state.maxOnField) return;
  state.spawnTimer--;
  if (state.spawnTimer > 0) return;
  state.spawnTimer = 120;

  // pick a spawn point that's clear
  const order = [...spawnPoints].sort(() => Math.random() - 0.5);
  for (const sp of order) {
    const clear = !state.enemies.some(e =>
      e.alive && Math.abs(e.x - sp.x) < TANK && Math.abs(e.y - sp.y) < TANK);
    if (!clear) continue;
    const e = makeTank({
      x: sp.x, y: sp.y,
      type: "enemy",
      dir: DIR.DOWN,
      speed: 0.8 + Math.random() * 0.4,
      color: "#cccccc",
      reloadTime: 60 + Math.floor(Math.random() * 60),
      bulletSpeed: 2.5,
      spawnInvuln: 30,
    });
    state.enemies.push(e);
    state.enemiesOnField++;
    state.enemiesRemaining--;
    return;
  }
}

function updateEnemyAI(e) {
  if (e.spawnInvuln > 0) e.spawnInvuln--;
  e.aiTimer--;
  e.aiShootTimer--;
  if (e.reload > 0) e.reload--;

  const movedOK = moveTank(e, e.dir);
  if (!movedOK || e.aiTimer <= 0) {
    e.dir = Math.floor(Math.random() * 4);
    e.aiTimer = 40 + Math.floor(Math.random() * 80);
  }

  // chance to shoot if aiming at player or base
  if (e.aiShootTimer <= 0) {
    e.aiShootTimer = 20 + Math.floor(Math.random() * 40);
    if (Math.random() < 0.55) fireBullet(e);
  }
}

function updateEnemies() {
  for (const e of state.enemies) {
    if (e.alive) updateEnemyAI(e);
  }
  // remove dead
  const before = state.enemies.length;
  state.enemies = state.enemies.filter(e => e.alive);
  const removed = before - state.enemies.length;
  state.enemiesOnField -= removed;
}

// =====================================================
// PLAYER
// =====================================================
function spawnPlayer() {
  state.player = makeTank({
    x: (COLS / 2 - 4) * TILE,
    y: (ROWS - 2) * TILE,
    type: "player",
    dir: DIR.UP,
    speed: 1.6,
    color: "#f7d51d",
    bulletSpeed: 4,
    reloadTime: 25,
    spawnInvuln: 90,
  });
}

function scheduleRespawn() {
  setTimeout(() => {
    if (state.lives > 0 && state.baseAlive) spawnPlayer();
    else gameOver(false);
  }, 600);
}

function updatePlayer() {
  const p = state.player;
  if (!p || !p.alive) return;
  if (p.spawnInvuln > 0) p.spawnInvuln--;
  if (p.reload > 0) p.reload--;

  const k = state.keys;
  if (k["arrowup"] || k["w"])         moveTank(p, DIR.UP);
  else if (k["arrowdown"] || k["s"])  moveTank(p, DIR.DOWN);
  else if (k["arrowleft"] || k["a"])  moveTank(p, DIR.LEFT);
  else if (k["arrowright"] || k["d"]) moveTank(p, DIR.RIGHT);
  else p.moving = false;

  if (k[" "] || k["space"]) fireBullet(p);
}

// =====================================================
// DRAW
// =====================================================
function drawTile(r, c) {
  const t = map[r][c];
  const x = c * TILE, y = r * TILE;
  switch (t) {
    case T.BRICK:
      ctx.fillStyle = "#b3531a";
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = "#7a3911";
      // mortar lines
      ctx.fillRect(x, y + 4, TILE, 1);
      ctx.fillRect(x, y + 11, TILE, 1);
      ctx.fillRect(x + 6, y, 1, 4);
      ctx.fillRect(x + 2, y + 5, 1, 6);
      ctx.fillRect(x + 10, y + 5, 1, 6);
      ctx.fillRect(x + 6, y + 12, 1, 4);
      break;
    case T.STEEL:
      ctx.fillStyle = "#aaaaaa";
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = "#dddddd";
      ctx.fillRect(x + 1, y + 1, 6, 6);
      ctx.fillRect(x + 9, y + 9, 6, 6);
      ctx.fillStyle = "#666";
      ctx.fillRect(x + 9, y + 1, 6, 6);
      ctx.fillRect(x + 1, y + 9, 6, 6);
      break;
    case T.WATER:
      ctx.fillStyle = "#1a4dbf";
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = "#5e8ef0";
      const wf = Math.floor(performance.now() / 250) % 2;
      ctx.fillRect(x + 2 + wf * 2, y + 4, 4, 1);
      ctx.fillRect(x + 9 - wf * 2, y + 10, 4, 1);
      break;
    case T.BASE:
      ctx.fillStyle = "#222";
      ctx.fillRect(x, y, TILE, TILE);
      // drawn as a 2x2 group, we draw the star later
      break;
    case T.BASE_DEAD:
      ctx.fillStyle = "#111";
      ctx.fillRect(x, y, TILE, TILE);
      break;
  }
}

function drawBaseStar() {
  // find top-left of base
  let br = -1, bc = -1, dead = false;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (map[r][c] === T.BASE || map[r][c] === T.BASE_DEAD) {
        if (br === -1 || r < br || (r === br && c < bc)) { br = r; bc = c; }
        if (map[r][c] === T.BASE_DEAD) dead = true;
      }
    }
  }
  if (br < 0) return;
  const x = bc * TILE, y = br * TILE;
  ctx.fillStyle = dead ? "#552222" : "#f7d51d";
  // simple eagle shape
  ctx.fillRect(x + 4,  y + 4,  24, 4);
  ctx.fillRect(x + 8,  y + 8,  16, 16);
  ctx.fillRect(x + 12, y + 24, 8, 4);
  ctx.fillStyle = dead ? "#220000" : "#7a5a00";
  ctx.fillRect(x + 12, y + 12, 2, 2);
  ctx.fillRect(x + 18, y + 12, 2, 2);
}

function drawGrass() {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (map[r][c] !== T.GRASS) continue;
      const x = c * TILE, y = r * TILE;
      ctx.fillStyle = "#1e6e1e";
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = "#3aa83a";
      ctx.fillRect(x + 2, y + 2, 3, 3);
      ctx.fillRect(x + 8, y + 4, 3, 3);
      ctx.fillRect(x + 4, y + 9, 3, 3);
      ctx.fillRect(x + 11, y + 10, 3, 3);
    }
  }
}

function drawTank(t) {
  if (!t.alive) return;
  const x = t.x, y = t.y;

  // blink while invulnerable
  if (t.spawnInvuln > 0 && Math.floor(t.spawnInvuln / 4) % 2 === 0) return;

  // body
  ctx.fillStyle = t.color;
  ctx.fillRect(x + 2,  y + 2,  6,  28);
  ctx.fillRect(x + 24, y + 2,  6,  28);
  ctx.fillRect(x + 8,  y + 6,  16, 20);

  // turret base
  ctx.fillStyle = "#222";
  ctx.fillRect(x + 12, y + 10, 8, 12);

  // cannon
  ctx.fillStyle = t.color;
  if (t.dir === DIR.UP)    ctx.fillRect(x + 14, y - 2, 4, 14);
  if (t.dir === DIR.DOWN)  ctx.fillRect(x + 14, y + 20, 4, 14);
  if (t.dir === DIR.LEFT)  ctx.fillRect(x - 2, y + 14, 14, 4);
  if (t.dir === DIR.RIGHT) ctx.fillRect(x + 20, y + 14, 14, 4);

  // tread "stripe" animation
  ctx.fillStyle = "#000";
  const stripe = Math.floor(performance.now() / 60) % 4;
  for (let i = 0; i < 7; i++) {
    if ((i + stripe) % 2 === 0) {
      ctx.fillRect(x + 2,  y + 2 + i * 4, 6, 2);
      ctx.fillRect(x + 24, y + 2 + i * 4, 6, 2);
    }
  }
}

function drawBullets() {
  for (const b of state.bullets) {
    if (!b.alive) continue;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(b.x, b.y, b.w, b.h);
  }
}

function drawEffects() {
  for (const e of state.effects) {
    if (e.kind === "spark") {
      ctx.fillStyle = "#ffaa00";
      ctx.fillRect(e.x + 6, e.y + 6, 4, 4);
      ctx.fillRect(e.x + 2, e.y + 10, 3, 3);
      ctx.fillRect(e.x + 10, e.y + 2, 3, 3);
    } else if (e.kind === "boom") {
      const f = e.t / e.life;
      const size = 8 + f * 28;
      ctx.fillStyle = f < 0.5 ? "#ffe14d" : "#ff5e1a";
      ctx.fillRect(e.x + (TANK - size) / 2, e.y + (TANK - size) / 2, size, size);
      ctx.fillStyle = "#ffffff";
      const s2 = size * 0.4;
      ctx.fillRect(e.x + (TANK - s2) / 2, e.y + (TANK - s2) / 2, s2, s2);
    }
  }
}

function draw() {
  // background
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);

  // non-grass tiles
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      if (map[r][c] !== T.GRASS) drawTile(r, c);

  drawBaseStar();

  // tanks
  if (state.player) drawTank(state.player);
  for (const e of state.enemies) drawTank(e);

  drawBullets();

  // grass on top so it hides tanks
  drawGrass();

  drawEffects();
}

// =====================================================
// LOOP
// =====================================================
function updateHUD() {
  document.getElementById("stage").textContent = state.stage;
  document.getElementById("enemies-left").textContent =
    state.enemiesRemaining + state.enemiesOnField;
  document.getElementById("lives").textContent = state.lives;
  document.getElementById("score").textContent = state.score;
}

function loop() {
  if (state.running && !state.paused && !state.gameOver) {
    updatePlayer();
    updateEnemies();
    updateBullets();
    updateEffects();
    trySpawnEnemy();

    // win check
    if (state.enemiesRemaining <= 0 && state.enemiesOnField <= 0) {
      gameOver(true);
    }
    // base check
    if (!state.baseAlive) {
      gameOver(false);
    }
  }
  draw();
  updateHUD();
  requestAnimationFrame(loop);
}

function gameOver(won) {
  if (state.gameOver) return;
  state.gameOver = true;
  state.running = false;
  state.won = won;
  const overlay = document.getElementById("overlay");
  document.getElementById("overlay-title").textContent = won ? "VICTORY!" : "GAME OVER";
  document.getElementById("overlay-text").textContent =
    `Score: ${state.score}  —  Press START to play again.`;
  document.getElementById("start-btn").textContent = "RESTART";
  overlay.classList.add("show");
}

function startGame() {
  state.running = true;
  state.paused = false;
  state.gameOver = false;
  state.won = false;
  state.stage = 1;
  state.lives = 3;
  state.score = 0;
  state.enemiesRemaining = 20;
  state.enemiesOnField = 0;
  state.enemies = [];
  state.bullets = [];
  state.effects = [];
  state.spawnTimer = 60;
  state.baseAlive = true;
  map = buildLevel();
  spawnPlayer();
  document.getElementById("overlay").classList.remove("show");
}

document.getElementById("start-btn").addEventListener("click", () => {
  if (state.paused) {
    togglePause();
  } else {
    startGame();
  }
});

// kick off render loop (game starts on START click)
map = buildLevel();
draw();
requestAnimationFrame(loop);
