/* ==========================================================================
   制御工学アトラス (Control Engineering Atlas) — Numerical Solvers & Canvas Sims
   ========================================================================== */

(function () {
  "use strict";

  /* ------------------------------------------------------------------------
     Shared Canvas & Theme Utilities
     ------------------------------------------------------------------------ */
  function isDark() {
    return document.documentElement.getAttribute("data-theme") === "dark";
  }

  function palette() {
    if (isDark()) {
      return {
        bg: "#0e1520",
        bgTint: "#131c29",
        grid: "rgba(148, 163, 184, 0.13)",
        axis: "rgba(203, 213, 225, 0.45)",
        text: "#e2e8f0",
        muted: "#94a3b8",
        accent: "#38bdf8",
        accentFill: "rgba(56, 189, 248, 0.14)",
        teal: "#2dd4bf",
        amber: "#f59e0b",
        amberFill: "rgba(245, 158, 11, 0.15)",
        emerald: "#34d399",
        emeraldFill: "rgba(52, 211, 153, 0.12)",
        crimson: "#f87171",
        crimsonFill: "rgba(248, 113, 113, 0.14)",
        slate: "#cbd5e1",
        track: "#243244"
      };
    }
    return {
      bg: "#fafcff",
      bgTint: "#f1f5fa",
      grid: "rgba(15, 23, 42, 0.08)",
      axis: "rgba(15, 23, 42, 0.36)",
      text: "#0f172a",
      muted: "#64748b",
      accent: "#0b5ed7",
      accentFill: "rgba(11, 94, 215, 0.11)",
      teal: "#0d9488",
      amber: "#d97706",
      amberFill: "rgba(217, 119, 6, 0.12)",
      emerald: "#059669",
      emeraldFill: "rgba(5, 150, 105, 0.1)",
      crimson: "#dc2626",
      crimsonFill: "rgba(220, 38, 38, 0.1)",
      slate: "#475569",
      track: "#cbd5e1"
    };
  }

  function prepCanvas(canvas) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(200, Math.round(rect.width || canvas.clientWidth || 600));
    const h = Math.max(140, Math.round(rect.height || canvas.clientHeight || 280));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h, p: palette() };
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function niceTicks(min, max, count) {
    const span = max - min;
    if (span <= 0) return [min];
    const rough = span / Math.max(2, count);
    const mag = Math.pow(10, Math.floor(Math.log10(rough)));
    const norm = rough / mag;
    let step = mag;
    if (norm >= 5) step = 5 * mag;
    else if (norm >= 2) step = 2 * mag;
    const start = Math.ceil(min / step) * step;
    const out = [];
    for (let v = start; v <= max + step * 1e-6; v += step) {
      out.push(Math.abs(v) < 1e-9 ? 0 : Number(v.toFixed(6)));
    }
    return out;
  }

  /* ------------------------------------------------------------------------
     Complex Arithmetic & Polynomial Root Solver (Durand-Kerner)
     ------------------------------------------------------------------------ */
  function cAdd(a, b) { return { re: a.re + b.re, im: a.im + b.im }; }
  function cSub(a, b) { return { re: a.re - b.re, im: a.im - b.im }; }
  function cMul(a, b) { return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re }; }
  function cDiv(a, b) {
    const d = b.re * b.re + b.im * b.im || 1e-18;
    return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
  }
  function cAbs(a) { return Math.hypot(a.re, a.im); }

  function evalPolyC(coeffs, z) {
    let acc = { re: coeffs[0], im: 0 };
    for (let i = 1; i < coeffs.length; i++) {
      acc = cMul(acc, z);
      acc.re += coeffs[i];
    }
    return acc;
  }

  function solvePolyRoots(rawCoeffs) {
    // Strip leading zeros
    let idx = 0;
    while (idx < rawCoeffs.length - 1 && Math.abs(rawCoeffs[idx]) < 1e-12) idx++;
    const coeffs = rawCoeffs.slice(idx);
    const n = coeffs.length - 1;
    if (n <= 0) return [];
    const lead = coeffs[0];
    const monic = coeffs.map((c) => c / lead);

    if (n === 1) return [{ re: -monic[1], im: 0 }];
    if (n === 2) {
      const b = monic[1];
      const c = monic[2];
      const disc = b * b - 4 * c;
      if (disc >= 0) {
        const s = Math.sqrt(disc);
        return [{ re: (-b + s) / 2, im: 0 }, { re: (-b - s) / 2, im: 0 }];
      }
      const s = Math.sqrt(-disc);
      return [{ re: -b / 2, im: s / 2 }, { re: -b / 2, im: -s / 2 }];
    }

    // Cauchy radius bound
    let maxC = 1;
    for (let i = 1; i <= n; i++) maxC = Math.max(maxC, Math.abs(monic[i]));
    const R = 1 + Math.min(maxC, 12);
    const roots = [];
    for (let k = 0; k < n; k++) {
      const ang = (2 * Math.PI * k) / n + 0.173;
      roots.push({ re: R * Math.cos(ang), im: R * Math.sin(ang) });
    }

    for (let iter = 0; iter < 85; iter++) {
      let maxDelta = 0;
      for (let i = 0; i < n; i++) {
        const pz = evalPolyC(monic, roots[i]);
        let denom = { re: 1, im: 0 };
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          denom = cMul(denom, cSub(roots[i], roots[j]));
        }
        const delta = cDiv(pz, denom);
        roots[i] = cSub(roots[i], delta);
        maxDelta = Math.max(maxDelta, cAbs(delta));
      }
      if (maxDelta < 1e-10) break;
    }

    return roots.map((r) => ({
      re: Math.abs(r.re) < 1e-7 ? 0 : r.re,
      im: Math.abs(r.im) < 1e-6 ? 0 : r.im
    }));
  }

  /* ------------------------------------------------------------------------
     0. Hero Live Real-Time Servo / Altitude Feedback Oscilloscope
     ------------------------------------------------------------------------ */
  function createHeroSim(canvas, onTelemetry) {
    const state = {
      mode: "closed", // "closed" | "open"
      target: 0.65,
      y: 0.1,
      vy: 0,
      integ: 0,
      disturbance: 0,
      distTimer: 0,
      time: 0,
      autoSwitchTimer: 0,
      history: [] // { r, y, d }
    };
    const maxPts = 220;
    for (let i = 0; i < maxPts; i++) {
      state.history.push({ r: state.target, y: state.target, d: 0 });
    }

    function stepPhysics(dt) {
      state.time += dt;
      state.autoSwitchTimer += dt;
      if (state.autoSwitchTimer > 5.8) {
        state.autoSwitchTimer = 0;
        state.target = state.target > 0.5 ? 0.28 : 0.72;
      }

      if (state.distTimer > 0) {
        state.distTimer = Math.max(0, state.distTimer - dt);
        if (state.distTimer === 0) state.disturbance = 0;
      }

      const subSteps = 4;
      const h = dt / subSteps;
      let u = 0;
      for (let s = 0; s < subSteps; s++) {
        // Plant: 0.32 * y'' + 0.85 * y' + 1.0 * y = 0.86 * (u + d)   (slight 14% model mismatch!)
        const err = state.target - state.y;
        if (state.mode === "closed") {
          state.integ = clamp(state.integ + err * h, -1.6, 1.6);
          u = 4.6 * err + 3.4 * state.integ - 0.85 * state.vy;
        } else {
          // Open-loop feedforward assumes nominal gain 1.0
          u = state.target;
          state.integ = 0;
        }
        u = clamp(u, -4.5, 4.5);
        const plantGain = 0.86; // real-world 14% gain drop vs nominal
        const acc = (plantGain * u + state.disturbance - 0.85 * state.vy - 1.0 * state.y) / 0.32;
        state.vy += acc * h;
        state.y += state.vy * h;
      }

      state.history.push({ r: state.target, y: state.y, d: state.disturbance });
      if (state.history.length > maxPts) state.history.shift();

      if (onTelemetry) {
        onTelemetry({
          r: state.target * 100,
          y: state.y * 100,
          e: (state.target - state.y) * 100,
          u: u,
          d: state.disturbance
        });
      }
    }

    function draw() {
      const env = prepCanvas(canvas);
      if (!env) return;
      const { ctx, w, h, p } = env;

      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const leftW = Math.min(138, Math.max(106, w * 0.25));
      const padR = 16;
      const padT = 24;
      const padB = 28;
      const plotX = leftW + 14;
      const plotW = w - plotX - padR;
      const plotH = h - padT - padB;

      // Left actuator column
      ctx.fillStyle = p.bgTint;
      ctx.fillRect(0, 0, leftW, h);
      ctx.strokeStyle = p.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(leftW, 0);
      ctx.lineTo(leftW, h);
      ctx.stroke();

      const yToPx = (val) => padT + plotH * (1 - clamp(val, -0.1, 1.15) / 1.15);

      // Vertical rail inside left column
      const railX = leftW * 0.5;
      ctx.strokeStyle = p.track;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(railX, padT + 6);
      ctx.lineTo(railX, padT + plotH - 6);
      ctx.stroke();

      // Target marker on rail
      const targetPy = yToPx(state.target);
      ctx.strokeStyle = p.amber;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(14, targetPy);
      ctx.lineTo(leftW - 10, targetPy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = p.amber;
      ctx.font = "600 10px 'JetBrains Mono', monospace";
      ctx.fillText("r(t)", 12, targetPy - 5);

      // Actuator carriage (servo/drone)
      const currPy = yToPx(state.y);
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.roundRect(railX - 24, currPy - 11, 48, 22, 6);
      ctx.fill();
      ctx.fillStyle = isDark() ? "#06131f" : "#ffffff";
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText("y(t)", railX, currPy + 3.5);
      ctx.textAlign = "left";

      // Disturbance gust arrow if active
      if (Math.abs(state.disturbance) > 0.05) {
        const dir = state.disturbance > 0 ? -1 : 1;
        ctx.strokeStyle = p.crimson;
        ctx.fillStyle = p.crimson;
        ctx.lineWidth = 2.4;
        const ax = railX + 34;
        const ay1 = currPy - dir * 18;
        const ay2 = currPy + dir * 14;
        ctx.beginPath();
        ctx.moveTo(ax, ay1);
        ctx.lineTo(ax, ay2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ax, ay2);
        ctx.lineTo(ax - 5, ay2 - dir * 7);
        ctx.lineTo(ax + 5, ay2 - dir * 7);
        ctx.closePath();
        ctx.fill();
        ctx.font = "700 10px 'Noto Sans JP', sans-serif";
        ctx.fillText("外乱 d(t)", 12, h - 10);
      } else {
        ctx.fillStyle = p.muted;
        ctx.font = "600 10px 'Noto Sans JP', sans-serif";
        ctx.fillText("物理アクチュエータ", 14, h - 10);
      }

      // Right oscilloscope grid
      ctx.strokeStyle = p.grid;
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const gy = padT + (plotH * i) / 4;
        ctx.beginPath();
        ctx.moveTo(plotX, gy);
        ctx.lineTo(plotX + plotW, gy);
        ctx.stroke();
      }
      for (let i = 0; i <= 5; i++) {
        const gx = plotX + (plotW * i) / 5;
        ctx.beginPath();
        ctx.moveTo(gx, padT);
        ctx.lineTo(gx, padT + plotH);
        ctx.stroke();
      }

      // Axis labels
      ctx.fillStyle = p.muted;
      ctx.font = "600 10px 'JetBrains Mono', monospace";
      ctx.fillText("LIVE OSCILLOSCOPE  r(t) vs y(t)", plotX + 4, 15);
      ctx.fillText("Time →", plotX + plotW - 42, h - 9);

      // Shaded tracking error ribbon
      ctx.fillStyle = state.mode === "closed" ? p.accentFill : p.crimsonFill;
      ctx.beginPath();
      for (let i = 0; i < state.history.length; i++) {
        const x = plotX + (i / (maxPts - 1)) * plotW;
        const y = yToPx(state.history[i].r);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let i = state.history.length - 1; i >= 0; i--) {
        const x = plotX + (i / (maxPts - 1)) * plotW;
        const y = yToPx(state.history[i].y);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();

      // Disturbance shaded strip
      ctx.fillStyle = p.crimsonFill;
      for (let i = 0; i < state.history.length; i++) {
        if (Math.abs(state.history[i].d) > 0.05) {
          const x = plotX + (i / (maxPts - 1)) * plotW;
          ctx.fillRect(x, padT, Math.max(2, plotW / maxPts + 1), plotH);
        }
      }

      // Reference trace r(t)
      ctx.strokeStyle = p.amber;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      for (let i = 0; i < state.history.length; i++) {
        const x = plotX + (i / (maxPts - 1)) * plotW;
        const y = yToPx(state.history[i].r);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Output trace y(t)
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let i = 0; i < state.history.length; i++) {
        const x = plotX + (i / (maxPts - 1)) * plotW;
        const y = yToPx(state.history[i].y);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Current dot
      const lastX = plotX + plotW;
      const lastY = yToPx(state.y);
      ctx.fillStyle = p.teal;
      ctx.beginPath();
      ctx.arc(lastX, lastY, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    let rafId = null;
    let lastTs = 0;
    function tick(ts) {
      if (!lastTs) lastTs = ts;
      const dt = clamp((ts - lastTs) / 1000, 0.008, 0.045);
      lastTs = ts;
      stepPhysics(dt);
      draw();
      rafId = window.requestAnimationFrame(tick);
    }

    return {
      start() {
        if (!rafId) rafId = window.requestAnimationFrame(tick);
      },
      setMode(m) {
        state.mode = m;
        state.integ = 0;
      },
      injectDisturbance() {
        state.disturbance = -0.65;
        state.distTimer = 1.65;
      },
      toggleTarget() {
        state.autoSwitchTimer = 0;
        state.target = state.target > 0.5 ? 0.25 : 0.78;
      },
      redraw: draw
    };
  }

  /* ------------------------------------------------------------------------
     1. Chapter 01: Open-Loop vs Closed-Loop Disturbance & Model Error Lab
     ------------------------------------------------------------------------ */
  function drawCh1FeedbackLab(canvas, opts) {
    const env = prepCanvas(canvas);
    if (!env) return null;
    const { ctx, w, h, p } = env;

    const { plantErrPct, distAmp, gainK, useIntegral } = opts;
    const plantGain = 1 + plantErrPct / 100; // true plant gain vs nominal 1.0
    const tau = 0.65;
    const tEnd = 10.0;
    const dt = 0.01;
    const steps = Math.round(tEnd / dt);

    const openY = [];
    const closedY = [];
    let yo = 0;
    let yc = 0;
    let integ = 0;

    for (let i = 0; i <= steps; i++) {
      const t = i * dt;
      const r = 1.0;
      const d = t >= 4.0 ? -distAmp : 0;

      // Open-loop assumes nominal plantGain = 1, so u_open = r = 1.0
      const uo = r;
      const dyo = (plantGain * uo + d - yo) / tau;
      yo += dyo * dt;

      // Closed-loop feedback controller C(s) = K + (useIntegral ? 0.7*K/s : 0)
      const err = r - yc;
      if (useIntegral) integ += err * dt;
      const uc = gainK * err + (useIntegral ? 0.75 * gainK * integ : 0);
      const dyc = (plantGain * uc + d - yc) / tau;
      yc += dyc * dt;

      openY.push({ t, y: yo });
      closedY.push({ t, y: yc });
    }

    const padL = 46, padR = 18, padT = 22, padB = 34;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const yMin = -0.2, yMax = 1.6;
    const xPx = (t) => padL + (t / tEnd) * pw;
    const yPx = (y) => padT + ph * (1 - (clamp(y, yMin, yMax) - yMin) / (yMax - yMin));

    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, w, h);

    // Disturbance zone shading (t >= 4s)
    if (distAmp > 0.01) {
      ctx.fillStyle = p.amberFill;
      ctx.fillRect(xPx(4.0), padT, xPx(tEnd) - xPx(4.0), ph);
      ctx.fillStyle = p.amber;
      ctx.font = "600 10.5px 'Noto Sans JP', sans-serif";
      ctx.fillText(`外乱発生 d = −${distAmp.toFixed(2)} (t = 4s〜)`, xPx(4.0) + 8, padT + 16);
    }

    // Grid
    ctx.strokeStyle = p.grid;
    ctx.lineWidth = 1;
    for (const yv of [0, 0.5, 1.0, 1.5]) {
      const py = yPx(yv);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(w - padR, py);
      ctx.stroke();
      ctx.fillStyle = p.muted;
      ctx.font = "600 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "right";
      ctx.fillText(yv.toFixed(1), padL - 7, py + 3.5);
    }
    ctx.textAlign = "center";
    for (let tv = 0; tv <= 10; tv += 2) {
      const px = xPx(tv);
      ctx.beginPath();
      ctx.moveTo(px, padT);
      ctx.lineTo(px, h - padB);
      ctx.stroke();
      ctx.fillStyle = p.muted;
      ctx.fillText(`${tv}s`, px, h - padB + 15);
    }
    ctx.textAlign = "left";

    // Target line r = 1.0
    ctx.strokeStyle = p.amber;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, yPx(1.0));
    ctx.lineTo(w - padR, yPx(1.0));
    ctx.stroke();
    ctx.setLineDash([]);

    // Open-loop trace
    ctx.strokeStyle = p.crimson;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    openY.forEach((pt, idx) => {
      const px = xPx(pt.t), py = yPx(pt.y);
      if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Closed-loop trace
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 2.7;
    ctx.beginPath();
    closedY.forEach((pt, idx) => {
      const px = xPx(pt.t), py = yPx(pt.y);
      if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();

    const finalOpen = openY[openY.length - 1].y;
    const finalClosed = closedY[closedY.length - 1].y;
    const sensitivityDC = useIntegral ? 0 : 1 / (1 + plantGain * gainK);

    return {
      openErrPct: Math.abs(1 - finalOpen) * 100,
      closedErrPct: Math.abs(1 - finalClosed) * 100,
      sensitivityDC
    };
  }

  /* ------------------------------------------------------------------------
     2. Chapter 02: Mass-Spring-Damper Physical Model <-> Transfer Function Sim
     ------------------------------------------------------------------------ */
  function createMassSpringSim(canvas, onReadout) {
    const cfg = { m: 1.5, c: 1.2, k: 12.0, inputType: "step", freq: 2.8 };
    const st = { x: 0, v: 0, t: 0, history: [], running: true };
    const maxPts = 220;

    function reset() {
      st.x = 0;
      st.v = 0;
      st.t = 0;
      st.history = [];
      if (cfg.inputType === "impulse") {
        // Unit impulse imparts initial velocity v(0+) = F_imp / m
        st.v = 8.0 / cfg.m;
      }
      updateReadout();
    }

    function updateReadout() {
      const wn = Math.sqrt(cfg.k / cfg.m);
      const zeta = cfg.c / (2 * Math.sqrt(cfg.m * cfg.k));
      const dcGain = 1 / cfg.k;
      if (onReadout) {
        onReadout({
          m: cfg.m,
          c: cfg.c,
          k: cfg.k,
          wn,
          zeta,
          dcGain
        });
      }
    }

    function forceAt(t) {
      if (cfg.inputType === "step") return 10.0;
      if (cfg.inputType === "sine") return 10.0 * Math.sin(cfg.freq * t);
      return 0;
    }

    function stepPhysics(dt) {
      const sub = 6;
      const h = dt / sub;
      for (let i = 0; i < sub; i++) {
        const f = forceAt(st.t);
        const a1 = (f - cfg.c * st.v - cfg.k * st.x) / cfg.m;
        const x2 = st.x + 0.5 * h * st.v;
        const v2 = st.v + 0.5 * h * a1;
        const a2 = (forceAt(st.t + 0.5 * h) - cfg.c * v2 - cfg.k * x2) / cfg.m;
        const x3 = st.x + 0.5 * h * v2;
        const v3 = st.v + 0.5 * h * a2;
        const a3 = (forceAt(st.t + 0.5 * h) - cfg.c * v3 - cfg.k * x3) / cfg.m;
        const x4 = st.x + h * v3;
        const v4 = st.v + h * a3;
        const a4 = (forceAt(st.t + h) - cfg.c * v4 - cfg.k * x4) / cfg.m;

        st.x += (h / 6) * (st.v + 2 * v2 + 2 * v3 + v4);
        st.v += (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
        st.t += h;
      }
      st.history.push({ x: st.x, f: forceAt(st.t) });
      if (st.history.length > maxPts) st.history.shift();
    }

    function draw() {
      const env = prepCanvas(canvas);
      if (!env) return;
      const { ctx, w, h, p } = env;
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const topH = Math.round(h * 0.44);
      const botY = topH + 12;
      const botH = h - botY - 22;

      // Top zone: Mechanical Wall + Spring + Damper + Mass block
      ctx.fillStyle = p.bgTint;
      ctx.fillRect(0, 0, w, topH);
      ctx.strokeStyle = p.grid;
      ctx.beginPath();
      ctx.moveTo(0, topH);
      ctx.lineTo(w, topH);
      ctx.stroke();

      const wallX = 34;
      const restX = Math.max(150, w * 0.45);
      const scalePx = Math.min(72, w * 0.12);
      const blockX = clamp(restX + st.x * scalePx, wallX + 68, w - 84);
      const midY = topH * 0.52;

      // Wall hatching
      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wallX, 18);
      ctx.lineTo(wallX, topH - 16);
      ctx.stroke();
      ctx.lineWidth = 1;
      for (let yy = 22; yy < topH - 16; yy += 9) {
        ctx.beginPath();
        ctx.moveTo(wallX, yy);
        ctx.lineTo(wallX - 9, yy + 6);
        ctx.stroke();
      }

      // Equilibrium line
      ctx.strokeStyle = p.amber;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(restX, 14);
      ctx.lineTo(restX, topH - 12);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = p.amber;
      ctx.font = "600 10px 'JetBrains Mono', monospace";
      ctx.fillText("x=0", restX - 10, 12);

      // Spring (upper track)
      const springY = midY - 14;
      const coils = 8;
      const sStart = wallX + 10;
      const sEnd = blockX - 30;
      ctx.strokeStyle = p.teal;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(wallX, springY);
      ctx.lineTo(sStart, springY);
      for (let i = 0; i < coils; i++) {
        const sx1 = sStart + ((i + 0.25) / coils) * (sEnd - sStart);
        const sx2 = sStart + ((i + 0.75) / coils) * (sEnd - sStart);
        ctx.lineTo(sx1, springY - 8);
        ctx.lineTo(sx2, springY + 8);
      }
      ctx.lineTo(sEnd, springY);
      ctx.lineTo(blockX - 24, springY);
      ctx.stroke();

      // Damper (lower track)
      const dampY = midY + 14;
      const cylMid = wallX + (restX - wallX) * 0.48;
      ctx.strokeStyle = p.slate;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wallX, dampY);
      ctx.lineTo(cylMid - 12, dampY);
      // Cylinder housing
      ctx.moveTo(cylMid + 14, dampY - 8);
      ctx.lineTo(cylMid - 12, dampY - 8);
      ctx.lineTo(cylMid - 12, dampY + 8);
      ctx.lineTo(cylMid + 14, dampY + 8);
      ctx.stroke();
      // Piston connected to mass
      const pistonX = clamp(cylMid + st.x * scalePx * 0.55, cylMid - 8, cylMid + 16);
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(blockX - 24, dampY);
      ctx.lineTo(pistonX, dampY);
      ctx.moveTo(pistonX, dampY - 6);
      ctx.lineTo(pistonX, dampY + 6);
      ctx.stroke();

      // Mass block
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.roundRect(blockX - 24, midY - 24, 48, 48, 8);
      ctx.fill();
      ctx.fillStyle = isDark() ? "#06131f" : "#ffffff";
      ctx.font = "700 12px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(`m`, blockX, midY + 4);
      ctx.textAlign = "left";

      // Applied force arrow F(t)
      const curF = forceAt(st.t);
      if (Math.abs(curF) > 0.3) {
        const fLen = clamp(curF * 3.2, -38, 38);
        const fx1 = blockX + 28;
        const fx2 = fx1 + fLen;
        ctx.strokeStyle = p.amber;
        ctx.fillStyle = p.amber;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(fx1, midY);
        ctx.lineTo(fx2, midY);
        ctx.stroke();
        const sgn = fLen >= 0 ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(fx2, midY);
        ctx.lineTo(fx2 - sgn * 7, midY - 4.5);
        ctx.lineTo(fx2 - sgn * 7, midY + 4.5);
        ctx.closePath();
        ctx.fill();
        ctx.font = "600 10px 'JetBrains Mono', monospace";
        ctx.fillText("F(t)", Math.min(fx1, fx2), midY - 9);
      }

      // Bottom zone: live displacement x(t) waveform
      const padL = 44, padR = 16;
      const pw = w - padL - padR;
      const xRange = 2.2;
      const valToY = (val) => botY + botH * (0.5 - clamp(val, -xRange, xRange) / (2 * xRange));

      // Zero line
      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, valToY(0));
      ctx.lineTo(w - padR, valToY(0));
      ctx.stroke();

      // Steady-state line for step
      if (cfg.inputType === "step") {
        const xss = 10.0 / cfg.k;
        ctx.strokeStyle = p.amber;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(padL, valToY(xss));
        ctx.lineTo(w - padR, valToY(xss));
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = p.amber;
        ctx.font = "600 10px 'JetBrains Mono', monospace";
        ctx.fillText(`x_∞ = F/k = ${xss.toFixed(2)} m`, padL + 6, valToY(xss) - 5);
      }

      ctx.fillStyle = p.muted;
      ctx.font = "600 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "right";
      ctx.fillText("+2.0", padL - 6, botY + 8);
      ctx.fillText("0.0", padL - 6, valToY(0) + 3.5);
      ctx.fillText("-2.0", padL - 6, botY + botH);
      ctx.textAlign = "left";
      ctx.fillText("変位 x(t) [m]", padL + 4, botY + botH + 14);

      if (st.history.length > 1) {
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        st.history.forEach((pt, idx) => {
          const px = padL + (idx / (maxPts - 1)) * pw;
          const py = valToY(pt.x);
          if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.stroke();
      }
    }

    let rafId = null;
    let lastTs = 0;
    function loop(ts) {
      if (!lastTs) lastTs = ts;
      const dt = clamp((ts - lastTs) / 1000, 0.008, 0.04);
      lastTs = ts;
      if (st.running) stepPhysics(dt);
      draw();
      rafId = window.requestAnimationFrame(loop);
    }

    reset();
    return {
      start() { if (!rafId) rafId = window.requestAnimationFrame(loop); },
      setParams(next) {
        Object.assign(cfg, next);
        updateReadout();
      },
      reset,
      redraw: draw
    };
  }

  /* ------------------------------------------------------------------------
     3. Chapter 03: Interactive Draggable s-Plane & 2nd-Order Step Response
     ------------------------------------------------------------------------ */
  function getSecondOrderPoles(zeta, wn) {
    if (Math.abs(zeta) < 1) {
      const re = -zeta * wn;
      const im = wn * Math.sqrt(1 - zeta * zeta);
      return [{ re, im }, { re, im: -im }];
    }
    const disc = Math.sqrt(Math.max(0, zeta * zeta - 1));
    return [
      { re: (-zeta + disc) * wn, im: 0 },
      { re: (-zeta - disc) * wn, im: 0 }
    ];
  }

  function drawSPlaneCh3(canvas, state) {
    const env = prepCanvas(canvas);
    if (!env) return null;
    const { ctx, w, h, p } = env;

    const reMin = -6.0, reMax = 2.2;
    const imMin = -5.2, imMax = 5.2;
    const padL = 38, padR = 16, padT = 22, padB = 30;
    const pw = w - padL - padR;
    const ph = h - padT - padB;

    const toX = (re) => padL + ((re - reMin) / (reMax - reMin)) * pw;
    const toY = (im) => padT + ((imMax - im) / (imMax - imMin)) * ph;
    const fromPx = (px, py) => ({
      re: reMin + ((px - padL) / pw) * (reMax - reMin),
      im: imMax - ((py - padT) / ph) * (imMax - imMin)
    });

    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, w, h);

    // Shade LHP (stable) & RHP (unstable)
    const zeroX = toX(0);
    const zeroY = toY(0);
    ctx.fillStyle = p.emeraldFill;
    ctx.fillRect(padL, padT, Math.max(0, zeroX - padL), ph);
    ctx.fillStyle = p.crimsonFill;
    ctx.fillRect(zeroX, padT, Math.max(0, w - padR - zeroX), ph);

    ctx.font = "700 10px 'Noto Sans JP', sans-serif";
    ctx.fillStyle = p.emerald;
    ctx.fillText("安定領域 (Re < 0)", padL + 8, padT + 15);
    ctx.fillStyle = p.crimson;
    ctx.fillText("不安定", zeroX + 6, padT + 15);

    // Constant wn circles & constant zeta rays (light guide lines)
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, pw, ph);
    ctx.clip();
    ctx.strokeStyle = p.grid;
    ctx.lineWidth = 1;
    const pxPerRe = pw / (reMax - reMin);
    const pxPerIm = ph / (imMax - imMin);
    for (const r of [1, 2, 3, 4, 5]) {
      ctx.beginPath();
      ctx.ellipse(zeroX, zeroY, r * pxPerRe, r * pxPerIm, 0, Math.PI * 0.5, Math.PI * 1.5);
      ctx.stroke();
    }
    // Grid lines
    for (let re = -5; re <= 2; re++) {
      ctx.beginPath();
      ctx.moveTo(toX(re), padT);
      ctx.lineTo(toX(re), h - padB);
      ctx.stroke();
    }
    for (let im = -4; im <= 4; im += 2) {
      ctx.beginPath();
      ctx.moveTo(padL, toY(im));
      ctx.lineTo(w - padR, toY(im));
      ctx.stroke();
    }
    ctx.restore();

    // Axes
    ctx.strokeStyle = p.axis;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(padL, zeroY);
    ctx.lineTo(w - padR, zeroY);
    ctx.moveTo(zeroX, padT);
    ctx.lineTo(zeroX, h - padB);
    ctx.stroke();

    // Labels
    ctx.fillStyle = p.muted;
    ctx.font = "600 10px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText("Re (σ)", w - padR - 2, zeroY - 7);
    ctx.textAlign = "left";
    ctx.fillText("jω", zeroX + 5, padT + 12);
    for (const re of [-4, -2, 0, 2]) {
      ctx.textAlign = "center";
      ctx.fillText(String(re), toX(re), h - padB + 14);
    }
    ctx.textAlign = "right";
    for (const im of [-4, -2, 2, 4]) {
      ctx.fillText(`${im}j`, padL - 5, toY(im) + 3.5);
    }
    ctx.textAlign = "left";

    // Draw optional zero (o)
    if (state.zeroMode !== "none") {
      const zRe = state.zeroMode === "lhp" ? -state.zeroVal : state.zeroVal;
      const zx = toX(clamp(zRe, reMin, reMax));
      const zy = zeroY;
      ctx.strokeStyle = p.teal;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(zx, zy, 6.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = p.teal;
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(`z=${zRe.toFixed(1)}`, clamp(zx, padL + 24, w - padR - 24), zy + 20);
      ctx.textAlign = "left";
    }

    // Draw poles (x)
    const poles = getSecondOrderPoles(state.zeta, state.wn);
    const poleColor = state.zeta < 0 ? p.crimson : state.zeta === 0 ? p.amber : p.accent;
    poles.forEach((pole) => {
      const px = toX(clamp(pole.re, reMin, reMax));
      const py = toY(clamp(pole.im, imMin, imMax));

      // Halo ring to signal draggability
      ctx.fillStyle = state.zeta < 0 ? p.crimsonFill : p.accentFill;
      ctx.beginPath();
      ctx.arc(px, py, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = poleColor;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(px - 6, py - 6);
      ctx.lineTo(px + 6, py + 6);
      ctx.moveTo(px + 6, py - 6);
      ctx.lineTo(px - 6, py + 6);
      ctx.stroke();
    });

    return { fromPx, toX, toY, padL, padR, padT, padB, w, h, poles };
  }

  function drawStepResponseCh3(canvas, state) {
    const env = prepCanvas(canvas);
    if (!env) return null;
    const { ctx, w, h, p } = env;

    const { zeta, wn, zeroMode, zeroVal } = state;
    const tEnd = 8.0;
    const dt = 0.004;
    const steps = Math.round(tEnd / dt);

    // Simulate x'' + 2*zeta*wn*x' + wn^2*x = wn^2 * u (u = 1)
    // Output y = x + invZ * x' where invZ = 1/z0 (LHP: +1/zeroVal, RHP: -1/zeroVal, none: 0)
    const invZ = zeroMode === "lhp" ? 1 / zeroVal : zeroMode === "rhp" ? -1 / zeroVal : 0;
    let x = 0, v = 0;
    const pts = [];
    let yMaxSeen = 1.0, yMinSeen = 0.0;

    for (let i = 0; i <= steps; i++) {
      const t = i * dt;
      const y = x + invZ * v;
      if (i % 2 === 0) pts.push({ t, y });
      if (y > yMaxSeen) yMaxSeen = y;
      if (y < yMinSeen) yMinSeen = y;

      // RK4
      const acc = (xx, vv) => wn * wn * (1 - xx) - 2 * zeta * wn * vv;
      const k1x = v, k1v = acc(x, v);
      const k2x = v + 0.5 * dt * k1v, k2v = acc(x + 0.5 * dt * k1x, k2x);
      const k3x = v + 0.5 * dt * k2v, k3v = acc(x + 0.5 * dt * k2x, k3x);
      const k4x = v + dt * k3v, k4v = acc(x + dt * k3x, k4x);
      x += (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
      v += (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
      if (Math.abs(x) > 30) break;
    }

    // Compute time-domain specs numerically
    let t10 = null, t90 = null, peakVal = -Infinity, peakTime = null;
    for (const pt of pts) {
      if (t10 === null && pt.y >= 0.1) t10 = pt.t;
      if (t90 === null && pt.y >= 0.9) t90 = pt.t;
      if (pt.y > peakVal) {
        peakVal = pt.y;
        peakTime = pt.t;
      }
    }
    const tr = t10 !== null && t90 !== null ? t90 - t10 : null;
    const mpPct = zeta > 0 ? Math.max(0, (peakVal - 1.0) * 100) : null;
    let ts = null;
    if (zeta > 0) {
      for (let i = pts.length - 1; i >= 0; i--) {
        if (Math.abs(pts[i].y - 1.0) > 0.02) {
          ts = i < pts.length - 1 ? pts[i + 1].t : null;
          break;
        }
      }
      if (ts === null && pts.length > 0 && Math.abs(pts[pts.length - 1].y - 1.0) <= 0.02) ts = 0;
    }

    const padL = 44, padR = 24, padT = 22, padB = 30;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const yLo = Math.min(-0.35, Math.max(-2.0, Math.floor((yMinSeen - 0.15) * 4) / 4));
    const yHi = Math.max(1.55, Math.min(3.0, Math.ceil((yMaxSeen + 0.15) * 4) / 4));
    const xPx = (t) => padL + (t / tEnd) * pw;
    const yPx = (y) => padT + ph * (1 - (clamp(y, yLo, yHi) - yLo) / (yHi - yLo));

    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, w, h);

    // ±2% settling band
    ctx.fillStyle = p.emeraldFill;
    ctx.fillRect(padL, yPx(1.02), pw, yPx(0.98) - yPx(1.02));

    // Grid
    ctx.strokeStyle = p.grid;
    ctx.lineWidth = 1;
    for (const yv of niceTicks(yLo, yHi, 5)) {
      const py = yPx(yv);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(w - padR, py);
      ctx.stroke();
      ctx.fillStyle = p.muted;
      ctx.font = "600 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "right";
      ctx.fillText(yv.toFixed(1), padL - 6, py + 3.5);
    }
    ctx.textAlign = "center";
    for (let tv = 0; tv <= tEnd; tv += 2) {
      const px = xPx(tv);
      ctx.beginPath();
      ctx.moveTo(px, padT);
      ctx.lineTo(px, h - padB);
      ctx.stroke();
      ctx.fillStyle = p.muted;
      ctx.fillText(`${tv}s`, px, h - padB + 14);
    }
    ctx.textAlign = "left";

    // Target step line y = 1.0
    ctx.strokeStyle = p.amber;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, yPx(1.0));
    ctx.lineTo(w - padR, yPx(1.0));
    ctx.stroke();
    ctx.setLineDash([]);

    // Step response curve
    ctx.strokeStyle = zeta < 0 ? p.crimson : p.accent;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    pts.forEach((pt, idx) => {
      const px = xPx(pt.t), py = yPx(pt.y);
      if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Annotate peak & settling time if stable
    if (zeta > 0 && peakTime !== null && peakVal > 1.03 && peakVal < yHi) {
      const px = xPx(peakTime), py = yPx(peakVal);
      ctx.fillStyle = p.teal;
      ctx.beginPath();
      ctx.arc(px, py, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.fillText(`Mp +${((peakVal - 1) * 100).toFixed(1)}%`, clamp(px + 6, padL + 4, w - 95), Math.max(padT + 14, py - 6));
    }

    if (ts !== null && ts > 0 && ts < tEnd) {
      const tsx = xPx(ts);
      ctx.strokeStyle = p.emerald;
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(tsx, padT + 10);
      ctx.lineTo(tsx, h - padB);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = p.emerald;
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.fillText(`Ts=${ts.toFixed(2)}s`, clamp(tsx + 4, padL + 4, w - 76), padT + 16);
    }

    let regime = "不足減衰 (Underdamped)";
    let badgeClass = "status-pill--info";
    if (zeta < -1e-4) { regime = "不安定発散 (Unstable)"; badgeClass = "status-pill--unstable"; }
    else if (Math.abs(zeta) <= 1e-4) { regime = "持続振動 (Undamped)"; badgeClass = "status-pill--warn"; }
    else if (Math.abs(zeta - 1.0) < 0.03) { regime = "臨界減衰 (Critically Damped)"; badgeClass = "status-pill--stable"; }
    else if (zeta > 1.0) { regime = "過減衰 (Overdamped)"; badgeClass = "status-pill--stable"; }

    return { tr, tp: zeta > 0 && zeta < 1 ? peakTime : null, mpPct, ts, regime, badgeClass, minY: yMinSeen };
  }

  /* ------------------------------------------------------------------------
     4. Chapter 04: Routh-Hurwitz Calculator & Root Locus Simulator
     ------------------------------------------------------------------------ */
  function computeRouth3rd(a3, a2, a1, a0) {
    // s^3 + ... : ensure a3 > 0 for canonical table sign interpretation
    const eps = 1e-6;
    const signFlip = a3 < 0 ? -1 : 1;
    const c3 = a3 * signFlip;
    const c2 = a2 * signFlip;
    const c1 = a1 * signFlip;
    const c0 = a0 * signFlip;

    const r3 = [c3, c1];
    const r2 = [c2, c0];
    let b1;
    let specialZero = false;
    if (Math.abs(c2) < eps) {
      b1 = (eps * c1 - c3 * c0) / eps;
      specialZero = true;
    } else {
      b1 = (c2 * c1 - c3 * c0) / c2;
    }
    const r1 = [b1, 0];
    const r0 = [c0, 0];

    const firstCol = [c3, c2, b1, c0];
    const roots = solvePolyRoots([a3, a2, a1, a0]);
    const rhpCount = roots.filter((r) => r.re > 1e-4).length;
    const jwCount = roots.filter((r) => Math.abs(r.re) <= 1e-4).length;

    // Count sign changes in non-zero entries of firstCol
    let signChanges = 0;
    let prevSign = 0;
    for (const v of firstCol) {
      if (Math.abs(v) < 1e-5) continue;
      const s = v > 0 ? 1 : -1;
      if (prevSign !== 0 && s !== prevSign) signChanges++;
      prevSign = s;
    }

    let status = "stable";
    let verdict = "漸近安定（すべての極が左半平面 Re(s) < 0）";
    if (rhpCount > 0) {
      status = "unstable";
      verdict = `不安定（右半平面に不安定極が ${rhpCount} 個存在）`;
    } else if (jwCount > 0 || Math.abs(b1) < 1e-4 || Math.abs(c0) < 1e-4) {
      status = "marginal";
      verdict = "臨界安定（虚軸上に極が存在 — 持続振動または積分極）";
    }

    return {
      rows: [
        { pow: "s³", vals: r3 },
        { pow: "s²", vals: r2 },
        { pow: "s¹", vals: r1 },
        { pow: "s⁰", vals: r0 }
      ],
      firstCol,
      signChanges,
      specialZero,
      roots,
      rhpCount,
      status,
      verdict
    };
  }

  function closedLoopPoly(plant, K) {
    const den = plant.den.slice();
    const num = plant.num.slice();
    const deg = den.length;
    const paddedNum = new Array(deg - num.length).fill(0).concat(num);
    return den.map((d, i) => d + K * paddedNum[i]);
  }

  function drawRootLocus(canvas, plant, currentK) {
    const env = prepCanvas(canvas);
    if (!env) return null;
    const { ctx, w, h, p } = env;

    const reMin = -5.5, reMax = 2.0;
    const imMin = -4.2, imMax = 4.2;
    const padL = 38, padR = 16, padT = 20, padB = 30;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const toX = (re) => padL + ((re - reMin) / (reMax - reMin)) * pw;
    const toY = (im) => padT + ((imMax - im) / (imMax - imMin)) * ph;

    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, w, h);

    const zeroX = toX(0);
    const zeroY = toY(0);

    // LHP / RHP tint
    ctx.fillStyle = p.emeraldFill;
    ctx.fillRect(padL, padT, zeroX - padL, ph);
    ctx.fillStyle = p.crimsonFill;
    ctx.fillRect(zeroX, padT, w - padR - zeroX, ph);

    // Grid
    ctx.strokeStyle = p.grid;
    ctx.lineWidth = 1;
    for (let re = -5; re <= 2; re++) {
      ctx.beginPath();
      ctx.moveTo(toX(re), padT);
      ctx.lineTo(toX(re), h - padB);
      ctx.stroke();
    }
    for (let im = -4; im <= 4; im += 2) {
      ctx.beginPath();
      ctx.moveTo(padL, toY(im));
      ctx.lineTo(w - padR, toY(im));
      ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = p.axis;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padL, zeroY);
    ctx.lineTo(w - padR, zeroY);
    ctx.moveTo(zeroX, padT);
    ctx.lineTo(zeroX, h - padB);
    ctx.stroke();

    // Compute locus points across dense K values
    const kSamples = [];
    for (let i = 0; i <= 260; i++) {
      const u = i / 260;
      kSamples.push(plant.kMax * Math.pow(u, 2.2));
    }

    const nBranches = plant.den.length - 1;
    const branches = Array.from({ length: nBranches }, () => []);
    let prevRoots = null;

    for (const kVal of kSamples) {
      const rts = solvePolyRoots(closedLoopPoly(plant, kVal));
      if (!prevRoots) {
        rts.forEach((r, idx) => branches[idx].push(r));
        prevRoots = rts;
      } else {
        // Greedy nearest-neighbor matching to keep branches continuous
        const used = new Set();
        const ordered = new Array(nBranches);
        for (let b = 0; b < nBranches; b++) {
          let bestIdx = -1, bestDist = Infinity;
          for (let j = 0; j < rts.length; j++) {
            if (used.has(j)) continue;
            const d = Math.hypot(rts[j].re - prevRoots[b].re, rts[j].im - prevRoots[b].im);
            if (d < bestDist) {
              bestDist = d;
              bestIdx = j;
            }
          }
          used.add(bestIdx);
          ordered[b] = rts[bestIdx];
          branches[b].push(rts[bestIdx]);
        }
        prevRoots = ordered;
      }
    }

    // Draw locus branches
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, pw, ph);
    ctx.clip();
    const branchColors = [p.accent, p.teal, p.amber];
    branches.forEach((pts, bIdx) => {
      ctx.strokeStyle = branchColors[bIdx % branchColors.length];
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      pts.forEach((pt, i) => {
        const px = toX(pt.re), py = toY(pt.im);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
    });
    ctx.restore();

    // Open-loop poles (x)
    plant.openPoles.forEach((pole) => {
      const px = toX(pole.re), py = toY(pole.im);
      ctx.strokeStyle = p.muted;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(px - 5, py - 5);
      ctx.lineTo(px + 5, py + 5);
      ctx.moveTo(px + 5, py - 5);
      ctx.lineTo(px - 5, py + 5);
      ctx.stroke();
    });

    // Open-loop zeros (o)
    plant.openZeros.forEach((z) => {
      const px = toX(z.re), py = toY(z.im);
      ctx.strokeStyle = p.teal;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Current closed-loop poles at currentK
    const curRoots = solvePolyRoots(closedLoopPoly(plant, currentK));
    const unstable = curRoots.some((r) => r.re > 1e-3);

    curRoots.forEach((r) => {
      if (r.re < reMin || r.re > reMax || r.im < imMin || r.im > imMax) return;
      const px = toX(r.re), py = toY(r.im);
      ctx.fillStyle = r.re > 1e-3 ? p.crimson : p.accent;
      ctx.strokeStyle = p.bg;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    // Labels
    ctx.fillStyle = p.muted;
    ctx.font = "600 10px 'JetBrains Mono', monospace";
    for (const re of [-5, -3, -1, 0, 1]) {
      ctx.textAlign = "center";
      ctx.fillText(String(re), toX(re), h - padB + 14);
    }
    ctx.textAlign = "right";
    for (const im of [-4, -2, 2, 4]) {
      ctx.fillText(`${im}j`, padL - 5, toY(im) + 3.5);
    }
    ctx.textAlign = "left";
    ctx.fillStyle = p.emerald;
    ctx.font = "700 10px 'Noto Sans JP', sans-serif";
    ctx.fillText("安定 (LHP)", padL + 6, padT + 14);
    ctx.fillStyle = p.crimson;
    ctx.fillText("不安定", zeroX + 6, padT + 14);

    return { curRoots, unstable };
  }

  function drawRootLocusStep(canvas, plant, currentK) {
    const env = prepCanvas(canvas);
    if (!env) return;
    const { ctx, w, h, p } = env;

    // Closed loop T(s) = K*N(s) / (D(s) + K*N(s))
    const den = closedLoopPoly(plant, currentK); // [1, a_{n-1}, ..., a_0]
    const n = den.length - 1;
    const numPad = new Array(den.length - plant.num.length).fill(0).concat(plant.num.map((v) => v * currentK));
    // Controllable canonical form x' = Ax + Bu, y = Cx
    const x = new Array(n).fill(0);
    const tEnd = 10.0;
    const dt = 0.005;
    const steps = Math.round(tEnd / dt);
    const pts = [];

    function deriv(st) {
      const d = new Array(n).fill(0);
      for (let i = 0; i < n - 1; i++) d[i] = st[i + 1];
      let sum = 1.0; // unit step u = 1
      for (let i = 0; i < n; i++) {
        sum -= (den[n - i] / den[0]) * st[i];
      }
      d[n - 1] = sum;
      return d;
    }

    function output(st) {
      let y = 0;
      for (let i = 0; i < n; i++) {
        y += (numPad[n - i] / den[0]) * st[i];
      }
      return y;
    }

    let diverged = false;
    for (let i = 0; i <= steps; i++) {
      const t = i * dt;
      const y = output(x);
      if (i % 3 === 0) pts.push({ t, y });
      if (Math.abs(y) > 8) {
        diverged = true;
        break;
      }
      const k1 = deriv(x);
      const k2 = deriv(x.map((v, j) => v + 0.5 * dt * k1[j]));
      const k3 = deriv(x.map((v, j) => v + 0.5 * dt * k2[j]));
      const k4 = deriv(x.map((v, j) => v + dt * k3[j]));
      for (let j = 0; j < n; j++) x[j] += (dt / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]);
    }

    const padL = 42, padR = 14, padT = 18, padB = 28;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const yLo = -0.6, yHi = 2.2;
    const xPx = (t) => padL + (t / tEnd) * pw;
    const yPx = (y) => padT + ph * (1 - (clamp(y, yLo, yHi) - yLo) / (yHi - yLo));

    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = p.grid;
    ctx.lineWidth = 1;
    for (const yv of [0, 0.5, 1.0, 1.5, 2.0]) {
      const py = yPx(yv);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(w - padR, py);
      ctx.stroke();
      ctx.fillStyle = p.muted;
      ctx.font = "600 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "right";
      ctx.fillText(yv.toFixed(1), padL - 6, py + 3.5);
    }
    ctx.textAlign = "center";
    for (let tv = 0; tv <= 10; tv += 2) {
      ctx.fillStyle = p.muted;
      ctx.fillText(`${tv}s`, xPx(tv), h - padB + 14);
    }
    ctx.textAlign = "left";

    // Setpoint y = 1
    ctx.strokeStyle = p.amber;
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padL, yPx(1.0));
    ctx.lineTo(w - padR, yPx(1.0));
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = diverged ? p.crimson : p.accent;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    pts.forEach((pt, idx) => {
      const px = xPx(pt.t), py = yPx(pt.y);
      if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();

    if (diverged) {
      ctx.fillStyle = p.crimson;
      ctx.font = "700 11px 'Noto Sans JP', sans-serif";
      ctx.fillText("⚠ 発散（不安定）", padL + 10, padT + 16);
    }
  }

  /* ------------------------------------------------------------------------
     5. Chapter 05: Bode Plot & Nyquist Plot Workbench
     ------------------------------------------------------------------------ */
  function evalOpenLoopFreq(opts, w) {
    const { type, K, wn, zeta, delay, lead } = opts;
    const jw = { re: 0, im: w };
    let num = { re: K, im: 0 };
    let den = { re: 1, im: 0 };

    if (type === "int2") {
      // L(s) = K * wn^2 / [s * (s^2 + 2*zeta*wn*s + wn^2)]
      num = { re: K * wn * wn, im: 0 };
      const quad = { re: wn * wn - w * w, im: 2 * zeta * wn * w };
      den = cMul(jw, quad);
    } else if (type === "ord2") {
      // L(s) = K * wn^2 / (s^2 + 2*zeta*wn*s + wn^2)
      num = { re: K * wn * wn, im: 0 };
      den = { re: wn * wn - w * w, im: 2 * zeta * wn * w };
    } else {
      // first_delay: K / (s/wn + 1)
      num = { re: K, im: 0 };
      den = { re: 1, im: w / wn };
    }

    if (lead) {
      // Phase-lead compensator C_lead(s) = 0.65 * (1 + 0.60s) / (1 + 0.12s)
      num = cMul(num, { re: 0.65, im: 0.65 * 0.60 * w });
      den = cMul(den, { re: 1, im: 0.12 * w });
    }

    let val = cDiv(num, den);
    // Pure time delay e^{-j w L}
    if (delay > 0) {
      const rot = { re: Math.cos(-w * delay), im: Math.sin(-w * delay) };
      val = cMul(val, rot);
    }
    return val;
  }

  function analyzeFreqResponse(opts) {
    const wMin = 0.08, wMax = 80;
    const N = 380;
    const samples = [];
    let prevPhase = null;

    for (let i = 0; i <= N; i++) {
      const logW = Math.log10(wMin) + (i / N) * (Math.log10(wMax) - Math.log10(wMin));
      const w = Math.pow(10, logW);
      const val = evalOpenLoopFreq(opts, w);
      const mag = Math.max(1e-8, cAbs(val));
      const db = 20 * Math.log10(mag);
      let ph = (Math.atan2(val.im, val.re) * 180) / Math.PI;
      if (i === 0) {
        if (opts.type === "int2" && ph > 0) ph -= 360;
        if (ph > 45) ph -= 360;
      } else {
        while (ph - prevPhase > 180) ph -= 360;
        while (ph - prevPhase < -180) ph += 360;
      }
      prevPhase = ph;
      samples.push({ w, logW, re: val.re, im: val.im, mag, db, ph });
    }

    // Find Gain Crossover w_gc (0 dB crossing downward) -> Phase Margin
    let wgc = null, pm = null;
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1], b = samples[i];
      if ((a.db >= 0 && b.db < 0) || (a.db <= 0 && b.db > 0)) {
        const frac = (0 - a.db) / (b.db - a.db);
        const logW = a.logW + frac * (b.logW - a.logW);
        wgc = Math.pow(10, logW);
        const phAt = a.ph + frac * (b.ph - a.ph);
        pm = 180 + phAt;
        if (a.db >= 0 && b.db < 0) break; // prefer primary downward crossing
      }
    }

    // Find Phase Crossover w_pc (-180 deg crossing) -> Gain Margin
    let wpc = null, gm = null;
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1], b = samples[i];
      if ((a.ph >= -180 && b.ph < -180) || (a.ph <= -180 && b.ph > -180)) {
        const frac = (-180 - a.ph) / (b.ph - a.ph);
        const logW = a.logW + frac * (b.logW - a.logW);
        wpc = Math.pow(10, logW);
        const dbAt = a.db + frac * (b.db - a.db);
        gm = -dbAt;
        break;
      }
    }

    let health = "stable";
    let label = "良好な安定余裕";
    if ((pm !== null && pm <= 0) || (gm !== null && gm <= 0)) {
      health = "unstable";
      label = "不安定（−1点を包囲）";
    } else if ((pm !== null && pm < 30) || (gm !== null && gm < 6)) {
      health = "warn";
      label = "余裕不足（振動的・共振大）";
    }

    return { samples, wMin, wMax, wgc, pm, wpc, gm, health, label };
  }

  function drawBodePlot(canvas, res) {
    const env = prepCanvas(canvas);
    if (!env) return;
    const { ctx, w, h, p } = env;

    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, w, h);

    const padL = 50, padR = 16, padT = 18, padB = 30, gap = 22;
    const pw = w - padL - padR;
    const topH = Math.floor((h - padT - padB - gap) * 0.5);
    const botTop = padT + topH + gap;
    const botH = h - padB - botTop;

    const logMin = Math.log10(res.wMin);
    const logMax = Math.log10(res.wMax);
    const xPx = (logW) => padL + ((logW - logMin) / (logMax - logMin)) * pw;

    const dbMin = -50, dbMax = 40;
    const yDb = (db) => padT + topH * (1 - (clamp(db, dbMin, dbMax) - dbMin) / (dbMax - dbMin));

    const phMin = -270, phMax = 0;
    const yPh = (ph) => botTop + botH * (1 - (clamp(ph, phMin, phMax) - phMin) / (phMax - phMin));

    // Vertical log frequency grid lines
    const decades = [0.1, 1, 10];
    ctx.strokeStyle = p.grid;
    ctx.lineWidth = 1;
    for (const dec of decades) {
      for (const mult of [1, 2, 3, 5]) {
        const ww = dec * mult;
        if (ww < res.wMin || ww > res.wMax) continue;
        const px = xPx(Math.log10(ww));
        ctx.beginPath();
        ctx.moveTo(px, padT);
        ctx.lineTo(px, padT + topH);
        ctx.moveTo(px, botTop);
        ctx.lineTo(px, botTop + botH);
        ctx.stroke();
      }
      const px = xPx(Math.log10(dec));
      ctx.fillStyle = p.muted;
      ctx.font = "600 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(String(dec), px, h - 10);
    }
    ctx.fillStyle = p.muted;
    ctx.textAlign = "right";
    ctx.fillText("ω [rad/s]", w - padR, h - 10);

    // Top Gain horizontal grid
    for (const db of [-40, -20, 0, 20, 40]) {
      const py = yDb(db);
      ctx.strokeStyle = db === 0 ? p.axis : p.grid;
      ctx.lineWidth = db === 0 ? 1.4 : 1;
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(w - padR, py);
      ctx.stroke();
      ctx.fillStyle = p.muted;
      ctx.font = "600 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "right";
      ctx.fillText(`${db}`, padL - 6, py + 3.5);
    }

    // Bottom Phase horizontal grid
    for (const ph of [-270, -180, -90, 0]) {
      const py = yPh(ph);
      ctx.strokeStyle = ph === -180 ? p.crimson : p.grid;
      ctx.lineWidth = ph === -180 ? 1.3 : 1;
      if (ph === -180) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(w - padR, py);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = ph === -180 ? p.crimson : p.muted;
      ctx.textAlign = "right";
      ctx.fillText(`${ph}°`, padL - 6, py + 3.5);
    }
    ctx.textAlign = "left";

    // Plot titles
    ctx.fillStyle = p.text;
    ctx.font = "700 10.5px 'Noto Sans JP', sans-serif";
    ctx.fillText("ゲイン線図 |L(jω)| [dB]", padL + 6, padT + 13);
    ctx.fillText("位相線図 ∠L(jω) [deg]", padL + 6, botTop + 13);

    // Gain curve
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    res.samples.forEach((s, i) => {
      const px = xPx(s.logW), py = yDb(s.db);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Phase curve
    ctx.strokeStyle = p.teal;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    res.samples.forEach((s, i) => {
      const px = xPx(s.logW), py = yPh(s.ph);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Mark Phase Margin at w_gc
    if (res.wgc && res.pm !== null) {
      const px = xPx(Math.log10(res.wgc));
      const col = res.pm <= 0 ? p.crimson : res.pm < 30 ? p.amber : p.emerald;
      ctx.strokeStyle = col;
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px, yDb(0));
      ctx.lineTo(px, yPh(-180));
      ctx.stroke();
      ctx.setLineDash([]);

      // Solid PM bar on phase plot
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(px, yPh(-180));
      ctx.lineTo(px, yPh(res.pm - 180));
      ctx.stroke();

      ctx.fillStyle = col;
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.fillText(`PM ${res.pm.toFixed(1)}°`, clamp(px + 5, padL + 4, w - 82), yPh(res.pm - 180) - 5);
    }

    // Mark Gain Margin at w_pc
    if (res.wpc && res.gm !== null) {
      const px = xPx(Math.log10(res.wpc));
      const col = res.gm <= 0 ? p.crimson : res.gm < 6 ? p.amber : p.emerald;
      ctx.strokeStyle = col;
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px, yDb(-res.gm));
      ctx.lineTo(px, yPh(-180));
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(px, yDb(0));
      ctx.lineTo(px, yDb(-res.gm));
      ctx.stroke();

      ctx.fillStyle = col;
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.fillText(`GM ${res.gm.toFixed(1)}dB`, clamp(px + 5, padL + 4, w - 84), yDb(-res.gm) + 12);
    }
  }

  function drawNyquistPlot(canvas, res) {
    const env = prepCanvas(canvas);
    if (!env) return;
    const { ctx, w, h, p } = env;

    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, w, h);

    const pad = 28;
    const size = Math.min(w - pad * 2, h - pad * 2);
    const cx = w * 0.54;
    const cy = h * 0.48;
    const range = 2.6; // [-2.6, +2.6]
    const scale = size / (2 * range);
    const toX = (re) => cx + re * scale;
    const toY = (im) => cy - im * scale;

    // Grid
    ctx.strokeStyle = p.grid;
    ctx.lineWidth = 1;
    for (let v = -2; v <= 2; v++) {
      ctx.beginPath();
      ctx.moveTo(toX(v), 12);
      ctx.lineTo(toX(v), h - 12);
      ctx.moveTo(12, toY(v));
      ctx.lineTo(w - 12, toY(v));
      ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = p.axis;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(12, cy);
    ctx.lineTo(w - 12, cy);
    ctx.moveTo(cx, 12);
    ctx.lineTo(cx, h - 12);
    ctx.stroke();

    // Unit circle |L(jw)| = 1
    ctx.strokeStyle = p.amber;
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(cx, cy, scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Nyquist curve for w > 0
    ctx.save();
    ctx.beginPath();
    ctx.rect(8, 8, w - 16, h - 16);
    ctx.clip();

    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    let started = false;
    res.samples.forEach((s) => {
      if (Math.hypot(s.re, s.im) > 8) {
        started = false;
        return;
      }
      const px = toX(s.re), py = toY(s.im);
      if (!started) { ctx.moveTo(px, py); started = true; }
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Mirror image (w < 0) dashed light
    ctx.strokeStyle = p.muted;
    ctx.globalAlpha = 0.45;
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    started = false;
    res.samples.forEach((s) => {
      if (Math.hypot(s.re, s.im) > 8) { started = false; return; }
      const px = toX(s.re), py = toY(-s.im);
      if (!started) { ctx.moveTo(px, py); started = true; }
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.restore();

    // Critical point (-1, j0)
    const critX = toX(-1), critY = toY(0);
    ctx.fillStyle = p.crimsonFill;
    ctx.beginPath();
    ctx.arc(critX, critY, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.crimson;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(critX - 5, critY - 5);
    ctx.lineTo(critX + 5, critY + 5);
    ctx.moveTo(critX + 5, critY - 5);
    ctx.lineTo(critX - 5, critY + 5);
    ctx.stroke();

    ctx.fillStyle = p.crimson;
    ctx.font = "700 10.5px 'JetBrains Mono', monospace";
    ctx.fillText("(−1, j0)", critX - 26, critY - 14);

    ctx.fillStyle = p.muted;
    ctx.font = "600 10px 'JetBrains Mono', monospace";
    ctx.fillText("Re", w - 26, cy - 6);
    ctx.fillText("Im", cx + 6, 20);
    ctx.fillStyle = p.amber;
    ctx.fillText("|L|=1", toX(0.72), toY(0.76));
  }

  /* ------------------------------------------------------------------------
     6. Chapter 06: Practical PID Control Tuning Lab
     ------------------------------------------------------------------------ */
  function simulatePID(plant, opts) {
    const { kp, ki, kd, disturbance, saturation, antiWindup, noise } = opts;
    const dt = 0.005;
    const steps = Math.round(plant.tEnd / dt);
    const delaySteps = Math.max(0, Math.round(plant.delay / dt));
    const uBuf = new Array(delaySteps + 1).fill(0);

    let y = 0, vy = 0;
    let integ = 0;
    let dFilt = 0;
    let prevYMeas = 0;
    const dTau = 0.04; // derivative low-pass filter time constant

    // Deterministic pseudo-random noise so curves don't flicker on redraw
    let seed = 1337;
    function nextNoise() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const u1 = ((seed & 0xffff) / 65535) - 0.5;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const u2 = ((seed & 0xffff) / 65535) - 0.5;
      return (u1 + u2) * 0.045;
    }

    const trace = [];
    let peak = -Infinity, t10 = null, t90 = null, iae = 0;
    const tDist = plant.tEnd * 0.52;

    for (let i = 0; i <= steps; i++) {
      const t = i * dt;
      const r = 1.0;
      const d = disturbance && t >= tDist ? -0.45 : 0;
      const nVal = noise ? nextNoise() : 0;
      const yMeas = y + nVal;
      const err = r - yMeas;

      // Filtered derivative-on-measurement (avoids derivative kick at t=0, amplifies noise realistically)
      const rawDy = (yMeas - prevYMeas) / dt;
      dFilt += ((rawDy - dFilt) / Math.max(dTau, dt)) * dt;
      prevYMeas = yMeas;

      const uP = kp * err;
      const uD = -kd * dFilt;
      const uI = ki * integ;
      const uRaw = uP + uI + uD;

      const uAct = saturation ? clamp(uRaw, -plant.uMax, plant.uMax) : uRaw;

      // Anti-windup: conditional clamping (only integrate if not pushing deeper into saturation)
      const saturatedHigh = saturation && uRaw > plant.uMax && err > 0;
      const saturatedLow = saturation && uRaw < -plant.uMax && err < 0;
      if (!antiWindup || (!saturatedHigh && !saturatedLow)) {
        integ = clamp(integ + err * dt, -50, 50);
      }

      // Delay buffer
      uBuf.push(uAct);
      const uDelayed = uBuf.shift();

      // Plant dynamics: a2 * y'' + a1 * y' + a0 * y = gain * uDelayed + d
      const acc = (plant.gain * uDelayed + d - plant.a1 * vy - plant.a0 * y) / Math.max(plant.a2, 0.02);
      vy += acc * dt;
      y += vy * dt;

      if (t < tDist) {
        if (t10 === null && y >= 0.1) t10 = t;
        if (t90 === null && y >= 0.9) t90 = t;
        if (y > peak) peak = y;
      }
      iae += Math.abs(r - y) * dt;

      if (i % 4 === 0) {
        trace.push({ t, r, y, yMeas, uAct, uRaw, uP, uI, uD, d });
      }
      if (Math.abs(y) > 15) break;
    }

    // Settling time before disturbance
    let ts = null;
    const preDist = trace.filter((pt) => pt.t < tDist);
    for (let i = preDist.length - 1; i >= 0; i--) {
      if (Math.abs(preDist[i].y - 1.0) > 0.025) {
        ts = i < preDist.length - 1 ? preDist[i + 1].t : null;
        break;
      }
    }
    const endY = trace.length ? trace[trace.length - 1].y : 0;
    return {
      trace,
      tEnd: plant.tEnd,
      tDist,
      uMax: plant.uMax,
      metrics: {
        riseTime: t10 !== null && t90 !== null ? t90 - t10 : null,
        overshootPct: Math.max(0, (peak - 1.0) * 100),
        settlingTime: ts,
        steadyErr: Math.abs(1.0 - endY),
        iae
      }
    };
  }

  function drawPIDOutput(canvas, sim, opts) {
    const env = prepCanvas(canvas);
    if (!env) return;
    const { ctx, w, h, p } = env;

    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, w, h);

    const padL = 44, padR = 16, padT = 20, padB = 30;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const yLo = -0.25, yHi = 1.85;
    const xPx = (t) => padL + (t / sim.tEnd) * pw;
    const yPx = (y) => padT + ph * (1 - (clamp(y, yLo, yHi) - yLo) / (yHi - yLo));

    if (opts.disturbance) {
      ctx.fillStyle = p.amberFill;
      ctx.fillRect(xPx(sim.tDist), padT, w - padR - xPx(sim.tDist), ph);
      ctx.fillStyle = p.amber;
      ctx.font = "600 10px 'Noto Sans JP', sans-serif";
      ctx.fillText(`負荷外乱投入 (t = ${sim.tDist.toFixed(1)}s)`, xPx(sim.tDist) + 6, padT + 14);
    }

    // ±2% settling band
    ctx.fillStyle = p.emeraldFill;
    ctx.fillRect(padL, yPx(1.025), pw, yPx(0.975) - yPx(1.025));

    // Grid
    ctx.strokeStyle = p.grid;
    ctx.lineWidth = 1;
    for (const yv of [0, 0.5, 1.0, 1.5]) {
      const py = yPx(yv);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(w - padR, py);
      ctx.stroke();
      ctx.fillStyle = p.muted;
      ctx.font = "600 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "right";
      ctx.fillText(yv.toFixed(1), padL - 6, py + 3.5);
    }
    ctx.textAlign = "center";
    const tStep = sim.tEnd >= 14 ? 4 : 2;
    for (let tv = 0; tv <= sim.tEnd; tv += tStep) {
      const px = xPx(tv);
      ctx.beginPath();
      ctx.moveTo(px, padT);
      ctx.lineTo(px, h - padB);
      ctx.stroke();
      ctx.fillStyle = p.muted;
      ctx.fillText(`${tv}s`, px, h - padB + 14);
    }
    ctx.textAlign = "left";

    // Reference r(t)=1
    ctx.strokeStyle = p.amber;
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(padL, yPx(1.0));
    ctx.lineTo(w - padR, yPx(1.0));
    ctx.stroke();
    ctx.setLineDash([]);

    // Output y(t)
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    sim.trace.forEach((pt, idx) => {
      const px = xPx(pt.t), py = yPx(pt.y);
      if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }

  function drawPIDEffort(canvas, sim, opts) {
    const env = prepCanvas(canvas);
    if (!env) return;
    const { ctx, w, h, p } = env;

    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, w, h);

    const padL = 44, padR = 16, padT = 16, padB = 26;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const uBound = Math.max(sim.uMax * 1.25, 6);
    const xPx = (t) => padL + (t / sim.tEnd) * pw;
    const yPx = (u) => padT + ph * (0.5 - clamp(u, -uBound, uBound) / (2 * uBound));

    // Zero line
    ctx.strokeStyle = p.axis;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, yPx(0));
    ctx.lineTo(w - padR, yPx(0));
    ctx.stroke();

    // Saturation rails
    if (opts.saturation) {
      ctx.strokeStyle = p.crimson;
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.2;
      for (const rail of [sim.uMax, -sim.uMax]) {
        const py = yPx(rail);
        ctx.beginPath();
        ctx.moveTo(padL, py);
        ctx.lineTo(w - padR, py);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.fillStyle = p.crimson;
      ctx.font = "600 9.5px 'JetBrains Mono', monospace";
      ctx.fillText(`u_max = ±${sim.uMax}`, padL + 6, yPx(sim.uMax) + 11);
    }

    ctx.fillStyle = p.muted;
    ctx.font = "600 9.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText(`+${Math.round(uBound)}`, padL - 5, padT + 8);
    ctx.fillText("0", padL - 5, yPx(0) + 3);
    ctx.fillText(`-${Math.round(uBound)}`, padL - 5, h - padB);
    ctx.textAlign = "left";

    function plotSeries(key, color, width, dash) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash || []);
      ctx.beginPath();
      sim.trace.forEach((pt, idx) => {
        const px = xPx(pt.t), py = yPx(pt[key]);
        if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    plotSeries("uP", p.amber, 1.5, [4, 3]);
    plotSeries("uI", p.emerald, 1.7, []);
    plotSeries("uD", p.crimson, 1.4, [2, 2]);
    plotSeries("uAct", p.accent, 2.4, []);
  }

  /* ------------------------------------------------------------------------
     7. Chapter 07: Continuous Riccati LQR Solver & Inverted Pendulum Sim
     ------------------------------------------------------------------------ */
  function matMul(A, B) {
    const r = A.length, k = B.length, c = B[0].length;
    const out = Array.from({ length: r }, () => new Array(c).fill(0));
    for (let i = 0; i < r; i++) {
      for (let m = 0; m < k; m++) {
        const aim = A[i][m];
        for (let j = 0; j < c; j++) out[i][j] += aim * B[m][j];
      }
    }
    return out;
  }

  function matT(A) {
    const r = A.length, c = A[0].length;
    const out = Array.from({ length: c }, () => new Array(r).fill(0));
    for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) out[j][i] = A[i][j];
    return out;
  }

  function solveCartPoleLQR(qx, qth, rVal) {
    // Physical parameters matching exact nonlinear cart-pole below
    const M = 1.0, m = 0.22, l = 0.5, g = 9.81, b = 0.08;
    const total = M + m;
    const denom = l * (4 / 3 - m / total);

    // State: [x, xdot, theta, thetadot]
    const a43 = g / denom;
    const a42 = (b / total) / denom;
    const b4 = (-1 / total) / denom;

    const a23 = -(m * l / total) * a43;
    const a22 = (-b - m * l * a42) / total;
    const b2 = (1 - m * l * b4) / total;

    const A = [
      [0, 1, 0, 0],
      [0, a22, a23, 0],
      [0, 0, 0, 1],
      [0, a42, a43, 0]
    ];
    const B = [[0], [b2], [0], [b4]];
    const AT = matT(A);
    const BT = matT(B);

    const Q = [
      [qx, 0, 0, 0],
      [0, qx * 0.35 + 0.5, 0, 0],
      [0, 0, qth, 0],
      [0, 0, 0, qth * 0.14 + 1.0]
    ];
    // Discretize (A, B) at Ts = 0.01s via 3rd-order Taylor series and solve DARE.
    // Backward DARE recursion is unconditionally convergent for all Q >= 0, R > 0.
    const Ts = 0.01;
    const I4 = [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
      [0, 0, 0, 1]
    ];
    const A2 = matMul(A, A);
    const A3 = matMul(A2, A);
    const Ad = Array.from({ length: 4 }, (_, i) =>
      Array.from({ length: 4 }, (_, j) =>
        I4[i][j] + Ts * A[i][j] + (Ts * Ts / 2) * A2[i][j] + (Ts * Ts * Ts / 6) * A3[i][j]
      )
    );
    const Bmat = Array.from({ length: 4 }, (_, i) =>
      Array.from({ length: 4 }, (_, j) =>
        Ts * I4[i][j] + (Ts * Ts / 2) * A[i][j] + (Ts * Ts * Ts / 6) * A2[i][j]
      )
    );
    const Bd = matMul(Bmat, B);
    const AdT = matT(Ad);
    const BdT = matT(Bd);

    const Qd = Q.map((row) => row.map((v) => v * Ts));
    const Rd = Math.max(1e-4, rVal) * Ts;

    let P = Qd.map((row) => row.slice());
    let Kmat = [0, 0, 0, 0];

    for (let iter = 0; iter < 1200; iter++) {
      const PAd = matMul(P, Ad);
      const PBd = matMul(P, Bd);
      const sDenom = Rd + matMul(BdT, PBd)[0][0];
      const BtPAd = matMul(BdT, PAd); // 1x4
      const nextK = BtPAd[0].map((v) => v / sDenom);

      const AdTPAd = matMul(AdT, PAd);
      const AdTPBd = matMul(AdT, PBd); // 4x1
      let maxDiff = 0;
      const nextP = Array.from({ length: 4 }, (_, i) =>
        Array.from({ length: 4 }, (_, j) => {
          const val = Qd[i][j] + AdTPAd[i][j] - (AdTPBd[i][0] * BtPAd[0][j]) / sDenom;
          maxDiff = Math.max(maxDiff, Math.abs(val - P[i][j]));
          return val;
        })
      );
      for (let i = 0; i < 4; i++) {
        for (let j = i + 1; j < 4; j++) {
          const avg = 0.5 * (nextP[i][j] + nextP[j][i]);
          nextP[i][j] = avg;
          nextP[j][i] = avg;
        }
      }
      P = nextP;
      Kmat = nextK;
      if (maxDiff < 1e-7) break;
    }

    return Kmat; // [kx, kxdot, kth, kthdot]
  }

  function createInvertedPendulumSim(canvas, onTelemetry) {
    const M = 1.0, m = 0.22, l = 0.5, g = 9.81, b = 0.08;
    const total = M + m;

    const cfg = {
      mode: "lqr", // "lqr" | "off"
      qx: 4,
      qth: 60,
      r: 0.4,
      targetX: 0.0,
      K: solveCartPoleLQR(4, 60, 0.4)
    };

    const st = {
      x: 0,
      vx: 0,
      th: 0.19, // ~11 deg initial tilt
      vth: 0,
      u: 0,
      history: [] // { thDeg, u }
    };
    const maxPts = 180;

    function reset(initDeg = 12) {
      st.x = 0;
      st.vx = 0;
      st.th = (initDeg * Math.PI) / 180;
      st.vth = 0;
      st.u = 0;
      st.history = [];
    }

    function derivatives(s, u) {
      const sinT = Math.sin(s.th);
      const cosT = Math.cos(s.th);
      const temp = (u + m * l * s.vth * s.vth * sinT - b * s.vx) / total;
      const ath = (g * sinT - cosT * temp) / (l * (4 / 3 - (m * cosT * cosT) / total));
      const ax = temp - (m * l * ath * cosT) / total;
      return { dx: s.vx, dvx: ax, dth: s.vth, dvth: ath };
    }

    function stepPhysics(dt) {
      const sub = 6;
      const h = dt / sub;
      for (let i = 0; i < sub; i++) {
        let u = 0;
        if (cfg.mode === "lqr") {
          const [kx, kvx, kth, kvth] = cfg.K;
          u = -(kx * (st.x - cfg.targetX) + kvx * st.vx + kth * st.th + kvth * st.vth);
          u = clamp(u, -38, 38);
        }
        st.u = u;

        const k1 = derivatives(st, u);
        const s2 = { x: st.x + 0.5 * h * k1.dx, vx: st.vx + 0.5 * h * k1.dvx, th: st.th + 0.5 * h * k1.dth, vth: st.vth + 0.5 * h * k1.dvth };
        const k2 = derivatives(s2, u);
        const s3 = { x: st.x + 0.5 * h * k2.dx, vx: st.vx + 0.5 * h * k2.dvx, th: st.th + 0.5 * h * k2.dth, vth: st.vth + 0.5 * h * k2.dvth };
        const k3 = derivatives(s3, u);
        const s4 = { x: st.x + h * k3.dx, vx: st.vx + h * k3.dvx, th: st.th + h * k3.dth, vth: st.vth + h * k3.dvth };
        const k4 = derivatives(s4, u);

        st.x += (h / 6) * (k1.dx + 2 * k2.dx + 2 * k3.dx + k4.dx);
        st.vx += (h / 6) * (k1.dvx + 2 * k2.dvx + 2 * k3.dvx + k4.dvx);
        st.th += (h / 6) * (k1.dth + 2 * k2.dth + 2 * k3.dth + k4.dth);
        st.vth += (h / 6) * (k1.dvth + 2 * k2.dvth + 2 * k3.dvth + k4.dvth);

        // Soft rail boundaries
        if (st.x > 1.75) { st.x = 1.75; st.vx *= -0.3; }
        if (st.x < -1.75) { st.x = -1.75; st.vx *= -0.3; }
        // Keep angle wrapped in [-pi, pi] when control is OFF
        if (st.th > Math.PI) st.th -= 2 * Math.PI;
        if (st.th < -Math.PI) st.th += 2 * Math.PI;
        // Slight angular air damping when swinging freely
        if (cfg.mode === "off") st.vth *= 0.9992;
      }

      const thDeg = (st.th * 180) / Math.PI;
      st.history.push({ thDeg, u: st.u });
      if (st.history.length > maxPts) st.history.shift();

      if (onTelemetry) {
        onTelemetry({
          x: st.x,
          thDeg,
          u: st.u,
          K: cfg.K,
          fallen: Math.abs(thDeg) > 55
        });
      }
    }

    function draw() {
      const env = prepCanvas(canvas);
      if (!env) return;
      const { ctx, w, h, p } = env;

      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const stageH = Math.round(h * 0.68);
      const railY = Math.round(stageH * 0.78);
      const pxPerM = Math.min(135, (w - 90) / 3.6);
      const cx = w * 0.5;
      const xToPx = (xm) => cx + xm * pxPerM;

      // Stage backdrop
      ctx.fillStyle = p.bgTint;
      ctx.fillRect(0, 0, w, stageH);

      // Track ticks
      ctx.strokeStyle = p.grid;
      ctx.lineWidth = 1;
      for (const mTick of [-1.5, -1.0, -0.5, 0, 0.5, 1.0, 1.5]) {
        const tx = xToPx(mTick);
        ctx.beginPath();
        ctx.moveTo(tx, 16);
        ctx.lineTo(tx, railY + 12);
        ctx.stroke();
        ctx.fillStyle = p.muted;
        ctx.font = "600 9.5px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText(`${mTick.toFixed(1)}m`, tx, railY + 25);
      }
      ctx.textAlign = "left";

      // Target position marker x*
      const targPx = xToPx(cfg.targetX);
      ctx.strokeStyle = p.amber;
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(targPx, 20);
      ctx.lineTo(targPx, railY + 8);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = p.amber;
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(`x*=${cfg.targetX.toFixed(1)}m`, targPx, 15);
      ctx.textAlign = "left";

      // Horizontal steel rail
      ctx.strokeStyle = p.track;
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(xToPx(-1.75), railY);
      ctx.lineTo(xToPx(1.75), railY);
      ctx.stroke();

      // Cart body
      const cartPx = xToPx(st.x);
      const cartW = 66, cartH = 30;
      const cartTop = railY - cartH - 4;
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.roundRect(cartPx - cartW / 2, cartTop, cartW, cartH, 7);
      ctx.fill();

      // Wheels
      ctx.fillStyle = p.text;
      ctx.beginPath();
      ctx.arc(cartPx - 19, railY - 3, 6, 0, Math.PI * 2);
      ctx.arc(cartPx + 19, railY - 3, 6, 0, Math.PI * 2);
      ctx.fill();

      // Control force arrow u(t)
      if (Math.abs(st.u) > 0.4) {
        const fPx = clamp(st.u * 2.2, -58, 58);
        const fy = cartTop + cartH / 2;
        const fx1 = cartPx + (fPx > 0 ? cartW / 2 + 4 : -cartW / 2 - 4);
        const fx2 = fx1 + fPx;
        ctx.strokeStyle = p.teal;
        ctx.fillStyle = p.teal;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(fx1, fy);
        ctx.lineTo(fx2, fy);
        ctx.stroke();
        const sgn = fPx >= 0 ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(fx2, fy);
        ctx.lineTo(fx2 - sgn * 7, fy - 4.5);
        ctx.lineTo(fx2 - sgn * 7, fy + 4.5);
        ctx.closePath();
        ctx.fill();
      }

      // Pendulum rod & bob
      const pivotX = cartPx;
      const pivotY = cartTop + 4;
      const rodLenPx = Math.min(114, stageH * 0.58);
      const bobX = pivotX + rodLenPx * Math.sin(st.th);
      const bobY = pivotY - rodLenPx * Math.cos(st.th);

      // Upright reference ghost line
      ctx.strokeStyle = p.grid;
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(pivotX, pivotY - rodLenPx);
      ctx.stroke();
      ctx.setLineDash([]);

      // Rod
      ctx.strokeStyle = Math.abs(st.th) > 0.85 ? p.crimson : p.text;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(bobX, bobY);
      ctx.stroke();

      // Pivot joint
      ctx.fillStyle = p.bg;
      ctx.strokeStyle = p.text;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Mass bob
      ctx.fillStyle = Math.abs(st.th) > 0.85 ? p.crimson : p.amber;
      ctx.beginPath();
      ctx.arc(bobX, bobY, 10.5, 0, Math.PI * 2);
      ctx.fill();

      // Bottom live mini-oscilloscope for theta(t) & u(t)
      const scopeTop = stageH + 8;
      const scopeH = h - scopeTop - 10;
      const padL = 48, padR = 14;
      const pw = w - padL - padR;

      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, scopeTop + scopeH / 2);
      ctx.lineTo(w - padR, scopeTop + scopeH / 2);
      ctx.stroke();

      ctx.fillStyle = p.muted;
      ctx.font = "600 9.5px 'JetBrains Mono', monospace";
      ctx.fillText("θ(t) [deg]", 6, scopeTop + 13);
      ctx.fillStyle = p.teal;
      ctx.fillText("u(t) [N]", 6, scopeTop + scopeH - 4);

      if (st.history.length > 1) {
        // Angle trace
        ctx.strokeStyle = p.amber;
        ctx.lineWidth = 2;
        ctx.beginPath();
        st.history.forEach((pt, i) => {
          const px = padL + (i / (maxPts - 1)) * pw;
          const py = scopeTop + scopeH * (0.5 - clamp(pt.thDeg, -45, 45) / 90);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.stroke();

        // Force trace
        ctx.strokeStyle = p.teal;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        st.history.forEach((pt, i) => {
          const px = padL + (i / (maxPts - 1)) * pw;
          const py = scopeTop + scopeH * (0.5 - clamp(pt.u, -35, 35) / 70);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.stroke();
      }
    }

    let rafId = null;
    let lastTs = 0;
    function loop(ts) {
      if (!lastTs) lastTs = ts;
      const dt = clamp((ts - lastTs) / 1000, 0.008, 0.035);
      lastTs = ts;
      stepPhysics(dt);
      draw();
      rafId = window.requestAnimationFrame(loop);
    }

    return {
      start() { if (!rafId) rafId = window.requestAnimationFrame(loop); },
      updateLQR(next) {
        Object.assign(cfg, next);
        cfg.K = solveCartPoleLQR(cfg.qx, cfg.qth, cfg.r);
        return cfg.K;
      },
      setTarget(tx) { cfg.targetX = tx; },
      push(impulseRadPerSec) { st.vth += impulseRadPerSec; },
      reset,
      getGain() { return cfg.K; },
      redraw: draw
    };
  }

  window.CTRL_ATLAS_SIMS = {
    createHeroSim,
    drawCh1FeedbackLab,
    createMassSpringSim,
    getSecondOrderPoles,
    drawSPlaneCh3,
    drawStepResponseCh3,
    computeRouth3rd,
    drawRootLocus,
    drawRootLocusStep,
    analyzeFreqResponse,
    drawBodePlot,
    drawNyquistPlot,
    simulatePID,
    drawPIDOutput,
    drawPIDEffort,
    solveCartPoleLQR,
    createInvertedPendulumSim
  };
})();
