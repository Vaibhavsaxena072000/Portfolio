/**
 * Pixel portrait: the photo sits on a grid of dim, greyscale "pixels".
 * Moving the cursor lights the cells around it — the real photo shows
 * through bright and sharp, and a ring of accent-coloured pixels flickers
 * at the edge and in the fading trail.
 *
 * Framework-free: call createPixelPortrait() and keep the returned cleanup.
 * The photo is only ever drawn (never read back), so it works for images
 * from any origin.
 */

export type PixelPortraitOptions = {
  photo: string;
  /** Cell size in CSS px on desktop (mobile uses ~70% of this). */
  cell?: number;
  /** Reveal radius in CSS px around the cursor. */
  radius?: number;
  /** Fraction of light kept per frame at 60fps; higher = longer trail. */
  decay?: number;
  /** Brightness of the idle greyscale mosaic (0–1). */
  dim?: number;
  /** Where the face is in the photo, as fractions of its width and height. */
  focus?: { x: number; y: number };
  /** Extra zoom on top of "cover" fit, giving room to move the face into place. */
  zoom?: number;
  onPlaceholder?: () => void;
};

type Rect = { x: number; y: number; w: number; h: number };
type Point = { x: number; y: number };

const STRENGTH = 1.3; // >1 so the centre stays fully lit for a beat before fading
const IDLE_MS = 2600; // after this long without input, an automatic light drifts over the face
const INTRO_MS = 1300;

