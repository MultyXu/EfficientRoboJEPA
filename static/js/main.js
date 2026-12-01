// EfficientRoboJEPA page logic: hero video sync + wall-clock timers, efficiency plot, theme toggle.

// Clip seconds × TIME_SCALE = real planning seconds (see tools/make_assets.py).
const TIME_SCALE = 72;
const STEPS = 18;

// Efficiency plot data. Role picks the color: small / large / ours. Update from website_outline.md.
const PLOT_DATA = {
  fast: {
    label: "Fast benchmark",
    sub: "ObstacleReach · Toaster · 5 episodes · int8 + SageAttention",
    points: [
      { name: "100M · N=32", role: "small", x: 2.9, y: 17.3, sr: "2/5" },
      { name: "300M · N=32", role: "small", x: 6.5, y: 15.6, sr: "2/5" },
      { name: "1B · N=32", role: "large", x: 11.0, y: 17.2, sr: "2/5" },
      { name: "1B · N=128", role: "large", x: 43.6, y: 14.3, sr: "2/5" },
      { name: "Ours · 100M→1B, 128→32", role: "ours", x: 22.4, y: 14.2, sr: "2/5" },
    ],
  },
  full: {
    label: "Full preset",
    sub: "ObstacleReach · CoffeeMachine · 10 episodes · N=64 · fp32",
    points: [
      { name: "50M", role: "small", x: 13.7, y: 36.6, sr: "2/10" },
      { name: "100M", role: "small", x: 21.3, y: 37.1, sr: "2/10" },
      { name: "300M", role: "small", x: 46.6, y: 24.2, sr: "1/10" },
      { name: "1B", role: "large", x: 96.3, y: 17.9, sr: "4/10" },
      { name: "Ours · 100M→1B, 64→16", role: "ours", x: 45.4, y: 25.6, sr: "2/10" },
    ],
  },
};

