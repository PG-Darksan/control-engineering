/* ==========================================================================
   制御工学アトラス (Control Engineering Atlas) — Application Controller
   ========================================================================== */

(function () {
  "use strict";

  const DATA = window.CTRL_ATLAS_DATA;
  const SIMS = window.CTRL_ATLAS_SIMS;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  // Visitor Counter Config (Abacus Global API + daily browser dedup + personal visits)
  const VISITOR_API_BASE = "https://abacus.jasoncameron.dev";
  const VISITOR_NAMESPACE = "control-engineering-atlas-pg-darksan";
  const VISITOR_KEY = "visitors";
  const VISITOR_DAY_STORAGE = "ctrl-atlas.visitor-day.v1";
  const VISITOR_LAST_COUNT_STORAGE = "ctrl-atlas.visitor-last.v1";
  const PERSONAL_VISIT_STORAGE = "ctrl-atlas.personal-visits.v1";
  const SESSION_VISIT_FLAG = "ctrl-atlas.session-counted.v1";
  const THEME_STORAGE = "ctrl-atlas.theme.v1";

  const redrawRegistry = [];
  function registerRedraw(fn) {
    redrawRegistry.push(fn);
  }
  function redrawAll() {
    for (const fn of redrawRegistry) {
      try {
        fn();
      } catch (_) {
        // Ignore hidden or zero-size canvas edge cases
      }
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtComplex(r) {
    if (Math.abs(r.im) < 0.01) return r.re.toFixed(2);
    const sign = r.im >= 0 ? "+" : "−";
    return `${r.re.toFixed(2)} ${sign} ${Math.abs(r.im).toFixed(2)}j`;
  }

  /* ------------------------------------------------------------------------
     1. Theme Management
     ------------------------------------------------------------------------ */
  function initTheme() {
    const btn = $("#theme-toggle-btn");
    const sun = $("#theme-icon-sun");
    const moon = $("#theme-icon-moon");

    function applyTheme(theme) {
      document.documentElement.setAttribute("data-theme", theme);
      if (sun) sun.style.display = theme === "dark" ? "block" : "none";
      if (moon) moon.style.display = theme === "dark" ? "none" : "block";
      try {
        window.localStorage.setItem(THEME_STORAGE, theme);
      } catch (_) {}
      redrawAll();
    }

    let saved = null;
    try {
      saved = window.localStorage.getItem(THEME_STORAGE);
    } catch (_) {}
    if (saved === "dark" || saved === "light") {
      applyTheme(saved);
    } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      applyTheme("dark");
    } else {
      applyTheme("light");
    }

    btn?.addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme");
      applyTheme(cur === "dark" ? "light" : "dark");
    });
  }

  /* ------------------------------------------------------------------------
     2. Navigation, Reading Progress, Scroll Spy & Resize Handler
     ------------------------------------------------------------------------ */
  function initNavigation() {
    const progressEl = $("#reading-progress");
    const backTopBtn = $("#back-to-top-btn");
    const mobileBtn = $("#mobile-menu-btn");
    const mobileDrawer = $("#mobile-drawer");
    const navLinks = $$(".main-nav .nav-link");
    const sections = navLinks
      .map((a) => $(a.getAttribute("href")))
      .filter(Boolean);

    function onScroll() {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100));
      if (progressEl) progressEl.style.width = `${pct}%`;
      if (backTopBtn) backTopBtn.classList.toggle("is-visible", window.scrollY > 420);

      let activeId = null;
      const offset = window.scrollY + 130;
      for (const sec of sections) {
        if (sec.offsetTop <= offset) activeId = sec.id;
      }
      navLinks.forEach((a) => {
        a.classList.toggle("is-active", activeId && a.getAttribute("href") === `#${activeId}`);
      });
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    backTopBtn?.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    mobileBtn?.addEventListener("click", () => {
      const isOpen = mobileDrawer.classList.toggle("is-open");
      mobileBtn.setAttribute("aria-expanded", String(isOpen));
    });

    $$(".mobile-drawer .nav-link").forEach((link) => {
      link.addEventListener("click", () => {
        mobileDrawer.classList.remove("is-open");
        mobileBtn?.setAttribute("aria-expanded", "false");
      });
    });

    let resizeTimer = null;
    window.addEventListener("resize", () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(redrawAll, 90);
    });
  }

  /* ------------------------------------------------------------------------
     3. Hero Live Oscilloscope
     ------------------------------------------------------------------------ */
  function initHero() {
    const canvas = $("#hero-canvas");
    if (!canvas) return;
    const rEl = $("#hero-val-r");
    const yEl = $("#hero-val-y");
    const eEl = $("#hero-val-e");
    const uEl = $("#hero-val-u");

    let frameSkip = 0;
    const sim = SIMS.createHeroSim(canvas, (tele) => {
      frameSkip++;
      if (frameSkip % 4 !== 0) return;
      if (rEl) rEl.textContent = tele.r.toFixed(1);
      if (yEl) yEl.textContent = tele.y.toFixed(1);
      if (eEl) {
        eEl.textContent = `${tele.e >= 0 ? "+" : ""}${tele.e.toFixed(1)}`;
        eEl.style.color = Math.abs(tele.e) > 8 ? "var(--crimson)" : "var(--emerald)";
      }
      if (uEl) uEl.textContent = tele.u.toFixed(2);
    });

    $$("#hero-mode-tabs .tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        $$("#hero-mode-tabs .tab-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
        sim.setMode(btn.dataset.mode);
      });
    });

    $("#hero-dist-btn")?.addEventListener("click", () => sim.injectDisturbance());
    $("#hero-step-btn")?.addEventListener("click", () => sim.toggleTarget());

    sim.start();
    registerRedraw(() => sim.redraw());
  }

  /* ------------------------------------------------------------------------
     4. Chapter 01: Interactive Block Diagram & Disturbance Rejection Lab
     ------------------------------------------------------------------------ */
  function initChapter1() {
    // Block diagram node inspector
    const nodes = $$(".bd-node");
    function selectBlock(key) {
      const info = DATA.BLOCK_ELEMENTS[key];
      if (!info) return;
      nodes.forEach((n) => n.classList.toggle("is-selected", n.dataset.block === key));
      $("#bd-symbol").textContent = info.symbol;
      $("#bd-name").textContent = info.name;
      $("#bd-role").textContent = info.role;
      $("#bd-formula").textContent = info.formula;
      $("#bd-examples").textContent = info.examples;
    }

    nodes.forEach((node) => {
      node.addEventListener("click", () => selectBlock(node.dataset.block));
      node.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          selectBlock(node.dataset.block);
        }
      });
    });
    selectBlock("C");

    // Feedback disturbance lab
    const canvas = $("#ch1-canvas");
    const errSlider = $("#ch1-err-slider");
    const distSlider = $("#ch1-dist-slider");
    const gainSlider = $("#ch1-gain-slider");
    const intToggle = $("#ch1-int-toggle");

    function renderCh1() {
      const plantErrPct = parseFloat(errSlider.value);
      const distAmp = parseFloat(distSlider.value);
      const gainK = parseFloat(gainSlider.value);
      const useIntegral = intToggle.checked;

      $("#ch1-err-val").textContent = `${plantErrPct >= 0 ? "+" : ""}${plantErrPct}%`;
      $("#ch1-dist-val").textContent = distAmp.toFixed(2);
      $("#ch1-gain-val").textContent = gainK.toFixed(1);

      const res = SIMS.drawCh1FeedbackLab(canvas, { plantErrPct, distAmp, gainK, useIntegral });
      if (res) {
        $("#ch1-open-err").textContent = `${res.openErrPct.toFixed(1)}%`;
        $("#ch1-closed-err").textContent = `${res.closedErrPct.toFixed(1)}%`;
        $("#ch1-closed-err").style.color = res.closedErrPct < 4 ? "var(--emerald)" : "var(--amber)";
        $("#ch1-sens").textContent = res.sensitivityDC.toFixed(3);
      }
    }

    [errSlider, distSlider, gainSlider, intToggle].forEach((el) => {
      el?.addEventListener("input", renderCh1);
      el?.addEventListener("change", renderCh1);
    });
    renderCh1();
    registerRedraw(renderCh1);
  }

  /* ------------------------------------------------------------------------
     5. Chapter 02: Mass-Spring-Damper Simulator & Laplace Reference Table
     ------------------------------------------------------------------------ */
  function initChapter2() {
    const canvas = $("#ch2-canvas");
    const mSlider = $("#ch2-m-slider");
    const cSlider = $("#ch2-c-slider");
    const kSlider = $("#ch2-k-slider");
    const freqSlider = $("#ch2-freq-slider");
    const freqGroup = $("#ch2-freq-group");

    const sim = SIMS.createMassSpringSim(canvas, (ro) => {
      $("#ch2-wn").textContent = `${ro.wn.toFixed(2)} rad/s`;
      $("#ch2-zeta").textContent = ro.zeta.toFixed(3);
      $("#ch2-dc").textContent = `${ro.dcGain.toFixed(3)} m/N`;
      $("#ch2-mode-badge").textContent = `固有角周波数 ωn = ${ro.wn.toFixed(2)} rad/s`;
      $("#ch2-eq-box").innerHTML =
        `${ro.m.toFixed(1)} ẍ + ${ro.c.toFixed(1)} ẋ + ${ro.k.toFixed(1)} x = F(t)<br />` +
        `G(s) = 1 / (${ro.m.toFixed(1)}s² + ${ro.c.toFixed(1)}s + ${ro.k.toFixed(1)})`;
    });

    function syncParams(shouldReset = false) {
      const m = parseFloat(mSlider.value);
      const c = parseFloat(cSlider.value);
      const k = parseFloat(kSlider.value);
      const freq = parseFloat(freqSlider.value);
      $("#ch2-m-val").textContent = `${m.toFixed(1)} kg`;
      $("#ch2-c-val").textContent = `${c.toFixed(1)} N·s/m`;
      $("#ch2-k-val").textContent = `${k.toFixed(1)} N/m`;
      $("#ch2-freq-val").textContent = `${freq.toFixed(1)} rad/s`;
      sim.setParams({ m, c, k, freq });
      if (shouldReset) sim.reset();
    }

    [mSlider, cSlider, kSlider, freqSlider].forEach((el) => {
      el?.addEventListener("input", () => syncParams(false));
    });

    $$("#ch2-input-tabs .tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        $$("#ch2-input-tabs .tab-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
        const inp = btn.dataset.input;
        if (freqGroup) freqGroup.style.display = inp === "sine" ? "flex" : "none";
        sim.setParams({ inputType: inp });
        sim.reset();
      });
    });

    $("#ch2-reset-btn")?.addEventListener("click", () => sim.reset());
    syncParams(true);
    sim.start();
    registerRedraw(() => sim.redraw());

    // Laplace table
    const tbody = $("#laplace-tbody");
    function renderLaplace(cat) {
      const rows = DATA.LAPLACE_PAIRS.filter((p) => cat === "all" || p.cat === cat);
      tbody.innerHTML = rows
        .map(
          (r) => `
          <tr>
            <td style="font-weight:700;color:var(--text);">${escapeHtml(r.name)}</td>
            <td class="mono">${escapeHtml(r.time)}</td>
            <td class="mono" style="color:var(--accent-ink);font-weight:700;">${escapeHtml(r.laplace)}</td>
            <td>${escapeHtml(r.note)}</td>
          </tr>`
        )
        .join("");
    }
    $$("#laplace-filter-tabs .tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        $$("#laplace-filter-tabs .tab-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderLaplace(btn.dataset.cat);
      });
    });
    renderLaplace("all");
  }

  /* ------------------------------------------------------------------------
     6. Chapter 03: Draggable s-Plane & 2nd-Order Step Response
     ------------------------------------------------------------------------ */
  function initChapter3() {
    const sCanvas = $("#ch3-splane-canvas");
    const stepCanvas = $("#ch3-step-canvas");
    const zetaSlider = $("#ch3-zeta-slider");
    const wnSlider = $("#ch3-wn-slider");
    const zeroSelect = $("#ch3-zero-select");
    const presetRow = $("#ch3-presets");

    const state = { zeta: 0.4, wn: 3.0, zeroMode: "none", zeroVal: 2.0 };
    let geo = null;

    presetRow.innerHTML = DATA.SECOND_ORDER_PRESETS.map(
      (pr, idx) =>
        `<button type="button" class="chip-btn${idx === 0 ? " is-active" : ""}" data-preset="${pr.id}">${escapeHtml(pr.label)}</button>`
    ).join("");

    function renderCh3() {
      zetaSlider.value = state.zeta.toFixed(2);
      wnSlider.value = state.wn.toFixed(2);
      zeroSelect.value = state.zeroMode;

      $("#ch3-zeta-val").textContent = state.zeta.toFixed(2);
      $("#ch3-wn-val").textContent = `${state.wn.toFixed(2)} rad/s`;
      $("#ch3-zero-val").textContent =
        state.zeroMode === "lhp" ? "s = −2.0 (LHP)" : state.zeroMode === "rhp" ? "s = +2.0 (RHP)" : "なし";

      geo = SIMS.drawSPlaneCh3(sCanvas, state);
      const metrics = SIMS.drawStepResponseCh3(stepCanvas, state);
      const poles = SIMS.getSecondOrderPoles(state.zeta, state.wn);

      if (Math.abs(poles[0].im) > 0.02) {
        $("#ch3-pole-coord").textContent = `s = ${poles[0].re.toFixed(2)} ± ${Math.abs(poles[0].im).toFixed(2)}j`;
      } else {
        $("#ch3-pole-coord").textContent = `s = ${poles[0].re.toFixed(2)}, ${poles[1].re.toFixed(2)}`;
      }

      const wn2 = (state.wn * state.wn).toFixed(2);
      const twoZW = (2 * state.zeta * state.wn).toFixed(2);
      const zeroTerm =
        state.zeroMode === "lhp" ? "(1 + 0.5s)" : state.zeroMode === "rhp" ? "(1 − 0.5s)" : "";
      $("#ch3-tf-text").textContent = `G(s) = ${wn2}${zeroTerm} / (s² ${state.zeta >= 0 ? "+" : "−"} ${Math.abs(Number(twoZW)).toFixed(2)}s + ${wn2})`;

      if (metrics) {
        const badge = $("#ch3-regime-badge");
        badge.textContent = metrics.regime;
        badge.className = `status-pill ${metrics.badgeClass}`;
        $("#ch3-kpi-tr").textContent = metrics.tr !== null ? `${metrics.tr.toFixed(2)} s` : "—";
        $("#ch3-kpi-tp").textContent = metrics.tp !== null ? `${metrics.tp.toFixed(2)} s` : "なし";
        $("#ch3-kpi-mp").textContent = metrics.mpPct !== null ? `${metrics.mpPct.toFixed(1)} %` : "発散 / ∞";
        $("#ch3-kpi-ts").textContent = metrics.ts !== null ? `${metrics.ts.toFixed(2)} s` : "収束せず";
        $("#ch3-kpi-note").textContent =
          state.zeroMode === "rhp"
            ? `初期逆応答 最小 ${metrics.minY.toFixed(2)}`
            : state.zeta < 0
            ? "右半平面極 → 指数発散"
            : "ζ=0.707 で Mp≈4.3%";
      }
    }

    function clearPresetActive() {
      $$("#ch3-presets .chip-btn").forEach((b) => b.classList.remove("is-active"));
    }

    $$("#ch3-presets .chip-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pr = DATA.SECOND_ORDER_PRESETS.find((x) => x.id === btn.dataset.preset);
        if (!pr) return;
        state.zeta = pr.zeta;
        state.wn = pr.wn;
        state.zeroMode = pr.zeroMode;
        state.zeroVal = pr.zeroVal;
        $$("#ch3-presets .chip-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderCh3();
      });
    });

    zetaSlider.addEventListener("input", () => {
      state.zeta = parseFloat(zetaSlider.value);
      clearPresetActive();
      renderCh3();
    });
    wnSlider.addEventListener("input", () => {
      state.wn = parseFloat(wnSlider.value);
      clearPresetActive();
      renderCh3();
    });
    zeroSelect.addEventListener("change", () => {
      state.zeroMode = zeroSelect.value;
      clearPresetActive();
      renderCh3();
    });

    // Pointer dragging directly on s-Plane
    let dragging = false;
    function handleDrag(clientX, clientY) {
      if (!geo) return;
      const rect = sCanvas.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      const coord = geo.fromPx(px, py);
      const re = Math.max(-5.2, Math.min(1.5, coord.re));
      const im = Math.abs(coord.im);
      if (im < 0.22 && re < -0.4) {
        // Snap onto real axis (critically damped / overdamped)
        state.wn = Math.max(0.8, Math.min(5.0, Math.abs(re)));
        state.zeta = 1.0;
      } else {
        const wn = Math.max(0.8, Math.min(5.0, Math.hypot(re, im)));
        const zeta = Math.max(-0.3, Math.min(1.0, -re / wn));
        state.wn = wn;
        state.zeta = zeta;
      }
      clearPresetActive();
      renderCh3();
    }

    sCanvas.addEventListener("pointerdown", (e) => {
      dragging = true;
      sCanvas.setPointerCapture(e.pointerId);
      handleDrag(e.clientX, e.clientY);
    });
    sCanvas.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      handleDrag(e.clientX, e.clientY);
    });
    sCanvas.addEventListener("pointerup", () => { dragging = false; });
    sCanvas.addEventListener("pointercancel", () => { dragging = false; });

    renderCh3();
    registerRedraw(renderCh3);
  }

  /* ------------------------------------------------------------------------
     7. Chapter 04: Routh-Hurwitz Calculator & Root Locus Simulator
     ------------------------------------------------------------------------ */
  function initChapter4() {
    // Part A: Routh-Hurwitz
    const a3S = $("#routh-a3"), a2S = $("#routh-a2"), a1S = $("#routh-a1"), a0S = $("#routh-a0");
    const routhPresetsEl = $("#routh-presets");

    routhPresetsEl.innerHTML = DATA.ROUTH_PRESETS.map(
      (pr, i) => `<button type="button" class="chip-btn${i === 0 ? " is-active" : ""}" data-rp="${pr.id}">${escapeHtml(pr.label)}</button>`
    ).join("");

    function renderRouth() {
      const a3 = parseFloat(a3S.value);
      const a2 = parseFloat(a2S.value);
      const a1 = parseFloat(a1S.value);
      const a0 = parseFloat(a0S.value);
      $("#routh-a3-val").textContent = a3.toFixed(1);
      $("#routh-a2-val").textContent = a2.toFixed(1);
      $("#routh-a1-val").textContent = a1.toFixed(1);
      $("#routh-a0-val").textContent = a0.toFixed(1);

      const sgnTerm = (v, pow) => `${v >= 0 ? "+ " : "− "}${Math.abs(v).toFixed(1)}${pow}`;
      $("#routh-poly-display").textContent = `${a3.toFixed(1)}s³ ${sgnTerm(a2, "s²")} ${sgnTerm(a1, "s")} ${sgnTerm(a0, "")} = 0`;

      const res = SIMS.computeRouth3rd(a3, a2, a1, a0);
      const badge = $("#routh-verdict-badge");
      badge.textContent = res.verdict;
      badge.className = `status-pill ${
        res.status === "stable" ? "status-pill--stable" : res.status === "marginal" ? "status-pill--warn" : "status-pill--unstable"
      }`;
      $("#routh-sign-count").textContent = `第1列 符号変化：${res.signChanges} 回（不安定極 ${res.rhpCount} 個）`;

      $("#routh-tbody").innerHTML = res.rows
        .map((row) => {
          const c0 = row.vals[0];
          const cls = Math.abs(c0) < 1e-4 ? "is-zero" : c0 > 0 ? "is-pos" : "is-neg";
          const c0Str = Number.isFinite(c0) ? c0.toFixed(2) : "∞";
          const c1Str = row.vals[1] !== 0 ? row.vals[1].toFixed(2) : "0.00";
          return `<tr><th>${row.pow}</th><td class="routh-first-col ${cls}">${c0Str}</td><td>${c1Str}</td></tr>`;
        })
        .join("");

      $("#routh-roots-box").textContent = `実際の特性根（閉ループ極）： ${res.roots.map(fmtComplex).join(" ,   ")}`;
    }

    $$("#routh-presets .chip-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pr = DATA.ROUTH_PRESETS.find((x) => x.id === btn.dataset.rp);
        if (!pr) return;
        a3S.value = pr.a3; a2S.value = pr.a2; a1S.value = pr.a1; a0S.value = pr.a0;
        $$("#routh-presets .chip-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderRouth();
      });
    });

    [a3S, a2S, a1S, a0S].forEach((s) => {
      s.addEventListener("input", () => {
        $$("#routh-presets .chip-btn").forEach((b) => b.classList.remove("is-active"));
        renderRouth();
      });
    });
    renderRouth();

    // Part B: Root Locus Explorer
    const rlSelect = $("#rl-plant-select");
    const rlSlider = $("#rl-k-slider");
    const rlLocusCanvas = $("#rl-locus-canvas");
    const rlStepCanvas = $("#rl-step-canvas");

    rlSelect.innerHTML = Object.entries(DATA.ROOT_LOCUS_PLANTS)
      .map(([k, p]) => `<option value="${k}">${escapeHtml(p.name)}</option>`)
      .join("");
    rlSelect.value = "third";

    function loadPlant() {
      const plant = DATA.ROOT_LOCUS_PLANTS[rlSelect.value];
      rlSlider.max = String(plant.kMax);
      rlSlider.value = String(plant.kDefault);
      renderRL();
    }

    function renderRL() {
      const plant = DATA.ROOT_LOCUS_PLANTS[rlSelect.value];
      const K = parseFloat(rlSlider.value);
      $("#rl-k-val").textContent = K.toFixed(1);
      $("#rl-formula-box").textContent = `${plant.formula}   (現在 K = ${K.toFixed(1)}${plant.kCrit ? ` / 安定限界 K_cr = ${plant.kCrit}` : " / 全Kで安定"})`;
      $("#rl-insight").textContent = plant.insight;

      const info = SIMS.drawRootLocus(rlLocusCanvas, plant, K);
      SIMS.drawRootLocusStep(rlStepCanvas, plant, K);

      if (info) {
        const badge = $("#rl-status-badge");
        if (info.unstable) {
          badge.textContent = "不安定（右半平面に極あり → 発散）";
          badge.className = "status-pill status-pill--unstable";
        } else {
          badge.textContent = "安定（全閉ループ極が左半平面）";
          badge.className = "status-pill status-pill--stable";
        }
        $("#rl-poles-box").textContent = `閉ループ極： ${info.curRoots.map(fmtComplex).join(" ,  ")}`;
      }
    }

    rlSelect.addEventListener("change", loadPlant);
    rlSlider.addEventListener("input", renderRL);
    loadPlant();
    registerRedraw(renderRL);
  }

  /* ------------------------------------------------------------------------
     8. Chapter 05: Bode & Nyquist Workbench
     ------------------------------------------------------------------------ */
  function initChapter5() {
    const presetRow = $("#freq-presets");
    const kS = $("#freq-k-slider"), wnS = $("#freq-wn-slider"), zS = $("#freq-zeta-slider"), dS = $("#freq-delay-slider");
    const leadToggle = $("#freq-lead-toggle");
    const bodeCanvas = $("#freq-bode-canvas");
    const nyquistCanvas = $("#freq-nyquist-canvas");

    const state = { ...DATA.FREQ_PRESETS.integrator_lag };

    presetRow.innerHTML = Object.entries(DATA.FREQ_PRESETS)
      .map(
        ([key, pr], i) =>
          `<button type="button" class="chip-btn${i === 0 ? " is-active" : ""}" data-fp="${key}">${escapeHtml(pr.name.split("（")[0])}</button>`
      )
      .join("");

    function syncSliders() {
      kS.value = state.K;
      wnS.value = state.wn;
      zS.value = state.zeta;
      dS.value = state.delay;
      leadToggle.checked = state.lead;
    }

    function renderFreq() {
      $("#freq-k-val").textContent = state.K.toFixed(2);
      $("#freq-wn-val").textContent = `${state.wn.toFixed(1)} rad/s`;
      $("#freq-zeta-val").textContent = state.zeta.toFixed(2);
      $("#freq-delay-val").textContent = `${state.delay.toFixed(2)} s`;
      $("#freq-desc-box").textContent = state.desc + (state.lead ? " × 位相進み補償" : "");

      const res = SIMS.analyzeFreqResponse(state);
      SIMS.drawBodePlot(bodeCanvas, res);
      SIMS.drawNyquistPlot(nyquistCanvas, res);

      const badge = $("#freq-health-badge");
      badge.textContent = res.label;
      badge.className = `status-pill ${
        res.health === "stable" ? "status-pill--stable" : res.health === "warn" ? "status-pill--warn" : "status-pill--unstable"
      }`;

      $("#freq-pm").textContent = res.pm !== null ? `${res.pm.toFixed(1)}°` : "∞（0dB未満）";
      $("#freq-gm").textContent = res.gm !== null ? `${res.gm.toFixed(1)} dB` : "∞（−180°未到達）";
      $("#freq-wgc").textContent = res.wgc !== null ? `${res.wgc.toFixed(2)} rad/s` : "—";
      $("#freq-wpc").textContent = res.wpc !== null ? `${res.wpc.toFixed(2)} rad/s` : "—";
    }

    $$("#freq-presets .chip-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pr = DATA.FREQ_PRESETS[btn.dataset.fp];
        if (!pr) return;
        Object.assign(state, pr);
        syncSliders();
        $$("#freq-presets .chip-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderFreq();
      });
    });

    kS.addEventListener("input", () => { state.K = parseFloat(kS.value); renderFreq(); });
    wnS.addEventListener("input", () => { state.wn = parseFloat(wnS.value); renderFreq(); });
    zS.addEventListener("input", () => { state.zeta = parseFloat(zS.value); renderFreq(); });
    dS.addEventListener("input", () => { state.delay = parseFloat(dS.value); renderFreq(); });
    leadToggle.addEventListener("change", () => { state.lead = leadToggle.checked; renderFreq(); });

    syncSliders();
    renderFreq();
    registerRedraw(renderFreq);
  }

  /* ------------------------------------------------------------------------
     9. Chapter 06: Practical PID Control Tuning Lab
     ------------------------------------------------------------------------ */
  function initChapter6() {
    const plantSel = $("#pid-plant-select");
    const presetRow = $("#pid-presets");
    const kpS = $("#pid-kp-slider"), kiS = $("#pid-ki-slider"), kdS = $("#pid-kd-slider");
    const distT = $("#pid-dist-toggle"), satT = $("#pid-sat-toggle"), awT = $("#pid-aw-toggle"), noiseT = $("#pid-noise-toggle");
    const outCanvas = $("#pid-out-canvas");
    const effortCanvas = $("#pid-effort-canvas");

    plantSel.innerHTML = Object.entries(DATA.PID_PLANTS)
      .map(([key, pl]) => `<option value="${key}">${escapeHtml(pl.name)}</option>`)
      .join("");

    function renderPresetButtons(plantKey, activeKey = "opt") {
      const pl = DATA.PID_PLANTS[plantKey];
      presetRow.innerHTML = Object.entries(pl.presets)
        .map(
          ([pk, pr]) =>
            `<button type="button" class="chip-btn${pk === activeKey ? " is-active" : ""}" data-pidp="${pk}">${escapeHtml(pr.label)}</button>`
        )
        .join("");

      $$("#pid-presets .chip-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const pr = pl.presets[btn.dataset.pidp];
          if (!pr) return;
          kpS.value = pr.kp; kiS.value = pr.ki; kdS.value = pr.kd;
          $$("#pid-presets .chip-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
          renderPID();
        });
      });
    }

    function renderPID() {
      const pl = DATA.PID_PLANTS[plantSel.value];
      $("#pid-plant-desc").textContent = pl.desc;
      $("#pid-plant-eq").textContent = pl.equation;

      const opts = {
        kp: parseFloat(kpS.value),
        ki: parseFloat(kiS.value),
        kd: parseFloat(kdS.value),
        disturbance: distT.checked,
        saturation: satT.checked,
        antiWindup: awT.checked,
        noise: noiseT.checked
      };
      $("#pid-kp-val").textContent = opts.kp.toFixed(2);
      $("#pid-ki-val").textContent = opts.ki.toFixed(2);
      $("#pid-kd-val").textContent = opts.kd.toFixed(2);

      const sim = SIMS.simulatePID(pl, opts);
      SIMS.drawPIDOutput(outCanvas, sim, opts);
      SIMS.drawPIDEffort(effortCanvas, sim, opts);

      const m = sim.metrics;
      $("#pid-kpi-tr").textContent = m.riseTime !== null ? `${m.riseTime.toFixed(2)} s` : "—";
      $("#pid-kpi-mp").textContent = `${m.overshootPct.toFixed(1)} %`;
      $("#pid-kpi-ts").textContent = m.settlingTime !== null ? `${m.settlingTime.toFixed(2)} s` : "未整定";
      $("#pid-kpi-ess").textContent = m.steadyErr.toFixed(3);
      $("#pid-kpi-iae").textContent = m.iae.toFixed(2);
    }

    plantSel.addEventListener("change", () => {
      const pl = DATA.PID_PLANTS[plantSel.value];
      kpS.value = pl.presets.opt.kp;
      kiS.value = pl.presets.opt.ki;
      kdS.value = pl.presets.opt.kd;
      renderPresetButtons(plantSel.value, "opt");
      renderPID();
    });

    [kpS, kiS, kdS].forEach((s) => {
      s.addEventListener("input", () => {
        $$("#pid-presets .chip-btn").forEach((b) => b.classList.remove("is-active"));
        renderPID();
      });
    });
    [distT, satT, awT, noiseT].forEach((t) => t.addEventListener("change", renderPID));

    renderPresetButtons("servo", "opt");
    renderPID();
    registerRedraw(renderPID);
  }

  /* ------------------------------------------------------------------------
     10. Chapter 07: Real-Time Inverted Pendulum LQR Lab
     ------------------------------------------------------------------------ */
  function initChapter7() {
    const canvas = $("#lqr-canvas");
    if (!canvas) return;
    const presetRow = $("#lqr-presets");
    const qthS = $("#lqr-qth-slider"), qxS = $("#lqr-qx-slider"), rS = $("#lqr-r-slider");
    const gainBox = $("#lqr-gain-box");
    const badge = $("#lqr-status-badge");

    let curMode = "lqr";
    let targetState = 0;

    presetRow.innerHTML = Object.entries(DATA.LQR_PRESETS)
      .map(
        ([k, pr]) =>
          `<button type="button" class="chip-btn${k === "balanced" ? " is-active" : ""}" data-lqrp="${k}">${escapeHtml(pr.label)}</button>`
      )
      .join("");

    let frameSkip = 0;
    const sim = SIMS.createInvertedPendulumSim(canvas, (tele) => {
      frameSkip++;
      if (frameSkip % 4 !== 0) return;
      $("#lqr-val-th").textContent = `${tele.thDeg >= 0 ? "+" : ""}${tele.thDeg.toFixed(1)}°`;
      $("#lqr-val-x").textContent = `${tele.x >= 0 ? "+" : ""}${tele.x.toFixed(2)} m`;
      $("#lqr-val-u").textContent = `${tele.u >= 0 ? "+" : ""}${tele.u.toFixed(1)} N`;

      if (curMode === "off") {
        badge.textContent = "制御 OFF（重力で自然落下）";
        badge.className = "status-pill status-pill--unstable";
      } else if (tele.fallen) {
        badge.textContent = "線形化範囲を超過（リセット推奨）";
        badge.className = "status-pill status-pill--warn";
      } else {
        badge.textContent = "LQR 倒立安定化中";
        badge.className = "status-pill status-pill--stable";
      }
    });

    function syncLQR() {
      const qth = parseFloat(qthS.value);
      const qx = parseFloat(qxS.value);
      const r = parseFloat(rS.value);
      $("#lqr-qth-val").textContent = String(Math.round(qth));
      $("#lqr-qx-val").textContent = qx.toFixed(1);
      $("#lqr-r-val").textContent = r.toFixed(2);

      const K = sim.updateLQR({ mode: curMode, qx, qth, r });
      gainBox.innerHTML =
        curMode === "off"
          ? "u = 0  （フィードバック制御なし）"
          : `u = −K(x − x*)<br />K = [${K.map((v) => v.toFixed(2)).join(", ")}]`;
    }

    $$("#lqr-presets .chip-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pr = DATA.LQR_PRESETS[btn.dataset.lqrp];
        if (!pr) return;
        curMode = pr.mode;
        qxS.value = pr.qx; qthS.value = pr.qth; rS.value = pr.r;
        $$("#lqr-presets .chip-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
        syncLQR();
        sim.reset(12);
      });
    });

    [qthS, qxS, rS].forEach((s) => {
      s.addEventListener("input", () => {
        curMode = "lqr";
        $$("#lqr-presets .chip-btn").forEach((b) => b.classList.remove("is-active"));
        syncLQR();
      });
    });

    $("#lqr-push-left")?.addEventListener("click", () => sim.push(-1.35));
    $("#lqr-push-right")?.addEventListener("click", () => sim.push(1.35));
    $("#lqr-target-btn")?.addEventListener("click", () => {
      const targets = [0.75, -0.75, 0.0];
      targetState = (targetState + 1) % targets.length;
      sim.setTarget(targets[targetState]);
    });
    $("#lqr-reset-btn")?.addEventListener("click", () => sim.reset(12));

    // Clicking canvas gives a gentle poke
    canvas.addEventListener("click", (e) => {
      const rect = canvas.getBoundingClientRect();
      const side = e.clientX - rect.left < rect.width / 2 ? 1.1 : -1.1;
      sim.push(side);
    });

    syncLQR();
    sim.start();
    registerRedraw(() => sim.redraw());
  }

  /* ------------------------------------------------------------------------
     11. Quiz & Searchable Glossary
     ------------------------------------------------------------------------ */
  function initQuizAndGlossary() {
    // Quiz
    const total = DATA.QUIZ_QUESTIONS.length;
    let idx = 0;
    let score = 0;
    let answered = false;

    const catBadge = $("#quiz-cat-badge");
    const counterEl = $("#quiz-counter");
    const scoreBadge = $("#quiz-score-badge");
    const progressFill = $("#quiz-progress-fill");
    const qText = $("#quiz-question-text");
    const optionsWrap = $("#quiz-options");
    const feedbackEl = $("#quiz-feedback");
    const nextBtn = $("#quiz-next-btn");
    const restartBtn = $("#quiz-restart-btn");

    function renderQuestion() {
      if (idx >= total) {
        progressFill.style.width = "100%";
        catBadge.textContent = "結果発表";
        counterEl.textContent = `全 ${total} 問 完了`;
        const ratio = score / total;
        let rank = "制御工学ビギナー";
        if (ratio >= 0.9) rank = "Sランク：制御設計マスター（ロケット＆ロボット級）";
        else if (ratio >= 0.75) rank = "Aランク：実務制御エンジニア";
        else if (ratio >= 0.5) rank = "Bランク：古典制御クリア";

        qText.textContent = `お疲れさまでした！ ${total}問中 ${score}問正解（${Math.round(ratio * 100)}%） — ${rank}`;
        optionsWrap.innerHTML = "";
        feedbackEl.hidden = false;
        feedbackEl.innerHTML =
          "間違えた分野のシミュレーターに戻って、極の動きやボード線図・PIDゲインを実際に動かしてみると一気に定着します。";
        nextBtn.disabled = true;
        nextBtn.textContent = "完了";
        return;
      }

      answered = false;
      const item = DATA.QUIZ_QUESTIONS[idx];
      catBadge.textContent = item.cat;
      counterEl.textContent = `問題 ${idx + 1} / ${total}`;
      scoreBadge.textContent = `正解数：${score}`;
      progressFill.style.width = `${(idx / total) * 100}%`;
      qText.textContent = item.q;
      feedbackEl.hidden = true;
      nextBtn.disabled = true;
      nextBtn.textContent = idx === total - 1 ? "結果を見る →" : "次の問題へ →";

      const letters = ["A", "B", "C", "D"];
      optionsWrap.innerHTML = item.options
        .map(
          (opt, i) => `
          <button type="button" class="quiz-option" data-opt="${i}">
            <span class="quiz-option-idx">${letters[i]}</span>
            <span>${escapeHtml(opt)}</span>
          </button>`
        )
        .join("");

      $$(".quiz-option", optionsWrap).forEach((btn) => {
        btn.addEventListener("click", () => {
          if (answered) return;
          answered = true;
          const choice = parseInt(btn.dataset.opt, 10);
          const isOk = choice === item.answer;
          if (isOk) score++;
          scoreBadge.textContent = `正解数：${score}`;

          $$(".quiz-option", optionsWrap).forEach((b, j) => {
            b.disabled = true;
            if (j === item.answer) b.classList.add("is-correct");
            else if (j === choice && !isOk) b.classList.add("is-wrong");
          });

          feedbackEl.hidden = false;
          feedbackEl.innerHTML = `<strong style="color:${isOk ? "var(--emerald)" : "var(--crimson)"};">${
            isOk ? "✓ 正解！" : "✕ 不正解"
          }</strong>　${escapeHtml(item.explain)}`;
          nextBtn.disabled = false;
        });
      });
    }

    nextBtn?.addEventListener("click", () => {
      idx++;
      renderQuestion();
    });
    restartBtn?.addEventListener("click", () => {
      idx = 0;
      score = 0;
      renderQuestion();
    });
    renderQuestion();

    // Glossary
    const grid = $("#glossary-grid");
    const searchInput = $("#glossary-search-input");
    let activeCat = "all";

    function renderGlossary() {
      const q = (searchInput?.value || "").trim().toLowerCase();
      const filtered = DATA.GLOSSARY.filter((g) => {
        const catMatch = activeCat === "all" || g.cat === activeCat;
        if (!catMatch) return false;
        if (!q) return true;
        return (
          g.term.toLowerCase().includes(q) ||
          g.en.toLowerCase().includes(q) ||
          g.desc.toLowerCase().includes(q)
        );
      });

      if (!filtered.length) {
        grid.innerHTML = `<p style="grid-column:1/-1;padding:18px;color:var(--text-muted);">該当する用語が見つかりませんでした。</p>`;
        return;
      }

      grid.innerHTML = filtered
        .map(
          (g) => `
          <article class="glossary-card">
            <div class="glossary-head">
              <h3 class="glossary-term">${escapeHtml(g.term)}</h3>
              <span class="glossary-cat">${escapeHtml(g.cat)}</span>
            </div>
            <div class="glossary-en mono">${escapeHtml(g.en)}</div>
            <p class="glossary-desc">${escapeHtml(g.desc)}</p>
          </article>`
        )
        .join("");
    }

    $$("#glossary-cat-tabs .tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeCat = btn.dataset.cat;
        $$("#glossary-cat-tabs .tab-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderGlossary();
      });
    });

    searchInput?.addEventListener("input", renderGlossary);
    renderGlossary();

    return {
      filterGlossaryTo(term) {
        activeCat = "all";
        $$("#glossary-cat-tabs .tab-btn").forEach((b) => b.classList.toggle("is-active", b.dataset.cat === "all"));
        if (searchInput) searchInput.value = term;
        renderGlossary();
      }
    };
  }

  /* ------------------------------------------------------------------------
     12. Global Search Modal (Ctrl/Cmd + K)
     ------------------------------------------------------------------------ */
  function initSearchModal(glossaryApi) {
    const backdrop = $("#search-modal-backdrop");
    const input = $("#global-search-input");
    const resultsEl = $("#global-search-results");
    const openBtn = $("#open-search-btn");
    const closeBtn = $("#close-search-btn");

    function open() {
      backdrop.hidden = false;
      input.value = "";
      renderResults("");
      window.setTimeout(() => input.focus(), 20);
    }

    function close() {
      backdrop.hidden = true;
    }

    function renderResults(query) {
      const q = query.trim().toLowerCase();
      const items = [];

      DATA.SEARCH_CHAPTERS.forEach((ch) => {
        if (!q || ch.title.toLowerCase().includes(q) || ch.desc.toLowerCase().includes(q)) {
          items.push({ type: "chapter", target: ch.id, title: ch.title, desc: ch.desc, tag: ch.tag });
        }
      });

      DATA.GLOSSARY.forEach((g) => {
        if (
          q &&
          (g.term.toLowerCase().includes(q) ||
            g.en.toLowerCase().includes(q) ||
            g.desc.toLowerCase().includes(q))
        ) {
          items.push({ type: "term", target: g.term, title: `${g.term}（${g.en}）`, desc: g.desc, tag: g.cat });
        }
      });

      const sliced = items.slice(0, 14);
      if (!sliced.length) {
        resultsEl.innerHTML = `<p style="padding:16px;font-size:0.86rem;color:var(--text-muted);">一致する項目がありませんでした。</p>`;
        return;
      }

      resultsEl.innerHTML = sliced
        .map(
          (it, i) => `
          <button type="button" class="search-item" data-idx="${i}">
            <span>
              <span class="search-item-title">${escapeHtml(it.title)}</span>
              <span class="search-item-desc">${escapeHtml(it.desc)}</span>
            </span>
            <span class="search-item-tag">${escapeHtml(it.tag)}</span>
          </button>`
        )
        .join("");

      $$(".search-item", resultsEl).forEach((btn, i) => {
        btn.addEventListener("click", () => {
          const it = sliced[i];
          close();
          if (it.type === "chapter") {
            const el = $(`#${it.target}`);
            el?.scrollIntoView({ behavior: "smooth" });
          } else {
            glossaryApi?.filterGlossaryTo(it.target);
            $("#glossary-search-input")?.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        });
      });
    }

    openBtn?.addEventListener("click", open);
    closeBtn?.addEventListener("click", close);
    backdrop?.addEventListener("click", (e) => {
      if (e.target === backdrop) close();
    });
    input?.addEventListener("input", () => renderResults(input.value));

    window.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (backdrop.hidden) open();
        else close();
      } else if (e.key === "Escape" && !backdrop.hidden) {
        close();
      }
    });
  }

  /* ------------------------------------------------------------------------
     13. Visitor Counter (Abacus Global API + Personal Browser Visit Counter)
     ------------------------------------------------------------------------ */
  function initVisitorCounter() {
    const headerCountEl = $("#header-visitor-count");
    const headerDot = $("#header-vc-dot");
    const footerCountEl = $("#footer-visitor-count");
    const personalEl = $("#personal-visit-count");
    const statusDot = $("#vc-status-dot");
    const statusNote = $("#vc-status-note");

    // 1) Personal visit count (once per browser session)
    let personalVisits = 1;
    try {
      const prev = parseInt(window.localStorage.getItem(PERSONAL_VISIT_STORAGE) || "0", 10);
      const validPrev = Number.isFinite(prev) && prev >= 0 ? prev : 0;
      const alreadyInSession = window.sessionStorage.getItem(SESSION_VISIT_FLAG) === "1";
      personalVisits = alreadyInSession ? Math.max(1, validPrev) : validPrev + 1;
      if (!alreadyInSession) {
        window.localStorage.setItem(PERSONAL_VISIT_STORAGE, String(personalVisits));
        window.sessionStorage.setItem(SESSION_VISIT_FLAG, "1");
      }
    } catch (_) {
      personalVisits = 1;
    }
    if (personalEl) personalEl.textContent = personalVisits.toLocaleString("ja-JP");

    function renderGlobalCount(num, isLive, noteText) {
      const formatted = Math.max(1, Math.floor(num)).toLocaleString("ja-JP");
      if (headerCountEl) headerCountEl.textContent = formatted;
      if (footerCountEl) footerCountEl.textContent = formatted;
      if (statusDot) statusDot.classList.toggle("is-fallback", !isLive);
      if (headerDot) headerDot.classList.toggle("is-fallback", !isLive);
      if (statusNote) statusNote.textContent = noteText;
    }

    // 2) Global visitor counter via Abacus API (once per browser per calendar day)
    const now = new Date();
    const today = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    let lastDay = null;
    let cachedCount = null;
    try {
      lastDay = window.localStorage.getItem(VISITOR_DAY_STORAGE);
      const rawCache = parseInt(window.localStorage.getItem(VISITOR_LAST_COUNT_STORAGE) || "", 10);
      if (Number.isFinite(rawCache) && rawCache > 0) cachedCount = rawCache;
    } catch (_) {
      lastDay = null;
    }

    const isLocalHost =
      !/^https?:$/.test(window.location.protocol) ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    const alreadyCountedToday = lastDay === today;

    function applyFallback() {
      const fallbackVal = cachedCount ? Math.max(cachedCount, personalVisits) : personalVisits;
      renderGlobalCount(
        fallbackVal,
        false,
        isLocalHost ? "ローカル環境（公開後に全体集計）" : "オフライン記録（ローカル表示）"
      );
    }

    if (typeof window.fetch !== "function" || !/^https?:$/.test(window.location.protocol)) {
      applyFallback();
      return;
    }

    function callAbacus(mode) {
      const url = `${VISITOR_API_BASE}/${mode}/${VISITOR_NAMESPACE}/${VISITOR_KEY}`;
      const controller = typeof AbortController === "function" ? new AbortController() : null;
      const timer = controller ? window.setTimeout(() => controller.abort(), 7000) : 0;

      return window
        .fetch(url, {
          cache: "no-store",
          credentials: "omit",
          signal: controller ? controller.signal : undefined
        })
        .then((res) => {
          if (res.status === 404 && mode === "get" && !isLocalHost) {
            return callAbacus("hit");
          }
          if (!res.ok) return null;
          return res.json();
        })
        .then((data) => {
          if (!data) {
            applyFallback();
            return;
          }
          const raw = data.value !== undefined ? data.value : data.count;
          const n = Number(raw);
          if (!Number.isFinite(n) || n < 0) {
            applyFallback();
            return;
          }
          const displayNum = Math.max(1, Math.floor(n));
          renderGlobalCount(
            displayNum,
            true,
            isLocalHost ? "全体集計（ローカル閲覧は非加算）" : "全訪問者リアルタイム集計"
          );
          try {
            window.localStorage.setItem(VISITOR_LAST_COUNT_STORAGE, String(displayNum));
            if (mode === "hit" && !alreadyCountedToday) {
              window.localStorage.setItem(VISITOR_DAY_STORAGE, today);
            }
          } catch (_) {}
        })
        .catch(() => {
          applyFallback();
        })
        .finally(() => {
          if (timer) window.clearTimeout(timer);
        });
    }

    const initialMode = isLocalHost || alreadyCountedToday ? "get" : "hit";
    callAbacus(initialMode);
  }

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    initNavigation();
    initHero();
    initChapter1();
    initChapter2();
    initChapter3();
    initChapter4();
    initChapter5();
    initChapter6();
    initChapter7();
    const glossaryApi = initQuizAndGlossary();
    initSearchModal(glossaryApi);
    initVisitorCounter();
  });
})();