export function createPixelPortrait(
  hero: HTMLElement,
  canvas: HTMLCanvasElement,
  opts: PixelPortraitOptions,
): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const styles = getComputedStyle(hero);
  const accent = parseColor(styles.getPropertyValue("--accent").trim() || "#c8f560");
  const bg = parseColor(styles.getPropertyValue("--bg").trim() || "#0a0b0d");
  const decay = opts.decay ?? 0.95;
  const dimLevel = opts.dim ?? 0.26;
  const focus = opts.focus ?? { x: 0.5, y: 0.3 };
  const zoom = opts.zoom ?? 1;

  let photo: CanvasImageSource | null = null;
  let pw = 0;
  let ph = 0;
  let destroyed = false;

  // Geometry, all in device pixels.
  let W = 0;
  let H = 0;
  let cellD = 14;
  let cols = 0;
  let rows = 0;
  let n = 0;
  let radiusD = 120;
  let rect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  let face: Point = { x: 0, y: 0 }; // where the face landed on screen

  let intensity = new Float32Array(0);
  let noiseA = new Float32Array(0);
  let noiseB = new Float32Array(0);

  let bright: HTMLCanvasElement | null = null; // sharp, full-colour photo with edge fades
  let dimSmall: HTMLCanvasElement | null = null; // one pixel per cell, greyscale and dark
  let gridPattern: CanvasPattern | null = null; // background-coloured gaps between cells
  const mask = document.createElement("canvas"); // one pixel per cell: how much photo shows
  const glow = document.createElement("canvas"); // one pixel per cell: accent highlight
  const maskCtx = mask.getContext("2d")!;
  const glowCtx = glow.getContext("2d")!;
  let maskData: ImageData | null = null;
  let glowData: ImageData | null = null;

  let pointer: Point | null = null;
  let wanderPrev: Point | null = null;
  let lastInputAt = -Infinity;
  let introStart = reduceMotion ? -1 : 0; // 0 = start on the first frame, -1 = done
  let visible = true;
  let running = false;
  let raf = 0;
  let lastT = 0;

  // ---------- setup ----------

  function build() {
    if (!photo || destroyed) return;
    const box = hero.getBoundingClientRect();
    const cw = Math.max(1, Math.round(box.width));
    const ch = Math.max(1, Math.round(box.height));
    // Keep the backing store around 4 megapixels so huge screens stay smooth.
    const dpr = Math.max(0.75, Math.min(2, window.devicePixelRatio || 1, Math.sqrt(4_200_000 / (cw * ch))));
    W = Math.round(cw * dpr);
    H = Math.round(ch * dpr);
    canvas.width = W;
    canvas.height = H;

    const small = cw < 640;
    const cellCss = (opts.cell ?? 14) * (small ? 0.72 : 1);
    cellD = Math.max(4, Math.round(cellCss * dpr));
    const gapD = Math.max(1, Math.round((cellCss >= 12 ? 2 : 1.5) * dpr));
    cols = Math.ceil(W / cellD);
    rows = Math.ceil(H / cellD);
    n = cols * rows;
    radiusD = (opts.radius ?? 80) * (small ? 0.75 : 1) * dpr;

    // Wide screens: photo on the right, text on the left. Narrow: photo on top.
    const wide = cw >= 900 && cw / ch >= 1.1;
    if (wide) {
      const x = Math.round(Math.max(cw * 0.4, cw - ch * 1.1) * dpr);
      rect = { x, y: 0, w: W - x, h: H };
    } else {
      rect = { x: 0, y: 0, w: W, h: Math.round(H * 0.7) };
    }

    pointer = wanderPrev = null; // old points are in the old geometry
    intensity = new Float32Array(n);
    noiseA = new Float32Array(n);
    noiseB = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      noiseA[i] = Math.random();
      noiseB[i] = Math.random();
    }

    bright = buildBright(wide);
    dimSmall = buildDim();
    gridPattern = buildGrid(gapD);

    mask.width = glow.width = cols;
    mask.height = glow.height = rows;
    maskData = maskCtx.createImageData(cols, rows);
    glowData = glowCtx.createImageData(cols, rows);
    const gd = glowData.data;
    for (let j = 0; j < gd.length; j += 4) {
      gd[j] = accent[0];
      gd[j + 1] = accent[1];
      gd[j + 2] = accent[2];
    }

    draw(false);
    start();
  }

  function buildBright(wide: boolean) {
    const c = makeCanvas(W, H);
    const b = c.getContext("2d")!;
    // Cover-fit, then slide the photo so the face sits at a set point in the
    // portrait area, without ever uncovering an edge.
    const s = Math.max(rect.w / pw, rect.h / ph) * zoom;
    const dw = pw * s;
    const dh = ph * s;
    const target = wide ? { x: 0.62, y: 0.4 } : { x: 0.5, y: 0.4 };
    const dx = clamp(rect.x + rect.w * target.x - focus.x * dw, rect.x + rect.w - dw, rect.x);
    const dy = clamp(rect.y + rect.h * target.y - focus.y * dh, rect.y + rect.h - dh, rect.y);
    face = { x: dx + focus.x * dw, y: dy + focus.y * dh };

    b.save();
    b.beginPath();
    b.rect(rect.x, rect.y, rect.w, rect.h);
    b.clip();
    if ("filter" in b) b.filter = "brightness(1.08) contrast(1.06) saturate(1.05)";
    b.drawImage(photo!, dx, dy, dw, dh);
    b.restore();

    // Feather the photo into the background so it has no hard box edge.
    b.globalCompositeOperation = "destination-in";
    if (wide) {
      const gx = b.createLinearGradient(rect.x, 0, rect.x + rect.w * 0.4, 0);
      gx.addColorStop(0, "rgba(0,0,0,0)");
      gx.addColorStop(0.5, "rgba(0,0,0,0.35)");
      gx.addColorStop(1, "rgba(0,0,0,1)");
      b.fillStyle = gx;
      b.fillRect(0, 0, W, H);
    }
    const from = wide ? 0.8 : 0.5;
    const gy = b.createLinearGradient(0, rect.y + rect.h * from, 0, rect.y + rect.h);
    gy.addColorStop(0, "rgba(0,0,0,1)");
    gy.addColorStop(1, "rgba(0,0,0,0)");
    b.fillStyle = gy;
    b.fillRect(0, 0, W, H);
    b.globalCompositeOperation = "source-over";
    return c;
  }

  function buildDim() {
    // Downsample in two steps so each cell averages its area cleanly.
    const mid = makeCanvas(cols * 4, rows * 4);
    const m = mid.getContext("2d")!;
    m.imageSmoothingQuality = "high";
    const k = 4 / cellD;
    m.drawImage(bright!, 0, 0, W * k, H * k);

    const small = makeCanvas(cols, rows);
    const s = small.getContext("2d")!;
    s.imageSmoothingQuality = "high";
    s.drawImage(mid, 0, 0, cols, rows);
    const alphaRef = makeCanvas(cols, rows);
    alphaRef.getContext("2d")!.drawImage(small, 0, 0);

    // Back with the page colour so feathered edges fade into it (not grey),
    // then greyscale, darken, and restore the original transparency.
    s.globalCompositeOperation = "destination-over";
    s.fillStyle = `rgb(${bg[0]},${bg[1]},${bg[2]})`;
    s.fillRect(0, 0, cols, rows);
    s.globalCompositeOperation = "saturation";
    s.fillStyle = "#808080";
    s.fillRect(0, 0, cols, rows);
    s.globalCompositeOperation = "source-atop";
    s.fillStyle = `rgba(${bg[0]},${bg[1]},${bg[2]},${1 - dimLevel})`;
    s.fillRect(0, 0, cols, rows);
    s.globalCompositeOperation = "destination-in";
    s.drawImage(alphaRef, 0, 0);
    s.globalCompositeOperation = "source-over";
    return small;
  }

  function buildGrid(gapD: number) {
    const tile = makeCanvas(cellD, cellD);
    const t = tile.getContext("2d")!;
    t.fillStyle = `rgb(${bg[0]},${bg[1]},${bg[2]})`;
    t.fillRect(0, 0, cellD, gapD);
    t.fillRect(0, 0, gapD, cellD);
    return ctx!.createPattern(tile, "repeat");
  }

  // ---------- light ----------

  function stamp(px: number, py: number, r: number, strength: number) {
    const c0 = Math.max(0, Math.floor((px - r) / cellD));
    const c1 = Math.min(cols - 1, Math.floor((px + r) / cellD));
    const r0 = Math.max(0, Math.floor((py - r) / cellD));
    const r1 = Math.min(rows - 1, Math.floor((py + r) / cellD));
    const inv = 1 / r;
    for (let row = r0; row <= r1; row++) {
      const dy = ((row + 0.5) * cellD - py) * inv;
      for (let col = c0; col <= c1; col++) {
        const dx = ((col + 0.5) * cellD - px) * inv;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 1) continue;
        const v = strength * (1 - d2);
        const i = row * cols + col;
        if (v > intensity[i]) intensity[i] = v;
      }
    }
  }

  function stroke(from: Point | null, to: Point, r: number, strength: number) {
    if (!from) {
      stamp(to.x, to.y, r, strength);
      return;
    }
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const steps = Math.min(80, Math.max(1, Math.ceil(Math.hypot(dx, dy) / (cellD * 0.75))));
    for (let s = 1; s <= steps; s++) stamp(from.x + (dx * s) / steps, from.y + (dy * s) / steps, r, strength);
  }

  function sweep(p: number) {
    // Intro: a band of light wipes across the portrait from right to left.
    const e = 0.5 - Math.cos(Math.PI * p) / 2;
    const c0 = Math.floor(rect.x / cellD);
    const c1 = Math.ceil((rect.x + rect.w) / cellD);
    const band = c1 + 2 - (c1 - c0 + 10) * e;
    const rTop = Math.max(0, Math.floor(rect.y / cellD));
    const rBot = Math.min(rows - 1, Math.ceil((rect.y + rect.h) / cellD));
    for (let c = Math.floor(band) - 5; c <= Math.ceil(band) + 1; c++) {
      if (c < 0 || c >= cols) continue;
      const v = 1.15 * (1 - Math.abs(c - band) / 6);
      if (v <= 0) continue;
      for (let r = rTop; r <= rBot; r++) {
        const i = r * cols + c;
        const vv = v * (0.55 + 0.45 * noiseB[i]);
        if (vv > intensity[i]) intensity[i] = vv;
      }
    }
  }

  function wander(t: number) {
    // Idle: a soft light drifts around where a face usually is.
    const s = t * 0.00042;
    const p = {
      x: face.x + Math.sin(s * 1.3) * rect.w * 0.16 + Math.sin(s * 3.1) * rect.w * 0.04,
      y: face.y + Math.sin(s * 1.9 + 1.2) * rect.h * 0.14,
    };
    stroke(wanderPrev, p, radiusD * 0.85, 1.1);
    wanderPrev = p;
  }

  function updateMasks(k: number) {
    const md = maskData!.data;
    const gd = glowData!.data;
    let any = false;
    for (let i = 0, j = 3; i < n; i++, j += 4) {
      let v = intensity[i];
      if (v !== 0) {
        v *= k;
        if (v < 0.01) v = 0;
        intensity[i] = v;
      }
      if (v === 0) {
        md[j] = 0;
        gd[j] = 0;
        continue;
      }
      any = true;
      // How much photo shows: dithered per cell and stepped, so edges stay pixelated.
      let a = (v - 0.25 * noiseA[i]) / 0.5;
      a = a <= 0 ? 0 : a >= 1 ? 1 : Math.round(a * 4) / 4;
      md[j] = a * 255;
      // Accent highlight: strongest where light is fading, i.e. the edge and the trail.
      const band = 1 - Math.abs(v - 0.3) / 0.24;
      gd[j] = band > 0 ? band * (0.25 + 0.75 * noiseB[i]) * 170 : 0;
    }
    return any;
  }

  // ---------- render ----------

  function draw(active: boolean) {
    if (!bright || !dimSmall || !gridPattern) return;
    const c = ctx!;
    const gw = cols * cellD;
    const gh = rows * cellD;
    c.globalCompositeOperation = "source-over";
    c.clearRect(0, 0, W, H);
    c.imageSmoothingEnabled = false;

    if (active) {
      maskCtx.putImageData(maskData!, 0, 0);
      glowCtx.putImageData(glowData!, 0, 0);
      c.drawImage(bright, 0, 0);
      c.globalCompositeOperation = "destination-in";
      c.drawImage(mask, 0, 0, gw, gh);
    }
    // Everything below goes *behind* the revealed photo.
    c.globalCompositeOperation = "destination-over";
    c.drawImage(dimSmall, 0, 0, gw, gh);
    c.fillStyle = "rgba(255,255,255,0.035)";
    c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = "source-over";

    if (active) c.drawImage(glow, 0, 0, gw, gh);
    c.fillStyle = gridPattern;
    c.fillRect(0, 0, W, H);
  }

  function frame(t: number) {
    raf = 0;
    if (destroyed || !bright || !visible) {
      running = false;
      return;
    }
    const dt = lastT ? Math.min(4, (t - lastT) / 16.667) : 1;
    lastT = t;

    let animating = false;
    if (introStart === 0) introStart = t;
    if (introStart > 0) {
      const p = (t - introStart) / INTRO_MS;
      if (p >= 1) introStart = -1;
      else {
        sweep(p);
        animating = true;
      }
    }
    if (!reduceMotion && introStart < 0 && t - lastInputAt > IDLE_MS) {
      wander(t);
      animating = true;
    } else {
      wanderPrev = null;
      // Keep ticking through the idle wait so the wander light can take over.
      if (!reduceMotion) animating = true;
    }

    const active = updateMasks(Math.pow(decay, dt));
    draw(active);

    if (active || animating) raf = requestAnimationFrame(frame);
    else {
      running = false;
      lastT = 0;
    }
  }

  function start() {
    if (running || destroyed || !bright || !visible) return;
    running = true;
    lastT = 0;
    raf = requestAnimationFrame(frame);
  }

  // ---------- input ----------

  function feed(clientX: number, clientY: number) {
    if (!bright) return;
    const b = canvas.getBoundingClientRect();
    const p = { x: (clientX - b.left) * (W / b.width), y: (clientY - b.top) * (H / b.height) };
    stroke(pointer, p, radiusD, STRENGTH);
    pointer = p;
    lastInputAt = performance.now();
    if (introStart > 0) introStart = -1; // the visitor took over; stop the intro wipe
    start();
  }

  function release() {
    pointer = null;
  }

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType !== "touch") feed(e.clientX, e.clientY);
  };
  const onTouch = (e: TouchEvent) => {
    const t = e.touches[0];
    if (t) feed(t.clientX, t.clientY);
  };

  hero.addEventListener("pointermove", onPointerMove);
  hero.addEventListener("pointerleave", release);
  hero.addEventListener("touchstart", onTouch, { passive: true });
  hero.addEventListener("touchmove", onTouch, { passive: true });
  hero.addEventListener("touchend", release);

  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) start();
  });
  io.observe(hero);

  let resizeTimer = 0;
  let lastSize = "";
  const ro = new ResizeObserver(([entry]) => {
    const size = `${Math.round(entry.contentRect.width)}x${Math.round(entry.contentRect.height)}`;
    const first = !lastSize;
    if (size === lastSize) return;
    lastSize = size;
    if (first) return; // the photo's onload/onerror does the first build
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(build, 120);
  });
  ro.observe(hero);

  // ---------- photo ----------

  const img = new Image();
  img.decoding = "async";
  img.onload = () => {
    if (destroyed) return;
    photo = img;
    pw = img.naturalWidth;
    ph = img.naturalHeight;
    build();
  };
  img.onerror = () => {
    if (destroyed) return;
    const c = placeholderPortrait();
    photo = c;
    pw = c.width;
    ph = c.height;
    opts.onPlaceholder?.();
    build();
  };
  img.src = opts.photo;

  return () => {
    destroyed = true;
    if (raf) cancelAnimationFrame(raf);
    window.clearTimeout(resizeTimer);
    io.disconnect();
    ro.disconnect();
    img.onload = img.onerror = null;
    hero.removeEventListener("pointermove", onPointerMove);
    hero.removeEventListener("pointerleave", release);
    hero.removeEventListener("touchstart", onTouch);
    hero.removeEventListener("touchmove", onTouch);
    hero.removeEventListener("touchend", release);
  };
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function parseColor(color: string): [number, number, number] {
  const c = document.createElement("canvas").getContext("2d")!;
  c.fillStyle = "#000";
  c.fillStyle = color;
  const v = String(c.fillStyle);
  if (v.startsWith("#")) return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)) as [number, number, number];
  const m = v.match(/[\d.]+/g);
  return m ? [Number(m[0]), Number(m[1]), Number(m[2])] : [0, 0, 0];
}