const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const fmt = (s) => {
  s = Math.round(s);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/* ---------------- hero rollouts ---------------- */
function initHero() {
  const panels = [...document.querySelectorAll(".rollouts .panel[data-role]")];
  if (!panels.length) return;
  const vids = panels.map((p) => p.querySelector("video"));
  const maxPlanning = Math.max(...panels.map((p) => +p.dataset.planning));
  let mode = "wall"; // "wall" = speed ∝ real planning time; "step" = all aligned per env step
  let restartTimer = null;
  let playing = true;

  const rates = () => {
    if (mode === "wall") return vids.map(() => 1);
    const durs = vids.map((v) => v.duration || 1);
    const target = Math.min(...durs);
    return durs.map((d) => d / target);
  };

  function restart() {
    clearTimeout(restartTimer);
    restartTimer = null;
    const r = rates();
    vids.forEach((v, i) => {
      v.pause();
      v.currentTime = 0;
      v.playbackRate = r[i];
    });
    panels.forEach((p) => p.querySelector(".verdict").classList.remove("show"));
    if (playing) vids.forEach((v) => v.play().catch(() => {}));
  }

  vids.forEach((v, i) => {
    v.muted = true;
    v.playsInline = true;
    v.addEventListener("ended", () => {
      panels[i].querySelector(".verdict").classList.add("show");
      if (vids.every((x) => x.ended) && !restartTimer) restartTimer = setTimeout(restart, 2500);
    });
  });

  // Global scrub bar: position g in [0, 1]. Wall mode: g maps to clip time on the longest clip (shorter clips stop at
  // their end, so the slider is a shared planning-time axis). Step mode: g is the same episode fraction for all.
  const scrub = document.getElementById("hero-scrub");
  const scrubLabel = document.getElementById("scrub-label");
  let scrubbing = false;
  const durs = () => vids.map((v) => v.duration || 1);
  const atEnd = (v) => v.currentTime >= (v.duration || 0) - 0.02;
  const position = () => {
    const d = durs();
    if (mode === "wall") return Math.min(1, Math.max(...vids.map((v) => v.currentTime)) / Math.max(...d));
    return Math.min(1, Math.max(...vids.map((v, i) => v.currentTime / d[i])));
  };
  function seek(g) {
    const d = durs(), maxD = Math.max(...d);
    vids.forEach((v, i) => { v.currentTime = mode === "wall" ? Math.min(g * maxD, d[i]) : g * d[i]; });
  }
  function resume() {
    if (!playing) return;
    if (vids.every(atEnd)) { restartTimer = setTimeout(restart, 2500); return; }
    vids.forEach((v) => { if (!atEnd(v)) v.play().catch(() => {}); });
  }
  scrub.addEventListener("input", () => {
    if (!scrubbing) { scrubbing = true; clearTimeout(restartTimer); restartTimer = null; vids.forEach((v) => v.pause()); }
    seek(+scrub.value / 1000);
  });
  scrub.addEventListener("change", () => { scrubbing = false; resume(); });

  function tick() {
    const g = position();
    if (!scrubbing) scrub.value = Math.round(g * 1000);
    scrub.style.setProperty("--fill", `${(+scrub.value / 10).toFixed(1)}%`);
    scrubLabel.textContent = mode === "wall"
      ? `elapsed planning time ${fmt((+scrub.value / 1000) * Math.max(...durs()) * TIME_SCALE)}`
      : `step ${Math.min(STEPS, Math.floor((+scrub.value / 1000) * STEPS + 1e-6))} / ${STEPS}`;
    panels.forEach((p, i) => {
      const v = vids[i];
      const total = +p.dataset.planning;
      const frac = v.duration ? Math.min(v.currentTime / v.duration, 1) : 0;
      const t = frac * total;
      p.querySelector(".t-plan").textContent = fmt(t);
      p.querySelector(".t-step").textContent = Math.min(STEPS, Math.floor(frac * STEPS + 1e-6));
      p.querySelector(".bar > i").style.width = `${(t / maxPlanning) * 100}%`;
      p.querySelector(".verdict").classList.toggle("show", frac >= 0.995);
    });
    requestAnimationFrame(tick);
  }

  const ready = () => vids.every((v) => v.readyState >= 1);
  const start = () => { restart(); requestAnimationFrame(tick); };
  if (ready()) start();
  else vids.forEach((v) => v.addEventListener("loadedmetadata", () => ready() && start(), { once: true }));

  const btnPlay = document.getElementById("hero-play");
  btnPlay.addEventListener("click", () => {
    playing = !playing;
    btnPlay.textContent = playing ? "❚❚ Pause" : "▶ Play";
    if (!playing) { clearTimeout(restartTimer); restartTimer = null; vids.forEach((v) => v.pause()); }
    else if (vids.every(atEnd)) restart();
    else resume();
  });
  document.getElementById("hero-restart").addEventListener("click", restart);
  document.querySelectorAll("[data-hero-mode]").forEach((b) =>
    b.addEventListener("click", () => {
      mode = b.dataset.heroMode;
      document.querySelectorAll("[data-hero-mode]").forEach((x) => x.setAttribute("aria-pressed", x === b));
      restart();
    })
  );
}

/* ---------------- efficiency plot ---------------- */
function drawPlot(key) {
  const svg = document.getElementById("effplot");
  const data = PLOT_DATA[key];
  document.getElementById("plot-sub").textContent = data.sub;
  const W = 360, H = 270, m = { l: 44, r: 14, t: 12, b: 40 };
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const xs = data.points.map((p) => p.x), ys = data.points.map((p) => p.y);
  const lx0 = Math.log10(Math.min(...xs) / 1.6), lx1 = Math.log10(Math.max(...xs) * 1.6);
  const y0 = Math.max(0, Math.floor((Math.min(...ys) - 4) / 5) * 5), y1 = Math.ceil((Math.max(...ys) + 3) / 5) * 5;
  const X = (x) => m.l + ((Math.log10(x) - lx0) / (lx1 - lx0)) * (W - m.l - m.r);
  const Y = (y) => m.t + ((y1 - y) / (y1 - y0)) * (H - m.t - m.b);
  const color = { small: css("--small"), large: css("--large"), ours: css("--ours") };
  const grid = css("--grid"), ink2 = css("--ink-2"), ink3 = css("--ink-3"), bg = css("--bg");
  let s = "";
  const ticksX = [1, 2, 5, 10, 20, 50, 100, 200].filter((t) => Math.log10(t) >= lx0 && Math.log10(t) <= lx1);
  for (const t of ticksX)
    s += `<line x1="${X(t)}" x2="${X(t)}" y1="${m.t}" y2="${H - m.b}" stroke="${grid}"/>` +
      `<text x="${X(t)}" y="${H - m.b + 15}" fill="${ink3}" font-size="10.5" text-anchor="middle">${t}</text>`;
  for (let t = y0; t <= y1; t += 5)
    s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(t)}" y2="${Y(t)}" stroke="${grid}"/>` +
      `<text x="${m.l - 6}" y="${Y(t) + 3.5}" fill="${ink3}" font-size="10.5" text-anchor="end">${t}</text>`;
  s += `<text x="${(m.l + W - m.r) / 2}" y="${H - 6}" fill="${ink2}" font-size="11" text-anchor="middle">planning time per decision (s, log) →</text>`;
  s += `<text transform="translate(12 ${(m.t + H - m.b) / 2}) rotate(-90)" fill="${ink2}" font-size="11" text-anchor="middle">final distance (cm) ↓ better</text>`;
  // dashed guide from ours to the large-model point with the closest distance
  const ours = data.points.find((p) => p.role === "ours");
  const ref = data.points.filter((p) => p.role === "large").sort((a, b) => b.x - a.x)[0];
  if (ours && ref) {
    s += `<line x1="${X(ref.x)}" y1="${Y(ref.y)}" x2="${X(ours.x)}" y2="${Y(ours.y)}" stroke="${color.ours}" stroke-width="1.5" stroke-dasharray="4 3"/>`;
    const sp = ref.x / ours.x;
    s += `<text x="${(X(ref.x) + X(ours.x)) / 2}" y="${Math.max(Y(ref.y), Y(ours.y)) + 17}" fill="${color.ours}" font-size="11" font-weight="700" text-anchor="middle">${sp.toFixed(2)}× faster</text>`;
  }
  data.points.forEach((p, i) => {
    const r = p.role === "ours" ? 7 : 5.5;
    const shape = p.role === "ours"
      ? `<path d="${star(X(p.x), Y(p.y), r + 2.5, r - 1.5)}" fill="${color.ours}" stroke="${bg}" stroke-width="2"/>`
      : `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${r}" fill="${color[p.role]}" stroke="${bg}" stroke-width="2"/>`;
    const right = X(p.x) < W * 0.62;
    s += `<g class="pt" data-i="${i}">${shape}<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="14" fill="transparent"/>` +
      `<text x="${X(p.x) + (right ? 10 : -10)}" y="${Y(p.y) + (p.role === "ours" || p.below ? 18 : -9)}" fill="${ink2}" font-size="10.5" text-anchor="${right ? "start" : "end"}">${p.name}</text></g>`;
  });
  svg.innerHTML = s;
  const tip = document.getElementById("tooltip");
  svg.querySelectorAll(".pt").forEach((g) => {
    const p = data.points[+g.dataset.i];
    g.addEventListener("mousemove", (e) => {
      tip.innerHTML = `<b>${p.name}</b><br>final distance ${p.y} cm<br>${p.x} s / decision<br>success ${p.sr}`;
      tip.style.left = `${e.clientX + 12}px`;
      tip.style.top = `${e.clientY + 12}px`;
      tip.classList.add("show");
    });
    g.addEventListener("mouseleave", () => tip.classList.remove("show"));
  });
}

