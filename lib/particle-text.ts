/**
 * Particle typography (Three.js).
 *
 * One shared pool of glowing particles lives on a fixed full-screen WebGL
 * canvas. Free particles drift through a slow flow field across the whole
 * viewport. When a registered piece of text scrolls into view, free particles
 * from all over the screen are assigned a target point inside its letters and
 * are pulled there by a spring attraction force with a swirl component and
 * velocity damping. Once they settle they lock to the text, so the word is
 * literally made of particles. Once nearly every particle has landed, a quick
 * wave turns them from the cool ambient colours into the element's own CSS
 * text colour, and the real DOM text fades in underneath so the word reads
 * crisply; the particles then dim to a faint shimmer on top of it. When the
 * text leaves the screen, or its content changes, the DOM text hides again and
 * its particles are thrown outwards and rejoin the field, ready to build the
 * next word.
 *
 * Rendering is on the GPU (THREE.Points + additive-blended shader); the
 * physics integration runs on the CPU, which is cheap at this particle count.
 */

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  OrthographicCamera,
  Points,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from "three";

type Entry = {
  id: number;
  el: HTMLElement;
  visible: boolean;
  held: boolean;
  gen: number; // bumped on every release; a stale assembly checks it and bails
  count: number;
  size: number;
  pending: number; // timer for a delayed (re)assembly
  left: number;
  top: number;
  w: number; // width when the letters were sampled, for the colour wave
  arrived: number; // particles that have locked onto their target
  age: number; // simulated seconds since assembly (slows down with the physics when frames drop)
  formedAt: number; // when the word was complete (s); 0 while forming
  revealed: boolean; // the DOM text is showing under the particles
};

const ATTRACT = 95; // spring strength pulling a particle to its target
const DAMPING = 17; // velocity damping per second while travelling (just under critical; SWIRL must stay below DAMPING/sqrt(ATTRACT))
const SWIRL = 0.7; // sideways force far from the target, makes paths curve instead of fly straight
const STEP = 1 / 90; // fixed physics sub-step, so motion is the same at any frame rate
const SWEEP = 0.35; // seconds the colour wave takes to cross a word
const TINT_TIME = 0.3; // seconds for one particle to change colour
const COLORS = [
  [0.31, 0.89, 1.0], // cyan
  [0.23, 0.51, 0.96], // blue
  [0.92, 0.97, 1.0], // white
];

let ready = false;
let failed = false;
let N = 0;
let W = 0;
let H = 0;
let renderer: WebGLRenderer | null = null;
let scene: Scene;
let camera: OrthographicCamera;
let material: ShaderMaterial;
let geometry: BufferGeometry;
let io: IntersectionObserver | null = null;

// Particle state (structure of arrays).
let pos: Float32Array; // x, y, 0
let vx: Float32Array;
let vy: Float32Array;
let ox: Float32Array; // target offset inside the owning element
let oy: Float32Array;
let owner: Int16Array; // entry id, or -1 when free
let locked: Uint8Array;
let wake: Float32Array; // time (s) at which an assigned particle starts moving
let mix: Float32Array; // 0 = ambient look, 1 = text look (also the GPU attribute)
let tint: Float32Array; // 0 = ambient colour, 1 = the word's colour
let fade: Float32Array; // 1 = dimmed, because the real text is showing underneath
let goal: Float32Array; // r, g, b of the word the particle belongs to
let aSize: Float32Array;
let seed: Float32Array;

const entries = new Map<HTMLElement, Entry>();
const byId: (Entry | undefined)[] = [];
let nextId = 0;
let lastT = 0;
let raf = 0;

