/* LUMEN KEEP — input.js: touch joystick + buttons + keyboard */
(function () {
  'use strict';

  const Input = {
    moveX: 0, moveY: 0,          // -1..1 joystick vector
    turboHeld: false,
    flarePressed: false,         // edge-triggered, consumed by main loop
    isTouch: false,

    keys: {},

    init() {
      this.isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

      // ---- Keyboard ----
      window.addEventListener('keydown', e => {
        this.keys[e.code] = true;
        if (e.code === 'Space' || e.code === 'KeyZ') { this.flarePressed = true; e.preventDefault(); }
        if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
      });
      window.addEventListener('keyup', e => { this.keys[e.code] = false; });
      window.addEventListener('blur', () => { this.keys = {}; this.turboHeld = false; });

      // ---- Touch joystick ----
      const zone = document.getElementById('joyZone');
      const base = document.getElementById('joyBase');
      const knob = document.getElementById('joyKnob');
      let joyId = null, joyCx = 0, joyCy = 0;
      const R = 55; // max knob radius px

      const showJoy = (x, y) => {
        base.style.display = 'block';
        base.style.left = (x - 55) + 'px';
        base.style.top = (y - 55) + 'px';
        knob.style.left = '50%'; knob.style.top = '50%';
      };
      const hideJoy = () => {
        base.style.display = 'none';
        joyId = null;
        this.moveX = 0; this.moveY = 0;
      };

      zone.addEventListener('touchstart', e => {
        e.preventDefault();
        if (joyId !== null) return;
        const t = e.changedTouches[0];
        joyId = t.identifier;
        joyCx = t.clientX; joyCy = t.clientY;
        showJoy(joyCx, joyCy);
      }, { passive: false });

      zone.addEventListener('touchmove', e => {
        e.preventDefault();
        for (const t of e.changedTouches) {
          if (t.identifier !== joyId) continue;
          let dx = t.clientX - joyCx, dy = t.clientY - joyCy;
          const len = Math.hypot(dx, dy);
          if (len > R) { dx = dx / len * R; dy = dy / len * R; }
          knob.style.left = `calc(50% + ${dx}px)`;
          knob.style.top = `calc(50% + ${dy}px)`;
          this.moveX = dx / R; this.moveY = dy / R;
        }
      }, { passive: false });

      const endJoy = e => {
        for (const t of e.changedTouches) {
          if (t.identifier === joyId) hideJoy();
        }
      };
      zone.addEventListener('touchend', endJoy);
      zone.addEventListener('touchcancel', endJoy);

      // ---- Buttons ----
      const bindHold = (el, prop) => {
        el.addEventListener('touchstart', e => { e.preventDefault(); this[prop] = true; }, { passive: false });
        el.addEventListener('touchend', e => { e.preventDefault(); this[prop] = false; }, { passive: false });
        el.addEventListener('touchcancel', () => { this[prop] = false; });
      };
      bindHold(document.getElementById('btnTurbo'), 'turboHeld');

      const flareBtn = document.getElementById('btnFlare');
      flareBtn.addEventListener('touchstart', e => { e.preventDefault(); this.flarePressed = true; }, { passive: false });
      // mouse fallback for desktop testing on the buttons
      flareBtn.addEventListener('mousedown', () => { this.flarePressed = true; });
      const turboBtn = document.getElementById('btnTurbo');
      turboBtn.addEventListener('mousedown', () => { this.turboHeld = true; });
      window.addEventListener('mouseup', () => { this.turboHeld = false; });

      // show touch controls only on touch devices
      document.getElementById('touch').classList.toggle('hidden', !this.isTouch);
    },

    // call once per frame; merges keyboard into move vector
    update() {
      if (!this.isTouch) {
        let x = 0, y = 0;
        if (this.keys['KeyW'] || this.keys['ArrowUp']) y -= 1;
        if (this.keys['KeyS'] || this.keys['ArrowDown']) y += 1;
        if (this.keys['KeyA'] || this.keys['ArrowLeft']) x -= 1;
        if (this.keys['KeyD'] || this.keys['ArrowRight']) x += 1;
        const len = Math.hypot(x, y);
        if (len > 0) { this.moveX = x / len; this.moveY = y / len; }
        else { this.moveX = 0; this.moveY = 0; }
        this.turboHeld = this.turboHeld || !!this.keys['ShiftLeft'] || !!this.keys['ShiftRight'];
      }
    },

    consumeFlare() {
      const f = this.flarePressed;
      this.flarePressed = false;
      return f;
    }
  };

  window.LUMEN_INPUT = Input;
})();