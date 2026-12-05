/*
 * The face: a desk robot's eyes (Worldly's Face.java, ported as it is). Each of 23 expressions is its two eyes traced
 * from reference sheets as outlines of 64 points (face/eyes.json, or face/eyes.js for pages opened from disk), in the
 * robot's head widths. The eyes morph point by point from one expression to the next, blink as the robot does (both
 * squeezing into one long line), glance about at rest, roll when dizzy, nod off when left alone and wake up surprised.
 *
 *   const face = new NovaFace(document.querySelector('.face'));   // fills the element, a circle
 *   face.flash('glee', 1600);    // an expression for a while, then the resting one
 *   face.rest('happy');          // the expression it goes back to
 *   face.snap('awe');            // straight to one, no morph (for still pictures)
 *   NovaFace.drawEyes(ctx, 'glee', cx, cy, head, 0.75, '#F5F4FA');  // one expression on any canvas (mood rings)
 *
 * The app's names for what's happening map to the robot's expressions (NovaFace.ALIASES): thinking is focused
 * (looking up and aside), approve is happy, excited is glee, poker is unimpressed, confused is skeptical, rich is
 * awe, sad is sad looking down, dizzy is scared with the eyes rolling, playful is a wink, cool is suspicious.
 */
(function (root) {
  const MID_Y = -0.585, HEAD_TO_CIRCLE = 1.82, LIFT = 0.75, IDLE_MS = 45000;
  const ALIASES = {
    laugh: 'neutral', normal: 'neutral', thinking: 'focused', approve: 'happy', grateful: 'happy', excited: 'glee',
    love: 'glee', poker: 'unimpressed', bored: 'frustrated', confused: 'skeptical', rich: 'awe', sad: 'saddown',
    dizzy: 'scared', playful: 'wink', kiss: 'wink', cool: 'suspicious',
  };
  const data = () => root.NOVA_EYES;
  const eyesFor = (name) => { const e = ALIASES[name] || name; return data().looks[e] ? e : 'neutral'; };
  const decel = (k) => (t) => 1 - Math.pow(1 - t, 2 * k);

  /** Adds one eye's smooth outline (through the middles of its sides, its points the curves' handles) to `ctx`. */
  function trace(ctx, eye, n, x, y) {
    for (let i = 0; i <= n; i++) {
      const k = (i % n) * 2, k2 = ((i + 1) % n) * 2;
      const mx = x((eye[k] + eye[k2]) / 2), my = y((eye[k + 1] + eye[k2 + 1]) / 2);
      if (i === 0) ctx.moveTo(mx, my); else ctx.quadraticCurveTo(x(eye[k]), y(eye[k + 1]), mx, my);
    }
    ctx.closePath();
  }

  const meanY = (eyes, n) => { let m = 0; for (const e of eyes) for (let i = 1; i < 2 * n; i += 2) m += e[i]; return m / (2 * n); };

  /** An expression's two eyes on `ctx`: the head `head` px wide, the eyes' middle at (cx, cy), `lift` of the robot's up and down kept. */
  function drawEyes(ctx, expression, cx, cy, head, lift, color) {
    const d = data(), e = d.looks[eyesFor(expression)], n = d.points;
    cy -= (meanY(e, n) - MID_Y) * (1 - lift) * head;
    ctx.beginPath();
    for (const eye of e) trace(ctx, eye, n, (v) => cx + v * head, (v) => cy + (v - MID_Y) * head);
    ctx.fillStyle = color || '#F5F4FA';
    ctx.fill();
  }

  class NovaFace {
    constructor(el, opts = {}) {
      this.el = el;
      this.color = opts.color || '#F5F4FA';
      this.live = opts.live !== false;
      this.canvas = document.createElement('canvas');
      this.canvas.style.cssText = 'width:100%;height:100%;display:block';
      el.appendChild(this.canvas);
      this.n = data().points;
      this.cur = this.copy(data().looks[eyesFor(opts.expression || 'neutral')]);
      this.curName = eyesFor(opts.expression || 'neutral');
      this.restName = this.curName;
      this.blink = 0; this.lookX = 0; this.lookY = 0; this.anims = {}; this.timers = new Set();
      el.addEventListener('click', () => this.flash(['glee', 'wink', 'happy', 'awe', 'surprised'][Math.floor(Math.random() * 5)], 1600));
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', 'Face');
      new ResizeObserver(() => this.draw()).observe(el);
      if (this.live && !matchMedia('(prefers-reduced-motion: reduce)').matches) this.startIdle();
      this.draw();
    }

    copy(e) { return e.map((side) => side.slice()); }
    later(fn, ms) { const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms); this.timers.add(t); return t; }
    clear() { for (const t of this.timers) clearTimeout(t); this.timers.clear(); }

    /** Runs `step(t)` from 0 to 1 over `ms` under `ease`, as the animation named `key` (one at a time). */
    animate(key, ms, ease, step) {
      if (this.anims[key]) cancelAnimationFrame(this.anims[key]);
      const t0 = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - t0) / ms);
        step(ease ? ease(t) : t);
        this.draw();
        this.anims[key] = t < 1 ? requestAnimationFrame(tick) : 0;
      };
      this.anims[key] = requestAnimationFrame(tick);
    }

    rest(name) { this.restName = eyesFor(name); if (!this.flashing && !this.asleep()) this.show(this.restName); }

    flash(name, ms) {
      this.touch();
      this.show(name);
      this.flashing = true;
      clearTimeout(this.backTimer);
      this.backTimer = this.later(() => { this.flashing = false; this.show(this.restName); }, ms);
    }

    touch() {
      clearTimeout(this.dozeTimer);
      if (this.asleep()) {
        this.clear();
        this.startIdle();
        this.show('surprised');
        this.flashing = true;
        this.backTimer = this.later(() => { this.flashing = false; this.show(this.restName); }, 700);
      }
      this.dozeTimer = this.later(() => this.doze(), IDLE_MS);
    }

    asleep() { return this.curName === 'sleepy' || this.curName === 'asleep'; }

    show(name) {
      const e = eyesFor(name);
      this.spinning = false;
      if (name === 'dizzy') this.spin();
      if (name === 'thinking') this.glance(0.7, -0.7);
      else if (e !== 'neutral' && name !== 'dizzy') this.glance(0, 0);
      if (e === this.curName) return;
      this.curName = e;
      const from = this.copy(this.cur), to = data().looks[e];
      this.animate('morph', 220, decel(1.4), (t) => {
        for (let s = 0; s < 2; s++) for (let i = 0; i < 2 * this.n; i++) this.cur[s][i] = from[s][i] + (to[s][i] - from[s][i]) * t;
      });
    }

    snap(name) {
      this.curName = eyesFor(name);
      this.cur = this.copy(data().looks[this.curName]);
      this.blink = 0;
      this.lookX = name === 'thinking' ? 0.7 : 0;
      this.lookY = name === 'thinking' ? -0.7 : 0;
      this.draw();
    }

    doze() {
      clearTimeout(this.backTimer);
      this.flashing = false;
      this.show('sleepy');
      this.later(() => { this.clear(); this.glance(0, 0); this.show('asleep'); }, 1600);
    }

    blinkOnce(twice) {
      const h = (e) => { let lo = 1e9, hi = -1e9; for (let i = 1; i < e.length; i += 2) { lo = Math.min(lo, e[i]); hi = Math.max(hi, e[i]); } return hi - lo; };
      if (this.asleep() || h(this.cur[0]) < 0.06) return;
      const tri = (t) => 1 - Math.abs(2 * t - 1);
      this.animate('blink', twice ? 360 : 180, null, (t) => { this.blink = tri(twice ? (t * 2) % 1 : t); });
    }

    glance(x, y) {
      const x0 = this.lookX, y0 = this.lookY;
      this.animate('glance', 170, decel(1), (k) => { this.lookX = x0 + (x - x0) * k; this.lookY = y0 + (y - y0) * k; });
    }

    spin() {
      this.spinning = true;
      this.animate('glance', 900, null, (t) => {
        if (!this.spinning) return;
        const a = t * Math.PI * 4;
        this.lookX = Math.cos(a) * 0.7;
        this.lookY = Math.sin(a) * 0.5;
      });
    }

    startIdle() {
      const blinkLater = () => { this.blinkOnce(Math.random() < 0.15); this.later(blinkLater, 2600 + Math.random() * 3600); };
      const glanceLater = () => {
        if (!this.flashing && this.curName === 'neutral') {
          const aside = Math.random() < 0.55;
          this.glance(aside ? Math.random() * 1.6 - 0.8 : 0, aside ? Math.random() * 0.8 - 0.4 : 0);
        }
        this.later(glanceLater, 1500 + Math.random() * 2600);
      };
      this.later(blinkLater, 1800 + Math.random() * 2000);
      this.later(glanceLater, 1200 + Math.random() * 1500);
      this.dozeTimer = this.later(() => this.doze(), IDLE_MS);
    }

    draw() {
      const r = this.el.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
      const ctx = this.canvas.getContext('2d'), n = this.n, s = Math.min(w, h) * HEAD_TO_CIRCLE;
      ctx.clearRect(0, 0, w, h);
      const ox = w / 2 + this.lookX * 0.045 * s;
      let oy = h / 2 + this.lookY * 0.035 * s;
      oy -= (meanY(this.cur, n) - MID_Y) * (1 - LIFT) * s;
      const blinkTo = this.blink > 0 ? data().looks.blinklow : null;
      ctx.beginPath();
      for (let side = 0; side < 2; side++) {
        let e = this.cur[side];
        if (blinkTo) { // both eyes squeeze into the robot's one long line, at their own height
          const b = blinkTo[side];
          let cy = 0, by = 0;
          for (let i = 1; i < 2 * n; i += 2) { cy += e[i]; by += b[i]; }
          cy /= n; by /= n;
          e = e.map((v, i) => v + ((i % 2 ? b[i] - by + cy : b[i]) - v) * this.blink);
        }
        trace(ctx, e, n, (v) => ox + v * s, (v) => oy + (v - MID_Y) * s);
      }
      ctx.fillStyle = this.color;
      ctx.fill();
    }
  }

  NovaFace.drawEyes = drawEyes;
  NovaFace.ALIASES = ALIASES;
  NovaFace.HEAD_TO_CIRCLE = HEAD_TO_CIRCLE;
  NovaFace.LIFT = LIFT;
  NovaFace.expressions = () => Object.keys(data().looks);
  root.NovaFace = NovaFace;
})(typeof window !== 'undefined' ? window : globalThis);