/** Stand-in figure shown until public/me.jpg exists. */
function placeholderPortrait() {
  const c = makeCanvas(900, 1000);
  const g = c.getContext("2d")!;
  const back = g.createRadialGradient(450, 360, 40, 450, 460, 720);
  back.addColorStop(0, "#41505f");
  back.addColorStop(1, "#0e1116");
  g.fillStyle = back;
  g.fillRect(0, 0, 900, 1000);

  // Shoulders
  const shirt = g.createLinearGradient(0, 700, 0, 1000);
  shirt.addColorStop(0, "#3b7d83");
  shirt.addColorStop(1, "#173335");
  g.fillStyle = shirt;
  g.beginPath();
  g.moveTo(40, 1000);
  g.bezierCurveTo(60, 820, 190, 735, 340, 715);
  g.lineTo(560, 715);
  g.bezierCurveTo(710, 735, 840, 820, 860, 1000);
  g.closePath();
  g.fill();

  // Neck
  g.fillStyle = "#a9785d";
  g.fillRect(392, 540, 116, 190);

  // Hair, then face on top so the hair frames it
  g.fillStyle = "#1d1a19";
  g.beginPath();
  g.ellipse(450, 345, 172, 182, 0, 0, Math.PI * 2);
  g.fill();

  const skin = g.createRadialGradient(415, 380, 30, 450, 430, 240);
  skin.addColorStop(0, "#efc3a0");
  skin.addColorStop(1, "#a36f55");
  g.fillStyle = skin;
  g.beginPath();
  g.ellipse(300, 420, 26, 44, 0, 0, Math.PI * 2);
  g.ellipse(600, 420, 26, 44, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(450, 425, 148, 172, 0, 0, Math.PI * 2);
  g.fill();
  return c;
}
