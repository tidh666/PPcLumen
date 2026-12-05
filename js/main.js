/* LUMEN KEEP — main.js: game state machine, loop, HUD */
(function () {
  'use strict';

  const MAP = window.LUMEN_MAP;
  const Input = window.LUMEN_INPUT;
  const R2D = window.LUMEN_RENDER2D;
  const R3D = window.LUMEN_RENDER3D;

  // ---- tunables ----
  const PLAYER_SPEED = 4.2;       // tiles/sec
  const TURBO_MULT = 1.9;
  const MAX_HP = 100;
  const HP_DRAIN = 28;            // per second while touched by specter
  const MAX_TURBO = 100;
  const TURBO_DRAIN = 35;         // per second while boosting
  const TURBO_REGEN = 4;          // per second passive
  const CRYSTAL_TURBO_BONUS = 30;
  const FLARE_COOLDOWN = 5;       // seconds
  const FLARE_DURATION = 0.5;
  const FLARE_RADIUS = 4.5;       // tiles
  const FLARE_STUN = 3;           // seconds
  const SPECTER_SPEED = 2.2;
  const SPECTER_COUNT = 6;
  const CRYSTAL_COUNT = 5;
  const PLAYER_RADIUS = 0.32;     // collision radius in tiles

  const $ = id => document.getElementById(id);

  const ui = {
    hud: $('hud'), touch: $('touch'), menu: $('menu'), overlay: $('overlay'),
    hpFill: $('hpFill'), turboFill: $('turboFill'), crystalCount: $('crystalCount'),
    ovTitle: $('ovTitle'), ovText: $('ovText'),
    canvas2d: $('game2d'), div3d: $('three3d')
  };

  let mode = null;          // '2d' | '3d' | null
  let running = false;
  let lastTime = 0;
  let rafId = null;

  const state = {
    player: { x: 1.5, y: 1.5, dir: { x: 0, y: 1 } },
    hp: MAX_HP,
    turbo: MAX_TURBO,
    crystals: [],
    portal: { x: 0, y: 0, active: false },
    specters: [],
    flare: { active: false, t: 0, cooldown: 0 },
    collected: 0,
    time: 0
  };

  // ---------- setup ----------
  function resetGame() {
    // spawn player on a floor cell
    const start = MAP.randomFloor(null, Math.random);
    state.player.x = start.x + 0.5;
    state.player.y = start.y + 0.5;
    state.player.dir = { x: 0, y: 1 };
    state.hp = MAX_HP;
    state.turbo = MAX_TURBO;
    state.collected = 0;
    state.time = 0;
    state.flare = { active: false, t: 0, cooldown: 0 };

    // crystals far from player
    state.crystals = [];
    for (let i = 0; i < CRYSTAL_COUNT; i++) {
      const c = MAP.randomFloor({ x: start.x, y: start.y, minDist: 6 }, Math.random);
      state.crystals.push({ x: c.x + 0.5, y: c.y + 0.5, taken: false });
    }

    // portal far from player
    const p = MAP.randomFloor({ x: start.x, y: start.y, minDist: 10 }, Math.random);
    state.portal.x = p.x + 0.5;
    state.portal.y = p.y + 0.5;
    state.portal.active = false;

    // specters away from player
    state.specters = [];
    for (let i = 0; i < SPECTER_COUNT; i++) {
      const s = MAP.randomFloor({ x: start.x, y: start.y, minDist: 8 }, Math.random);
      state.specters.push({ x: s.x + 0.5, y: s.y + 0.5, stun: 0 });
    }
    updateHud();
  }

  function startGame(m) {
    mode = m;
    ui.menu.classList.add('hidden');
    ui.overlay.classList.add('hidden');
    ui.hud.classList.remove('hidden');
    if (m === '2d') {
      ui.div3d.classList.add('hidden');
      ui.canvas2d.classList.remove('hidden');
      R2D.init(ui.canvas2d);
    } else {
      ui.canvas2d.classList.add('hidden');
      ui.div3d.classList.remove('hidden');
      R3D.init(ui.div3d);
    }
    resetGame();
    if (Input.isTouch) ui.touch.classList.remove('hidden');
    running = true;
    lastTime = performance.now();
    if (rafId) cancelAnimationFrame(rafId);
    loop(lastTime);
  }

  function stopGame() {
    running = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    if (mode === '2d') { ui.canvas2d.classList.add('hidden'); R2D.dispose(); }
    else if (mode === '3d') { ui.div3d.classList.add('hidden'); R3D.dispose(); }
    ui.hud.classList.add('hidden');
    ui.touch.classList.add('hidden');
    mode = null;
  }

  function endGame(win) {
    running = false;
    ui.ovTitle.textContent = win ? '¡ESCAPASTE!' : 'DERROTA';
    ui.ovTitle.className = win ? 'win' : 'lose';
    ui.ovText.textContent = win
      ? `Cristales: ${state.collected}/${CRYSTAL_COUNT} — el portal te aceptó.`
      : 'Los espectros apagaron tu luz…';
    ui.overlay.classList.remove('hidden');
  }

  function backToMenu() {
    stopGame();
    ui.overlay.classList.add('hidden');
    ui.menu.classList.remove('hidden');
  }

  // ---------- collision ----------
  function collides(x, y) {
    // check 4 corners of player AABB against walls
    const r = PLAYER_RADIUS;
    const pts = [
      [x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r]
    ];
    for (const [px, py] of pts) {
      if (MAP.isWall(Math.floor(px), Math.floor(py))) return true;
    }
    return false;
  }

  function moveWithCollision(ent, dx, dy) {
    if (!collides(ent.x + dx, ent.y)) ent.x += dx;
    if (!collides(ent.x, ent.y + dy)) ent.y += dy;
  }

  // ---------- update ----------
  function update(dt) {
    state.time += dt;
    Input.update();

    const p = state.player;

    // ---- flare ----
    if (state.flare.cooldown > 0) state.flare.cooldown -= dt;
    if (Input.consumeFlare() && state.flare.cooldown <= 0) {
      state.flare.active = true;
      state.flare.t = 0;
      state.flare.cooldown = FLARE_COOLDOWN;
      for (const s of state.specters) {
        const d = Math.hypot(s.x - p.x, s.y - p.y);
        if (d < FLARE_RADIUS) s.stun = FLARE_STUN;
      }
    }
    if (state.flare.active) {
      state.flare.t += dt;
      if (state.flare.t > FLARE_DURATION) state.flare.active = false;
    }

    // ---- movement + turbo ----
    const moving = Math.hypot(Input.moveX, Input.moveY) > 0.15;
    let speed = PLAYER_SPEED;
    if (Input.turboHeld && moving && state.turbo > 0) {
      speed *= TURBO_MULT;
      state.turbo = Math.max(0, state.turbo - TURBO_DRAIN * dt);
    } else {
      state.turbo = Math.min(MAX_TURBO, state.turbo + TURBO_REGEN * dt);
    }
    if (moving) {
      const dx = Input.moveX * speed * dt;
      const dy = Input.moveY * speed * dt;
      moveWithCollision(p, dx, dy);
      const len = Math.hypot(Input.moveX, Input.moveY);
      p.dir = { x: Input.moveX / len, y: Input.moveY / len };
    }

    // ---- crystals ----
    for (const c of state.crystals) {
      if (c.taken) continue;
      if (Math.hypot(c.x - p.x, c.y - p.y) < 0.6) {
        c.taken = true;
        state.collected++;
        state.turbo = Math.min(MAX_TURBO, state.turbo + CRYSTAL_TURBO_BONUS);
        if (state.collected >= CRYSTAL_COUNT) state.portal.active = true;
      }
    }

    // ---- specters ----
    for (const s of state.specters) {
      if (s.stun > 0) { s.stun -= dt; continue; }
      const dx = p.x - s.x, dy = p.y - s.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.001) {
        const step = SPECTER_SPEED * dt;
        moveWithCollision(s, dx / d * step, dy / d * step);
      }
      if (d < 0.55) {
        state.hp -= HP_DRAIN * dt;
        if (state.hp <= 0) { state.hp = 0; updateHud(); endGame(false); return; }
      }
    }

    // ---- portal / win ----
    if (state.portal.active && Math.hypot(state.portal.x - p.x, state.portal.y - p.y) < 0.7) {
      updateHud();
      endGame(true);
      return;
    }

    updateHud();
  }

  function updateHud() {
    ui.hpFill.style.width = (state.hp / MAX_HP * 100) + '%';
    ui.turboFill.style.width = (state.turbo / MAX_TURBO * 100) + '%';
    ui.crystalCount.textContent = `💎 ${state.collected}/${CRYSTAL_COUNT}`;
  }

  // ---------- loop ----------
  function loop(now) {
    if (!running) return;
    rafId = requestAnimationFrame(loop);
    let dt = (now - lastTime) / 1000;
    lastTime = now;
    if (dt > 0.1) dt = 0.1; // clamp tab-switch spikes
    update(dt);
    if (!running) return; // update may have ended the game
    if (mode === '2d') R2D.draw(state);
    else if (mode === '3d') R3D.draw(state, dt);
  }

  // ---------- wiring ----------
  window.addEventListener('DOMContentLoaded', () => {
    Input.init();
    $('btn2d').addEventListener('click', () => startGame('2d'));
    $('btn3d').addEventListener('click', () => startGame('3d'));
    $('btnRetry').addEventListener('click', () => { if (mode) startGame(mode); });
    $('btnMenu2').addEventListener('click', backToMenu);
    $('btnMenuHud').addEventListener('click', backToMenu);
  });
})();