export function registerParticleText(el: HTMLElement): () => void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    el.dataset.emb = "shown";
    return () => {};
  }
  setup();
  if (failed) {
    el.dataset.emb = "shown";
    return () => {};
  }
  let entry = entries.get(el);
  if (!entry) {
    entry = {
      id: nextId++,
      el,
      visible: false,
      held: false,
      gen: 0,
      count: 0,
      size: 2,
      pending: 0,
      left: 0,
      top: 0,
      w: 1,
      arrived: 0,
      age: 0,
      formedAt: 0,
      revealed: false,
    };
    entries.set(el, entry);
    byId[entry.id] = entry;
  }
  el.dataset.emb = "armed";
  io!.observe(el);
  const e = entry;
  return () => {
    io?.unobserve(el);
    window.clearTimeout(e.pending);
    release(e, false);
    entries.delete(el);
    byId[e.id] = undefined;
  };
}

/** Call after an element's text changed: its particles scatter, then build the new word. */
export function refreshParticleText(el: HTMLElement) {
  const e = entries.get(el);
  if (!e) return;
  release(e, true);
  window.clearTimeout(e.pending);
  if (e.visible) e.pending = window.setTimeout(() => void assemble(e), 260);
}

// ---------- setup ----------

function setup() {
  if (ready || failed) return;
  (window as unknown as { __emb?: boolean }).__emb = true;
  try {
    const canvas = document.createElement("canvas");
    canvas.className = "emb-layer";
    canvas.setAttribute("aria-hidden", "true");
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: "high-performance" });
    document.body.appendChild(canvas);
  } catch {
    failed = true;
    return;
  }
  ready = true;
  W = window.innerWidth;
  H = window.innerHeight;
  N = W < 700 ? 4500 : 10000;

  pos = new Float32Array(N * 3);
  vx = new Float32Array(N);
  vy = new Float32Array(N);
  ox = new Float32Array(N);
  oy = new Float32Array(N);
  owner = new Int16Array(N).fill(-1);
  locked = new Uint8Array(N);
  wake = new Float32Array(N);
  mix = new Float32Array(N);
  tint = new Float32Array(N);
  fade = new Float32Array(N);
  goal = new Float32Array(N * 3);
  aSize = new Float32Array(N);
  seed = new Float32Array(N);
  const color = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = Math.random() * W;
    pos[i * 3 + 1] = Math.random() * H;
    seed[i] = Math.random();
    const r = Math.random();
    const c = COLORS[r < 0.45 ? 0 : r < 0.8 ? 1 : 2];
    color.set(c, i * 3);
  }

  geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(pos, 3));
  geometry.setAttribute("aColor", new BufferAttribute(color, 3));
  geometry.setAttribute("aSize", new BufferAttribute(aSize, 1));
  geometry.setAttribute("aMix", new BufferAttribute(mix, 1));
  geometry.setAttribute("aSeed", new BufferAttribute(seed, 1));
  geometry.setAttribute("aTint", new BufferAttribute(tint, 1));
  geometry.setAttribute("aFade", new BufferAttribute(fade, 1));
  geometry.setAttribute("aGoal", new BufferAttribute(goal, 3));

  material = new ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uPixelRatio: { value: 1 }, uTime: { value: 0 } },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aMix;
      attribute float aSeed;
      attribute float aTint;
      attribute float aFade;
      attribute vec3 aGoal;
      uniform float uPixelRatio;
      uniform float uTime;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        // Colour morphs from the ambient palette to the word's colour, brightening briefly mid-way.
        float g = aTint * aTint * (3.0 - 2.0 * aTint);
        vColor = mix(aColor, aGoal, g) + 4.0 * g * (1.0 - g) * 0.35;
        // Free particles twinkle faintly; particles that form a word glow steadily,
        // then dim to a shimmer once the real text shows underneath them.
        float twinkle = 0.75 + 0.25 * sin(uTime * 1.7 + aSeed * 40.0);
        vAlpha = mix((0.16 + aSeed * 0.22) * twinkle, 0.95, aMix) * (1.0 - 0.72 * aFade);
        gl_PointSize = aSize * uPixelRatio;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float core = smoothstep(0.55, 0.0, d);          // bright centre
        float halo = pow(max(0.0, 1.0 - d), 2.0) * 0.45; // soft glow
        gl_FragColor = vec4(vColor, vAlpha * (core + halo));
      }`,
  });

  const points = new Points(geometry, material);
  points.frustumCulled = false;
  scene = new Scene();
  scene.add(points);
  camera = new OrthographicCamera(0, W, 0, H, -1, 1); // pixel coordinates, y down
  resize();

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    resize();
    window.clearTimeout(resizeTimer);
    // Letters reflow on resize: rebuild every word that is on screen.
    resizeTimer = window.setTimeout(() => entries.forEach((e) => e.held && refreshParticleText(e.el)), 200);
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) start();
  });

  io = new IntersectionObserver(onIntersect, { threshold: [0, 0.3] });
  start();
}

function resize() {
  if (!renderer) return;
  W = window.innerWidth;
  H = window.innerHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H, false);
  material.uniforms.uPixelRatio.value = dpr;
  camera.right = W;
  camera.bottom = H;
  camera.updateProjectionMatrix();
}

function onIntersect(list: IntersectionObserverEntry[]) {
  for (const item of list) {
    const e = entries.get(item.target as HTMLElement);
    if (!e) continue;
    if (item.isIntersecting && item.intersectionRatio >= 0.3) {
      e.visible = true;
      if (!e.held) void assemble(e);
    } else if (!item.isIntersecting) {
      e.visible = false;
      window.clearTimeout(e.pending);
      release(e, true);
    }
  }
}

// ---------- building and releasing words ----------

async function assemble(e: Entry) {
  if (e.held) return;
  e.held = true; // claim now so a second trigger doesn't double-assign
  const gen = e.gen;
  try {
    await document.fonts.ready;
  } catch {
    /* ignore */
  }
  if (gen !== e.gen) return; // released (and maybe re-claimed) while waiting for fonts
  if (!e.visible || !entries.has(e.el)) {
    e.held = false;
    return;
  }
  const box = e.el.getBoundingClientRect();
  if (box.width < 4 || box.height < 4 || !e.el.textContent?.trim()) {
    e.held = false;
    return;
  }
  const style = getComputedStyle(e.el);
  const fs = parseFloat(style.fontSize) || 24;
  const rgb = parseColor(style.color);
  const img = rasterize(e.el, box);

  // Dense sampling, loosened until the word fits its share of the pool.
  const budget = Math.floor(N * (fs >= 40 ? 0.55 : 0.28));
  let step = fs >= 40 ? 2 : 1.5;
  let targets = scan(img, step);
  while (targets.length / 2 > budget && step < 24) targets = scan(img, (step += 0.5));
  let need = targets.length / 2;
  if (!need) {
    e.held = false;
    return;
  }
  shuffle(targets);

  const now = performance.now() / 1000;
  e.left = box.left;
  e.top = box.top;
  e.size = Math.max(3, step * 2.4);
  e.count = 0;
  e.w = box.width;
  e.arrived = 0;
  e.age = 0;
  e.formedAt = 0;
  e.revealed = false;
  // Take free particles starting from a random index: they are spread over the whole screen.
  let i = Math.floor(Math.random() * N);
  for (let scanned = 0; scanned < N && need > 0; scanned++, i = (i + 1) % N) {
    if (owner[i] !== -1) continue;
    const t = e.count * 2;
    owner[i] = e.id;
    locked[i] = 0;
    ox[i] = targets[t];
    oy[i] = targets[t + 1];
    // Letters fill left to right, with a little randomness.
    wake[i] = now + (ox[i] / box.width) * 0.25 + Math.random() * 0.15;
    goal.set(rgb, i * 3);
    e.count++;
    need--;
  }
  geometry.attributes.aGoal.needsUpdate = true;
  e.el.dataset.emb = "held";
}

function release(e: Entry, burst: boolean) {
  e.gen++;
  if (!e.held && !e.count) return;
  e.held = false;
  e.count = 0;
  e.arrived = 0;
  e.formedAt = 0;
  e.revealed = false;
  if (!ready) return;
  const cx = e.left + e.el.offsetWidth / 2;
  const cy = e.top + e.el.offsetHeight / 2;
  for (let i = 0; i < N; i++) {
    if (owner[i] !== e.id) continue;
    owner[i] = -1;
    locked[i] = 0;
    if (burst) {
      // Thrown outwards from the word's centre, with spread.
      const dx = pos[i * 3] - cx;
      const dy = pos[i * 3 + 1] - cy;
      const a = Math.atan2(dy, dx) + (Math.random() - 0.5) * 1.4;
      const s = 160 + Math.random() * 420;
      vx[i] = Math.cos(a) * s;
      vy[i] = Math.sin(a) * s;
    }
  }
  if (e.el.dataset.emb === "held" || e.el.dataset.emb === "formed") e.el.dataset.emb = "armed";
}

// ---------- physics + render loop ----------

function start() {
  if (raf || !ready) return;
  lastT = 0;
  raf = requestAnimationFrame(frame);
}

function frame(ms: number) {
  raf = 0;
  if (!renderer || document.hidden) return;
  const t = ms / 1000;
  const dt = lastT ? Math.min(0.1, t - lastT) : 0.016;
  lastT = t;
  const steps = Math.max(1, Math.ceil(dt / STEP));
  const h = dt / steps;

  // Where each held word is right now (it moves as the page scrolls).
  for (const e of entries.values()) {
    if (!e.held) continue;
    const b = e.el.getBoundingClientRect();
    e.left = b.left;
    e.top = b.top;
    e.age += dt;
  }

  const damp = Math.exp(-DAMPING * h);
  const drift = Math.exp(-1.6 * dt);
  const ease = 1 - Math.exp(-7 * dt);

  for (let i = 0; i < N; i++) {
    const k = i * 3;
    let x = pos[k];
    let y = pos[k + 1];
    const e = owner[i] >= 0 ? byId[owner[i]] : undefined;
    let textLook = 0;
    let size = 2.4 + seed[i] * 1.8;

    if (e && t >= wake[i]) {
      const tx = e.left + ox[i];
      const ty = e.top + oy[i];
      size = e.size;
      if (locked[i]) {
        x = tx;
        y = ty;
        textLook = 1;
      } else {
        let dist = 0;
        const dir = seed[i] < 0.5 ? 1 : -1;
        for (let n = 0; n < steps; n++) {
          const dx = tx - x;
          const dy = ty - y;
          dist = Math.hypot(dx, dy);
          // Attraction (spring) plus a sideways swirl that fades out near the target.
          const swirl = SWIRL * Math.max(0, Math.min(1, (dist - 40) / 300)) * dir;
          vx[i] = (vx[i] + ATTRACT * (dx - dy * swirl) * h) * damp;
          vy[i] = (vy[i] + ATTRACT * (dy + dx * swirl) * h) * damp;
          x += vx[i] * h;
          y += vy[i] * h;
        }
        textLook = 1 - Math.min(1, dist / 220);
        if (dist < 1.5 && Math.abs(vx[i]) + Math.abs(vy[i]) < 40) {
          locked[i] = 1;
          e.arrived++;
          vx[i] = vy[i] = 0;
          x = tx;
          y = ty;
        }
      }
    } else {
      // Free: slow flow field, wrapping at the screen edges.
      const a = Math.sin(x * 0.0035 + t * 0.18 + seed[i] * 6.28) + Math.cos(y * 0.0042 - t * 0.14) * 1.7;
      vx[i] = (vx[i] + Math.cos(a) * 26 * dt) * drift;
      vy[i] = (vy[i] + Math.sin(a) * 26 * dt) * drift;
      x += vx[i] * dt;
      y += vy[i] * dt;
      if (x < -20) x += W + 40;
      else if (x > W + 20) x -= W + 40;
      if (y < -20) y += H + 40;
      else if (y > H + 20) y -= H + 40;
    }

    // Colour: once the word is complete, a wave crosses it left to right and turns
    // each particle the word's colour. Particles that leave a word slowly cool back.
    if (e && e.formedAt) {
      const u = (t - e.formedAt - (ox[i] / e.w) * SWEEP - seed[i] * 0.05) / TINT_TIME;
      if (u > tint[i]) tint[i] = Math.min(1, u);
    } else if (tint[i] > 0) {
      tint[i] = Math.max(0, tint[i] - dt * (e ? 2 : 0.5));
    }
    fade[i] += ((e && e.revealed && locked[i] ? 1 : 0) - fade[i]) * ease;

    pos[k] = x;
    pos[k + 1] = y;
    mix[i] += (textLook - mix[i]) * ease;
    aSize[i] = size * (0.8 + 0.2 * mix[i]);
  }

  // A word is complete once nearly all its particles have landed; shortly after the
  // colour wave has crossed it, the real text fades in underneath for crisp reading.
  for (const e of entries.values()) {
    if (!e.held || !e.count) continue;
    if (!e.formedAt) {
      if (e.arrived >= e.count * 0.9 || e.age > 3) e.formedAt = t;
    } else if (!e.revealed && t > e.formedAt + SWEEP + TINT_TIME * 0.6) {
      e.revealed = true;
      e.el.dataset.emb = "formed";
    }
  }

  geometry.attributes.position.needsUpdate = true;
  geometry.attributes.aTint.needsUpdate = true;
  geometry.attributes.aFade.needsUpdate = true;
  geometry.attributes.aSize.needsUpdate = true;
  geometry.attributes.aMix.needsUpdate = true;
  material.uniforms.uTime.value = t;
  renderer.render(scene, camera);
  raf = requestAnimationFrame(frame);
}

// ---------- sampling the letters ----------

/** Draws each character of `el` onto a canvas at exactly the spot the browser laid it out. */
function rasterize(el: HTMLElement, box: DOMRect) {
  const pad = 6;
  const w = Math.ceil(box.width) + pad * 2;
  const h = Math.ceil(box.height) + pad * 2;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = "#fff";
  g.textBaseline = "alphabetic";

  const range = document.createRange();
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const parent = node.parentElement;
    if (!parent) continue;
    const ps = getComputedStyle(parent);
    g.font = `${ps.fontStyle} ${ps.fontWeight} ${ps.fontSize} ${ps.fontFamily}`;
    const m = g.measureText("Hg");
    const ascent = m.fontBoundingBoxAscent;
    const descent = m.fontBoundingBoxDescent;
    const upper = ps.textTransform === "uppercase";
    const text = node.data;
    for (let i = 0; i < text.length; i++) {
      if (/\s/.test(text[i])) continue;
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const r = range.getClientRects()[0];
      if (!r) continue;
      const baseline = r.top + (r.height - (ascent + descent)) / 2 + ascent;
      g.fillText(upper ? text[i].toUpperCase() : text[i], r.left - box.left + pad, baseline - box.top + pad);
    }
  }
  return { data: g.getImageData(0, 0, w, h).data, w, h, pad };
}

function scan(img: { data: Uint8ClampedArray; w: number; h: number; pad: number }, step: number) {
  const out: number[] = [];
  for (let y = step / 2; y < img.h; y += step) {
    const yi = Math.floor(y);
    for (let x = step / 2; x < img.w; x += step) {
      if (img.data[(yi * img.w + Math.floor(x)) * 4 + 3] > 90) out.push(x - img.pad, y - img.pad);
    }
  }
  return out;
}

/** Shuffles (x, y) pairs so a partly filled word is thin everywhere instead of cut off. */
function shuffle(pairs: number[]) {
  for (let i = pairs.length / 2 - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = i * 2;
    const b = j * 2;
    const x = pairs[a];
    const y = pairs[a + 1];
    pairs[a] = pairs[b];
    pairs[a + 1] = pairs[b + 1];
    pairs[b] = x;
    pairs[b + 1] = y;
  }
}

/** Parses a computed CSS colour ("rgb(255, 77, 90)" or "color(srgb 1 0.3 0.35)") into [r, g, b] in 0–1. */
function parseColor(css: string): number[] {
  const n = css.match(/[\d.]+/g)?.map(Number);
  if (!n || n.length < 3) return [1, 1, 1];
  const scale = css.startsWith("color(") ? 1 : 255;
  return [n[0] / scale, n[1] / scale, n[2] / scale];
}