function star(cx, cy, R, r) {
  let d = "";
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r : R;
    d += `${i ? "L" : "M"}${(cx + rad * Math.cos(a)).toFixed(1)} ${(cy + rad * Math.sin(a)).toFixed(1)}`;
  }
  return d + "Z";
}

function initPlot() {
  let current = "fast";
  document.querySelectorAll("[data-plot]").forEach((b) =>
    b.addEventListener("click", () => {
      current = b.dataset.plot;
      document.querySelectorAll("[data-plot]").forEach((x) => x.setAttribute("aria-pressed", x === b));
      drawPlot(current);
    })
  );
  drawPlot(current);
  window.addEventListener("themechange", () => drawPlot(current));
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => drawPlot(current));
}

/* ---------------- theme ---------------- */
function initTheme() {
  const btn = document.getElementById("theme-btn");
  let saved = null;
  try { saved = localStorage.getItem("theme"); } catch (e) {}
  if (saved) document.documentElement.dataset.theme = saved;
  const isDark = () => document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === "dark"
    : matchMedia("(prefers-color-scheme: dark)").matches;
  const label = () => (btn.textContent = isDark() ? "☀" : "☾");
  label();
  btn.addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch (e) {}
    label();
    window.dispatchEvent(new Event("themechange"));
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  initHero();
  initPlot();
});
