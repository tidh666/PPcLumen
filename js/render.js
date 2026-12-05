/* LUMEN KEEP — render.js: 2D pixel canvas + neon lightmap */
(function () {
  'use strict';

  const TILE = 48; // world px per tile

  const Render2D = {
    canvas: null, ctx: null,
    lightCanvas: null, lightCtx: null,

    init(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.lightCanvas = document.createElement('canvas');
      this.lightCtx = this.lightCanvas.getContext('2d');
      this.resize();
      window.addEventListener('resize', () => this.resize());
    },

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(window.innerWidth * dpr);
      this.canvas.height = Math.floor(window.innerHeight * dpr);
      this.lightCanvas.width = this.canvas.width;
      this.lightCanvas.height = this.canvas.height;
      this.ctx.imageSmoothingEnabled = false;
    },

    // state: { player:{x,y,dir}, crystals:[{x,y,taken}], portal:{x,y,active}, specters:[{x,y,stun}], flare:{active,t}, time }
    draw(state) {
      const ctx = this.ctx, W = this.canvas.width, H = this.canvas.height;
      const px = state.player.x * TILE, py = state.player.y * TILE;
      const camX = px - W / 2, camY = py - H / 2;
      const map = window.LUMEN_MAP;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#05070f';
      ctx.fillRect(0, 0, W, H);
      ctx.translate(-camX, -camY);

      // visible tile range
      const x0 = Math.max(0, Math.floor(camX / TILE) - 1);
      const y0 = Math.max(0, Math.floor(camY / TILE) - 1);
      const x1 = Math.min(map.w - 1, Math.ceil((camX + W) / TILE) + 1);
      const y1 = Math.min(map.h - 1, Math.ceil((camY + H) / TILE) + 1);

      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const wx = cx * TILE, wy = cy * TILE;
          if (map.isWall(cx, cy)) {
            ctx.fillStyle = '#0e1630';
            ctx.fillRect(wx, wy, TILE, TILE);
            // neon edge glow on walls adjacent to floor
            ctx.strokeStyle = 'rgba(0,229,255,0.55)';
            ctx.lineWidth = 2;
            ctx.strokeRect(wx + 1, wy + 1, TILE - 2, TILE - 2);
            ctx.fillStyle = 'rgba(0,229,255,0.08)';
            ctx.fillRect(wx + 6, wy + 6, TILE - 12, TILE - 12);
          } else {
            ctx.fillStyle = ((cx + cy) % 2 === 0) ? '#080c1a' : '#0a0f22';
            ctx.fillRect(wx, wy, TILE, TILE);
            // subtle grid
            ctx.strokeStyle = 'rgba(60,90,160,0.12)';
            ctx.lineWidth = 1;
            ctx.strokeRect(wx + .5, wy + .5, TILE, TILE);
          }
        }
      }

      const t = state.time;

      // crystals (violet pulsing diamonds)
      for (const c of state.crystals) {
        if (c.taken) continue;
        const cx = c.x * TILE + TILE / 2, cy = c.y * TILE + TILE / 2;
        const s = 10 + Math.sin(t * 4 + c.x) * 3;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(t * 1.5);
        ctx.fillStyle = '#b48cff';
        ctx.shadowColor = '#9d4dff';
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.moveTo(0, -s); ctx.lineTo(s * .7, 0); ctx.lineTo(0, s); ctx.lineTo(-s * .7, 0);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }

      // portal
      {
        const cx = state.portal.x * TILE + TILE / 2, cy = state.portal.y * TILE + TILE / 2;
        const active = state.portal.active;
        const r = 16 + Math.sin(t * 3) * 3;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = active ? 'rgba(0,255,136,0.85)' : 'rgba(0,255,136,0.15)';
        ctx.shadowColor = '#00ff88';
        ctx.shadowBlur = active ? 30 : 6;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = active ? '#6dff9e' : 'rgba(0,255,136,0.35)';
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      // specters (ghostly magenta)
      for (const s of state.specters) {
        const cx = s.x * TILE + TILE / 2, cy = s.y * TILE + TILE / 2;
        const bob = Math.sin(t * 5 + s.x * 2) * 3;
        ctx.save();
        ctx.translate(cx, cy + bob);
        const col = s.stun > 0 ? '#8fa5d0' : '#ff2d6d';
        ctx.fillStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(0, -4, 12, Math.PI, 0);
        ctx.lineTo(12, 10);
        for (let i = 2; i >= -2; i--) ctx.lineTo(i * 6, 10 + (i % 2 === 0 ? 0 : 6));
        ctx.closePath(); ctx.fill();
        // eyes
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#05070f';
        ctx.beginPath(); ctx.arc(-5, -6, 2.5, 0, Math.PI * 2); ctx.arc(5, -6, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // player (neon cyan knight-ish square with direction light)
      {
        const cx = px + TILE / 2, cy = py + TILE / 2;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.fillStyle = '#7af7ff';
        ctx.shadowColor = '#0ff';
        ctx.shadowBlur = 20;
        ctx.fillRect(-12, -12, 24, 24);
        ctx.fillStyle = '#05070f';
        ctx.fillRect(-7, -7, 14, 14);
        ctx.fillStyle = '#00e5ff';
        ctx.fillRect(-4, -4, 8, 8);
        ctx.restore();
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);

      // ---- lightmap pass: darkness with radial holes around light sources ----
      const lctx = this.lightCtx, lW = this.lightCanvas.width, lH = this.lightCanvas.height;
      lctx.setTransform(1, 0, 0, 1, 0, 0);
      lctx.globalCompositeOperation = 'source-over';
      lctx.fillStyle = 'rgba(2,3,10,0.82)';
      lctx.fillRect(0, 0, lW, lH);
      lctx.globalCompositeOperation = 'destination-out';

      const punch = (wx, wy, radius, strength) => {
        const sx = (wx - camX), sy = (wy - camY);
        const g = lctx.createRadialGradient(sx, sy, 0, sx, sy, radius);
        g.addColorStop(0, `rgba(0,0,0,${strength})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.fillStyle = g;
        lctx.beginPath();
        lctx.arc(sx, sy, radius, 0, Math.PI * 2);
        lctx.fill();
      };

      punch(px + TILE / 2, py + TILE / 2, TILE * 5.5, 1);
      for (const c of state.crystals) if (!c.taken) punch(c.x * TILE + TILE / 2, c.y * TILE + TILE / 2, TILE * 1.8, .8);
      punch(state.portal.x * TILE + TILE / 2, state.portal.y * TILE + TILE / 2, state.portal.active ? TILE * 3.5 : TILE * 1.5, .9);
      for (const s of state.specters) punch(s.x * TILE + TILE / 2, s.y * TILE + TILE / 2, TILE * 1.6, .7);
      if (state.flare.active) punch(px + TILE / 2, py + TILE / 2, TILE * (6 + state.flare.t * 14), 1);

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.lightCanvas, 0, 0);

      // flare flash tint
      if (state.flare.active) {
        ctx.fillStyle = `rgba(255,240,180,${Math.max(0, .35 - state.flare.t * .3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    },

    dispose() { this.canvas = null; this.ctx = null; }
  };

  window.LUMEN_RENDER2D = Render2D;
})();