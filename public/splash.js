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
  const MIN_VISIBLE = 1350, PIXELATE = 380, DISSOLVE = 680, CELL = 40, BAND = .09;
  let width = 0, height = 0, ratio = 1;
  const fit = () => {
    ratio = Math.min(2, devicePixelRatio || 1); width = innerWidth; height = innerHeight;
    for (const target of [canvas, scene]) { target.width = Math.round(width * ratio); target.height = Math.round(height * ratio); }
    field.width = Math.max(16, Math.round(width / 8)); field.height = Math.max(16, Math.round(height / 8));
  };
  fit(); onResize = fit; addEventListener('resize', fit);

  // Follow the user's appearance. The desktop app applies the saved theme to the window before it opens, so the
  // colour-scheme query reflects it; the browser workspace keeps its theme in local storage.
  let theme = null;
  try { theme = JSON.parse(localStorage.getItem('hora.studio.workspace.v1') || 'null')?.workspace?.user?.theme ?? null; } catch { /* Fall back to the system setting. */ }
  const dark = theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  // Soft lights drifting on slow, out-of-phase paths: brand blue and sky, with white (light) or graphite (dark) between.
  const palette = dark ? {
    base: '#060708', blend: 'screen', text: '#ffffff', dot: '#4da3ff',
    lights: [['0,122,255', .3], ['34,36,42', .85], ['10,50,120', .34], ['70,170,240', .16]],
  } : {
    base: '#f6f7f9', blend: 'source-over', text: '#1d1d1f', dot: '#007aff',
    lights: [['0,122,255', .32], ['255,255,255', .95], ['255,255,255', .9], ['90,200,250', .34]],
  };
  host.style.background = palette.base;
  const paths = [
    { x: .2, y: .26, r: .78, ax: .17, ay: .13, sx: .00023, sy: .00017, phase: 0 },
    { x: .8, y: .24, r: .7, ax: .15, ay: .17, sx: .00017, sy: .00025, phase: 1.7 },
    { x: .74, y: .84, r: .66, ax: .19, ay: .11, sx: .0002, sy: .00015, phase: 3.1 },
    { x: .16, y: .82, r: .6, ax: .13, ay: .15, sx: .00026, sy: .0002, phase: 4.4 },
  ];
  const lights = paths.map((path, index) => ({ ...path, rgb: palette.lights[index][0], alpha: palette.lights[index][1] }));
  const drawField = time => {
    const w = field.width, h = field.height, size = Math.max(w, h), t = reduce ? 0 : time;
    fieldCtx.globalCompositeOperation = 'source-over'; fieldCtx.fillStyle = palette.base; fieldCtx.fillRect(0, 0, w, h);
    fieldCtx.globalCompositeOperation = palette.blend;
    for (const light of lights) {
      const x = (light.x + Math.sin(t * light.sx + light.phase) * light.ax) * w;
      const y = (light.y + Math.cos(t * light.sy + light.phase) * light.ay) * h;
      const gradient = fieldCtx.createRadialGradient(x, y, 0, x, y, light.r * size);
      gradient.addColorStop(0, `rgba(${light.rgb},${light.alpha})`); gradient.addColorStop(.5, `rgba(${light.rgb},${light.alpha * .35})`); gradient.addColorStop(1, `rgba(${light.rgb},0)`);
      fieldCtx.fillStyle = gradient; fieldCtx.fillRect(0, 0, w, h);
    }
  };

  const FONT = '"Inter Variable", Inter, -apple-system, "SF Pro Display", "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif';
  /**
   * The intro clock starts once the app's code has loaded (DOMContentLoaded), so the letters animate on a quiet main
   * thread instead of stuttering while the bundle is parsed. Until then, only the gradient shows.
   */
  let introStart = 0;
  const beginIntro = () => { if (!introStart) requestAnimationFrame(now => { if (!introStart) introStart = now; }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', beginIntro, { once: true }); else beginIntro();
  setTimeout(beginIntro, 600);
  const clamp01 = value => Math.min(1, Math.max(0, value));
  const easeOut = value => 1 - Math.pow(1 - value, 4);
  const easeOutBack = value => { const c = 1.9; return 1 + (c + 1) * Math.pow(value - 1, 3) + c * Math.pow(value - 1, 2); };
  const LETTER_STAGGER = 70, LETTER_DURATION = 560, DOT_DELAY = 4 * LETTER_STAGGER + 200, DOT_DURATION = 520;
  const INTRO_LENGTH = DOT_DELAY + DOT_DURATION;
  /**
   * One frame: the gradient, then the wordmark. Each letter rises into place from behind its baseline, one after
   * another; then the dot springs in and gently breathes. Transforms only, no blur, so every frame is cheap.
   */
  const paint = (target, now) => {
    const W = width * ratio, H = height * ratio;
    target.imageSmoothingEnabled = true; target.imageSmoothingQuality = 'high';
    target.drawImage(field, 0, 0, W, H);
    const intro = reduce ? INTRO_LENGTH + 1 : introStart ? now - introStart : -1;
    if (intro < 0) return;
    const size = Math.round(Math.max(64, Math.min(168, Math.min(width, height) * .2)) * ratio);
    target.save();
    target.font = `800 ${size}px ${FONT}`; target.letterSpacing = `${-.055 * size}px`; target.textBaseline = 'alphabetic';
    const word = target.measureText('hora'); const total = target.measureText('hora.').width;
    const x = (W - total) / 2; const y = H / 2 + (word.actualBoundingBoxAscent - word.actualBoundingBoxDescent) / 2;
    target.fillStyle = palette.text;
    // Letters are clipped at the baseline, so they appear to rise out of a line.
    target.save(); target.beginPath(); target.rect(0, 0, W, y + size * .04); target.clip();
    for (let index = 0; index < 4; index++) {
      const progress = clamp01((intro - index * LETTER_STAGGER) / LETTER_DURATION); if (!progress) continue;
      const eased = easeOut(progress);
      target.globalAlpha = Math.min(1, progress * 2.2);
      target.fillText('hora'[index], x + target.measureText('hora'.slice(0, index)).width, y + (1 - eased) * size * .92);
    }
    target.restore();
    const dotProgress = clamp01((intro - DOT_DELAY) / DOT_DURATION);
    if (dotProgress > 0) {
      const dot = target.measureText('.'); const scale = Math.max(0, easeOutBack(dotProgress));
      const cx = x + word.width + (dot.actualBoundingBoxRight - dot.actualBoundingBoxLeft) / 2; const cy = y - dot.actualBoundingBoxAscent / 2;
      const settled = intro - INTRO_LENGTH; const pulse = settled > 0 && !reduce ? .78 + .22 * (.5 + .5 * Math.cos(settled / 420)) : 1;
      target.globalAlpha = Math.min(1, dotProgress * 3) * pulse; target.fillStyle = palette.dot;
      target.translate(cx, cy); target.scale(scale, scale); target.translate(-cx, -cy);
      target.fillText('.', x + word.width, y);
    }
    target.restore();
  };

  let state = 'showing', readyAt = 0, leaveStart = 0, grid = null;
  const beginLeave = now => {
    state = 'leaving'; leaveStart = now; root.dataset.splash = 'leaving'; host.style.background = 'transparent';
    if (reduce) { host.style.transition = 'opacity .3s ease'; host.style.opacity = '0'; setTimeout(finish, 320); state = 'fading'; }
  };
  const leave = (now, time) => {
    const t = now - leaveStart, W = canvas.width, H = canvas.height;
    drawField(time); paint(sceneCtx, now);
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
      drawField(time); ctx.clearRect(0, 0, canvas.width, canvas.height); paint(ctx, now);
      // Leave once the app is ready and the wordmark has finished (and been seen for a moment).
      if (readyAt && (introStart || reduce) && now >= Math.max(readyAt, (introStart || started) + MIN_VISIBLE)) beginLeave(now);
    } else if (state === 'leaving') leave(now, time);
    if (!finished && state !== 'fading') frame = requestAnimationFrame(tick);
  };
  root.dataset.splash = 'showing';
  drawField(0); paint(ctx, started);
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
