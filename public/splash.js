/*
 * HORA splash. The wordmark over a slowly moving gradient, drawn on a canvas by this small classic script so it is
 * part of the window's very first paint, before the app bundle has loaded.
 *
 * The app calls window.horaSplash.ready() once the workspace is on screen. After a short minimum showing, the splash
 * pixelates (blocks grow) and then dissolves in a diagonal sweep: blocks shrink and flash at the leading edge,
 * revealing the app underneath. window.horaSplash.gone resolves when it has been removed.
 */
(() => {
  const host = document.getElementById('hora-splash');
  const root = document.documentElement;
  let resolveGone = () => {};
  const gone = new Promise(resolve => { resolveGone = resolve; });
  let finished = false;
  const finish = () => {
    if (finished) return; finished = true;
    cancelAnimationFrame(frame); if (onResize) removeEventListener('resize', onResize);
    root.dataset.splash = 'done'; host?.remove(); resolveGone();
  };
  let frame = 0;
  let onResize = null;
  if (!host) { window.horaSplash = { ready() {}, gone: Promise.resolve() }; return; }

  // Automated browser tests skip the splash unless they opt in, so every other test starts on the app itself.
  let skip = false;
  try { skip = navigator.webdriver === true && localStorage.getItem('hora.splash.test') !== 'on'; } catch { /* Storage may be unavailable. */ }
  if (skip) { window.horaSplash = { ready() {}, gone }; finish(); return; }

  const canvas = host.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const field = document.createElement('canvas'); const fieldCtx = field.getContext('2d');          // low-resolution gradient
  const scene = document.createElement('canvas'); const sceneCtx = scene.getContext('2d');          // one full frame, to pixelate
  const tiny = document.createElement('canvas'); const tinyCtx = tiny.getContext('2d', { willReadFrequently: true });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const started = performance.now();
  const MIN_VISIBLE = 1150, PIXELATE = 380, DISSOLVE = 680, CELL = 40, BAND = .09;
  let width = 0, height = 0, ratio = 1;
  const fit = () => {
    ratio = Math.min(2, devicePixelRatio || 1); width = innerWidth; height = innerHeight;
    for (const target of [canvas, scene]) { target.width = Math.round(width * ratio); target.height = Math.round(height * ratio); }
    field.width = Math.max(16, Math.round(width / 8)); field.height = Math.max(16, Math.round(height / 8));
  };
  fit(); onResize = fit; addEventListener('resize', fit);

  // Soft light sources drifting on slow, out-of-phase paths: brand blue, indigo, violet, and sky.
  const lights = [
    { rgb: '0,122,255', x: .2, y: .26, r: .78, ax: .17, ay: .13, sx: .00023, sy: .00017, phase: 0 },
    { rgb: '94,92,230', x: .8, y: .24, r: .7, ax: .15, ay: .17, sx: .00017, sy: .00025, phase: 1.7 },
    { rgb: '175,82,222', x: .74, y: .84, r: .66, ax: .19, ay: .11, sx: .0002, sy: .00015, phase: 3.1 },
    { rgb: '90,200,250', x: .16, y: .82, r: .6, ax: .13, ay: .15, sx: .00026, sy: .0002, phase: 4.4 },
  ];
  const drawField = time => {
    const w = field.width, h = field.height, size = Math.max(w, h), t = reduce ? 0 : time;
    fieldCtx.globalCompositeOperation = 'source-over'; fieldCtx.fillStyle = '#06102e'; fieldCtx.fillRect(0, 0, w, h);
    fieldCtx.globalCompositeOperation = 'screen';
    for (const light of lights) {
      const x = (light.x + Math.sin(t * light.sx + light.phase) * light.ax) * w;
      const y = (light.y + Math.cos(t * light.sy + light.phase) * light.ay) * h;
      const gradient = fieldCtx.createRadialGradient(x, y, 0, x, y, light.r * size);
      gradient.addColorStop(0, `rgba(${light.rgb},.92)`); gradient.addColorStop(.5, `rgba(${light.rgb},.32)`); gradient.addColorStop(1, `rgba(${light.rgb},0)`);
      fieldCtx.fillStyle = gradient; fieldCtx.fillRect(0, 0, w, h);
    }
  };

  const FONT = '"Inter Variable", Inter, -apple-system, "SF Pro Display", "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif';
  /** One frame: the gradient, then the wordmark rising into focus, with a breathing dot. */
  const paint = (target, time) => {
    const W = width * ratio, H = height * ratio;
    target.imageSmoothingEnabled = true; target.imageSmoothingQuality = 'high';
    target.drawImage(field, 0, 0, W, H);
    const appear = reduce ? 1 : Math.min(1, Math.max(0, (time - 140) / 760)); const ease = 1 - Math.pow(1 - appear, 3);
    const size = Math.round(Math.max(64, Math.min(168, Math.min(width, height) * .2)) * ratio);
    target.save();
    target.font = `800 ${size}px ${FONT}`; target.letterSpacing = `${-.055 * size}px`; target.textBaseline = 'alphabetic';
    const word = target.measureText('hora'); const dot = target.measureText('.');
    const total = word.width + dot.width; const x = (W - total) / 2;
    const y = H / 2 + (word.actualBoundingBoxAscent - word.actualBoundingBoxDescent) / 2 + (1 - ease) * size * .14;
    target.globalAlpha = ease; if (ease < 1) target.filter = `blur(${(1 - ease) * 14 * ratio}px)`;
    target.shadowColor = 'rgba(6,16,46,.35)'; target.shadowBlur = 40 * ratio; target.shadowOffsetY = 8 * ratio;
    target.fillStyle = '#ffffff'; target.fillText('hora', x, y);
    const pulse = reduce ? 1 : .72 + .28 * (.5 + .5 * Math.sin(time / 420));
    target.globalAlpha = ease * pulse; target.fillStyle = '#7fd4ff'; target.fillText('.', x + word.width, y);
    target.restore();
  };

  let state = 'showing', readyAt = 0, leaveStart = 0, grid = null;
  const beginLeave = now => {
    state = 'leaving'; leaveStart = now; root.dataset.splash = 'leaving'; host.style.background = 'transparent';
    if (reduce) { host.style.transition = 'opacity .3s ease'; host.style.opacity = '0'; setTimeout(finish, 320); state = 'fading'; }
  };
  const leave = (now, time) => {
    const t = now - leaveStart, W = canvas.width, H = canvas.height;
    drawField(time); paint(sceneCtx, time);
    // 1. Pixelate: blocks grow from single pixels to full cells.
    const grow = Math.min(1, t / PIXELATE); const block = Math.max(1, Math.round((1 + (CELL - 1) * grow * grow) * ratio));
    const cols = Math.ceil(W / block), rows = Math.ceil(H / block);
    if (tiny.width !== cols || tiny.height !== rows) { tiny.width = cols; tiny.height = rows; }
    tinyCtx.imageSmoothingEnabled = true; tinyCtx.drawImage(scene, 0, 0, cols, rows);
    ctx.clearRect(0, 0, W, H); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tiny, 0, 0, cols, rows, 0, 0, cols * block, rows * block);
    if (t < PIXELATE) return;
    // 2. Dissolve: a diagonal sweep with a ragged, sparkling pixel edge.
    if (!grid || grid.cols !== cols || grid.rows !== rows) {
      const order = new Float32Array(cols * rows);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) order[r * cols + c] = (c / cols) * .7 + (r / rows) * .14 + Math.random() * .16;
      grid = { cols, rows, order };
    }
    const linear = Math.min(1, (t - PIXELATE) / DISSOLVE); const progress = linear < .5 ? 2 * linear * linear : 1 - Math.pow(-2 * linear + 2, 2) / 2;
    const front = progress * (1 + BAND); const pixels = tinyCtx.getImageData(0, 0, cols, rows).data;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const index = r * cols + c; const distance = grid.order[index] - front;
      if (distance >= BAND) continue;
      const px = c * block, py = r * block; ctx.clearRect(px, py, block, block);
      if (distance <= 0) continue;
      const scale = distance / BAND; const cell = Math.max(1, Math.round(block * Math.min(1, scale / .8))); const flash = (1 - scale) * .5; const k = index * 4;
      ctx.fillStyle = `rgb(${pixels[k] + (255 - pixels[k]) * flash | 0},${pixels[k + 1] + (255 - pixels[k + 1]) * flash | 0},${pixels[k + 2] + (255 - pixels[k + 2]) * flash | 0})`;
      ctx.fillRect(px + (block - cell) / 2, py + (block - cell) / 2, cell, cell);
    }
    if (linear >= 1) finish();
  };
  const tick = now => {
    const time = now - started;
    if (state === 'showing') {
      drawField(time); ctx.clearRect(0, 0, canvas.width, canvas.height); paint(ctx, time);
      if (readyAt && now >= Math.max(readyAt, started + MIN_VISIBLE)) beginLeave(now);
    } else if (state === 'leaving') leave(now, time);
    if (!finished && state !== 'fading') frame = requestAnimationFrame(tick);
  };
  root.dataset.splash = 'showing';
  drawField(0); paint(ctx, 0);
  frame = requestAnimationFrame(tick);
  window.horaSplash = {
    gone,
    ready() {
      if (readyAt) return; readyAt = performance.now();
      // A window that isn't visible (or a stalled frame loop) shouldn't hold the app behind the splash.
      if (document.visibilityState === 'hidden') finish();
      setTimeout(finish, MIN_VISIBLE + PIXELATE + DISSOLVE + 1500);
    },
  };
  // Never stay up for long, even if the app fails to report in.
  setTimeout(() => window.horaSplash.ready(), 10000);
})();
