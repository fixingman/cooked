"use client";
// The homepage highlight row: photos that smear into the screen edges (WebGL2).
// Adapted from a third-party "smear carousel". Vertical wheel / swipe scrolls the page, tapping the
// middle card opens it. Frames are only drawn while something moves and the row is on screen.

import { useEffect, useRef, useState } from "react";

/* WebGL helpers. Pictures use screen orientation throughout: uv (0, 0) is the top left of the photo. */

export type GL = WebGL2RenderingContext;

export type Program = {
  program: WebGLProgram;
  /** Looks up a uniform once and remembers it. */
  u: (name: string) => WebGLUniformLocation | null;
};

export type Photo = { tex: WebGLTexture; w: number; h: number; ready: boolean; img: HTMLImageElement };

/** A WebGL2 context, or null where there's none (very old browsers, blocked GPUs). */
export function getGL(canvas: HTMLCanvasElement): GL | null {
  return canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "high-performance" });
}

export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function compile(gl: GL, vertex: string, fragment: string): Program {
  const shader = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(s));
    return s;
  };
  const program = gl.createProgram()!;
  gl.attachShader(program, shader(gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) console.error(gl.getProgramInfoLog(program));
  const cache = new Map<string, WebGLUniformLocation | null>();
  return {
    program,
    u: (name) => {
      if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name));
      return cache.get(name)!;
    },
  };
}

/** A unit plane (0 to 1 on both axes) cut into columns and rows, as triangles, so the vertex shader can bend it. */
export function planeVertices(columns = 1, rows = columns) {
  const out: number[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const [x0, y0, x1, y1] = [x / columns, y / rows, (x + 1) / columns, (y + 1) / rows];
      out.push(x0, y0, x1, y0, x0, y1, x0, y1, x1, y0, x1, y1);
    }
  }
  return new Float32Array(out);
}

/** A photo as a texture: black until it loads, then calls `onReady`. */
export function loadPhoto(gl: GL, src: string, onReady: () => void, onError: () => void): Photo {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  const photo: Photo = { tex, w: 1, h: 1, ready: false, img: new Image() };
  photo.img.crossOrigin = "anonymous";
  photo.img.decoding = "async";
  // Decoded off the main thread first, so the upload doesn't stall a frame.
  photo.img.onload = async () => {
    await photo.img.decode().catch(() => {});
    if (gl.isContextLost() || !photo.img.onload) return;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo.img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    Object.assign(photo, { w: photo.img.naturalWidth, h: photo.img.naturalHeight, ready: true });
    onReady();
  };
  photo.img.onerror = onError;
  photo.img.src = src;
  return photo;
}

export function disposePhoto(gl: GL, photo: Photo) {
  // A photo still loading must not upload into a texture that's gone.
  photo.img.onload = null;
  photo.img.onerror = null;
  gl.deleteTexture(photo.tex);
}

/** Matches the canvas's pixels to its size on screen; true when they changed. */
export function fitCanvas(canvas: HTMLCanvasElement, maxDpr = 2) {
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
  const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width === w && canvas.height === h) return false;
  canvas.width = w;
  canvas.height = h;
  return true;
}

/**
 * Runs `frame` every animation frame while `el` is on screen and the tab is visible. `frame` returns
 * true while something is still moving; once it returns false the loop sleeps until `wake()`.
 */
export function frameLoop(el: Element, frame: (dt: number, now: number) => boolean) {
  let raf = 0;
  let last = 0;
  let onScreen = true;
  const tick = (now: number) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    raf = frame(dt, now) && onScreen && !document.hidden ? requestAnimationFrame(tick) : 0;
    if (!raf) last = 0;
  };
  const wake = () => {
    if (!raf && onScreen && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const io = new IntersectionObserver(([e]) => {
    onScreen = e.isIntersecting;
    wake();
  });
  io.observe(el);
  document.addEventListener("visibilitychange", wake);
  return {
    wake,
    stop: () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", wake);
    },
  };
}

/** Calls `onRestore` when the browser gives back a WebGL context it took away (GPU reset, too many tabs). */
export function watchContext(canvas: HTMLCanvasElement, onRestore: () => void) {
  const lost = (e: Event) => e.preventDefault();
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", onRestore);
  return () => {
    canvas.removeEventListener("webglcontextlost", lost);
    canvas.removeEventListener("webglcontextrestored", onRestore);
  };
}

/** GLSL: frames a picture of size `img` in a box like object-fit: cover. */
export const coverGLSL = `
vec2 cover(vec2 uv, vec2 box, vec2 img) {
  float rb = box.x / box.y;
  float ri = img.x / img.y;
  vec2 s = rb > ri ? vec2(1.0, ri / rb) : vec2(rb / ri, 1.0);
  return (uv - 0.5) * s + 0.5;
}`;

/* ---- smear-carousel ---- */

export type SmearItem = { src: string; alt: string; title?: string; caption?: React.ReactNode };

export type CardRect = { left: number; top: number; width: number; height: number };

export type SmearCarouselProps = {
  items: SmearItem[];
  /** How far the cards smear out into the edges of the screen, 0 to 1. */
  smear?: number;
  /** How far they open up and down as they smear, 0 to 1. */
  flare?: number;
  /** How far the cards beside the middle one sink back, 0 to 1. */
  depth?: number;
  /** Distance between card centres, as a share of a card's width; under 1 tucks the sunk neighbours in. */
  spacing?: number;
  /** Corner radius of a resting card, in CSS pixels. */
  radius?: number;
  className?: string;
  /** The middle card was tapped, or Enter pressed; `rect` is where that card sits on screen. */
  onSelect?: (index: number, rect: CardRect, radius: number) => void;
  /** No WebGL2, or reduced motion: the caller should show something else. */
  onUnsupported: () => void;
  /** A photo couldn't be loaded. */
  onPhotoError: (src: string) => void;
};

const COLUMNS = 72;
const ROWS = 12;

/* Every card is a plane laid on a line across the screen. Past a point on each side, each vertex is
   pushed outward by the cube of how far it is into that zone, so a card's outer edge runs away far
   faster than its inner edge: its last columns of pixels stretch into long streaks. The same zone
   opens the card up and down, like the bell of a horn. */
const vertex = `#version 300 es
in vec2 aPos;
uniform vec2 uView;
uniform vec2 uCard;
uniform float uCenter;
uniform float uScale;
uniform float uStart;
uniform float uPush;
uniform float uFlare;
out vec2 vUv;
out vec2 vLocal;
out float vT;
out float vStretch;
void main() {
  vec2 local = (aPos - 0.5) * uCard * uScale;
  float hw = uView.x * 0.5;
  float nx = (uCenter + local.x) / hw;
  float t = max(0.0, abs(nx) - uStart) / (1.0 - uStart);
  float x = sign(nx) * (abs(nx) + uPush * t * t * t);
  float y = local.y * (1.0 + uFlare * t * t) / (uView.y * 0.5);
  gl_Position = vec4(x, -y, 0.0, 1.0);
  vUv = aPos;
  vLocal = local;
  vT = t;
  // How many screen pixels each pixel of the card now covers, across.
  vStretch = 1.0 + 3.0 * uPush * t * t / (1.0 - uStart);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 vUv;
in vec2 vLocal;
in float vT;
in float vStretch;
uniform sampler2D uImage;
uniform vec2 uImageSize;
uniform vec2 uCard;
uniform float uScale;
uniform float uRadius;
uniform float uPx;
uniform float uSmearBlur;
out vec4 outColor;
${coverGLSL}
void main() {
  vec2 uv = cover(vUv, uCard, uImageSize);
  // Where the card is pulled hardest, blur along the pull so the streaks run smooth.
  float blur = clamp((vStretch - 1.0) * 0.014, 0.0, 0.2) * uSmearBlur;
  // Screen derivatives are only defined outside branches, so the mip level is worked out here.
  vec2 dx = dFdx(uv);
  vec2 dy = dFdy(uv);
  float autoLod = max(0.0, log2(max(length(dx * uImageSize), length(dy * uImageSize))));
  vec3 c;
  if (blur > 0.0006) {
    // Each tap is shifted by a per-pixel random amount and read from a softer mip level, so the
    // taps melt into one streak instead of showing as ridges.
    c = vec3(0.0);
    float total = 0.0;
    float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    float lod = max(autoLod, log2(blur * uImageSize.x / 15.0) - 1.0);
    for (int k = 0; k < 16; k++) {
      float f = (float(k) + jitter) / 15.0 - 0.5;
      float wgt = 1.0 - abs(f);
      c += textureLod(uImage, uv + vec2(f * blur, 0.0), lod).rgb * wgt;
      total += wgt;
    }
    c /= total;
  } else {
    c = textureGrad(uImage, uv, dx, dy).rgb;
  }
  // The streaks run a little richer than the photo.
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 1.0 + 0.4 * min(vT, 1.0));
  // Rounded corners at rest; the edges soften as the card opens out.
  vec2 q = abs(vLocal) - (uCard * uScale * 0.5 - uRadius);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
  float w = 1.0 / uPx + vT * vT * 70.0;
  float a = clamp((0.5 / uPx - d) / w, 0.0, 1.0);
  outColor = vec4(c * a, a);
}`;

const mod = (n: number, m: number) => ((n % m) + m) % m;

type Engine = { step: (dir: number) => void; go: (index: number) => void; middle: () => CardRect };

export function SmearCarousel({ items, smear = 0.35, flare = 0.4, depth = 0, spacing = 1.1, radius = 14, className = "", onSelect, onUnsupported, onPhotoError }: SmearCarouselProps) {
  const select = useRef(onSelect);
  select.current = onSelect;
  const callbacks = useRef({ onUnsupported, onPhotoError });
  callbacks.current = { onUnsupported, onPhotoError };
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<Engine | null>(null);
  const label = useRef<HTMLDivElement>(null);
  const wakeRef = useRef<(() => void) | null>(null);
  const [active, setActive] = useState(0);
  const [restored, setRestored] = useState(0);
  const settings = useRef({ smear, flare, depth, spacing, radius });
  useEffect(() => {
    settings.current = { smear, flare, depth, spacing, radius };
    wakeRef.current?.();
  }, [smear, flare, depth, spacing, radius]);

  useEffect(() => {
    const el = canvas.current;
    const host = box.current;
    if (!el || !host || !items.length) return;
    const gl = getGL(el);
    if (!gl || prefersReducedMotion()) {
      callbacks.current.onUnsupported();
      return;
    }
    const unwatch = watchContext(el, () => setRestored((n) => n + 1));
    const n = items.length;
    setActive(0);
    // The row loops, so it needs enough cards to fill both sides: short lists repeat.
    const slots = n * Math.ceil(9 / n);

    const program = compile(gl, vertex, fragment);
    const plane = planeVertices(COLUMNS, ROWS);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, plane, gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program.program, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    let wake = () => {};
    // Browsers hand a texture to the GPU the first time it's drawn, which can cost a frame mid-throw.
    // Each photo is drawn once into a single pixel as it arrives, so that happens while nothing moves.
    const warm = (photo: Photo) => {
      gl.useProgram(program.program);
      gl.bindVertexArray(vao);
      gl.viewport(0, 0, 1, 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, photo.tex);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
      wake();
    };
    const photos: Photo[] = items.map((it) => {
      const photo = loadPhoto(gl, it.src, () => warm(photo), () => callbacks.current.onPhotoError(it.src));
      return photo;
    });

    // The row's position in cards (fractional while moving), where it's heading, and its speed.
    const row = { pos: 0, target: 0, vel: 0 };
    let drag: { x: number; t: number; moved: number; id: number } | null = null;
    let wheelSnap = 0;
    let view = { w: 1, h: 1, dpr: 1 };
    let shown = 0;

    const measure = () => {
      const cardW = Math.min(view.w * 0.78, view.h * 0.8 * 1.5);
      const cardH = cardW / 1.5;
      // Narrow screens sit closer, so the neighbours peek in and the row reads as swipeable.
      const pitch = cardW * (view.w < 640 ? 1.04 : settings.current.spacing);
      // The smear starts just past the sunk neighbours, so only the cards running out to the edges open up.
      return { cardW, cardH, pitch, start: Math.min(0.85, Math.max(0.3, pitch / (view.w / 2) + 0.1)) };
    };
    // The card's size by its distance from the middle, in cards: the neighbours sink back.
    const sink = (off: number) => 1 - settings.current.depth * 0.55 * Math.exp(-((Math.abs(off) - 1) ** 2) / 0.22);
    const push = () => settings.current.smear * 1.6 + Math.min(1, Math.abs(row.vel) / 7) * 0.7;
    // The same bend as the vertex shader, for finding what's under the pointer.
    const bend = (x: number, start: number) => {
      const nx = x / (view.w / 2);
      const t = Math.max(0, Math.abs(nx) - start) / (1 - start);
      return { x: Math.sign(nx) * (Math.abs(nx) + push() * t ** 3) * (view.w / 2), t };
    };

    const cards = () => {
      const m = measure();
      const list = [];
      for (let k = 0; k < slots; k++) {
        const off = mod(k - row.pos + slots / 2, slots) - slots / 2;
        const center = off * m.pitch;
        if (Math.abs(center) > view.w * 1.2 + m.cardW) continue;
        const s = sink(off);
        const t = Math.max(0, Math.abs(center / (view.w / 2)) - m.start) / (1 - m.start);
        // Further back first: sunk cards under, opened ones on top.
        list.push({ k, off, center, s, near: s + t * t });
      }
      return list.sort((a, b) => a.near - b.near);
    };

    const resize = () => {
      fitCanvas(el);
      view = { w: el.clientWidth, h: el.clientHeight, dpr: el.width / Math.max(1, el.clientWidth) };
      wake();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    const draw = () => {
      const m = measure();
      gl.viewport(0, 0, el.width, el.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(program.program);
      gl.bindVertexArray(vao);
      gl.uniform2f(program.u("uView"), view.w, view.h);
      gl.uniform2f(program.u("uCard"), m.cardW, m.cardH);
      gl.uniform1f(program.u("uStart"), m.start);
      gl.uniform1f(program.u("uPush"), push());
      gl.uniform1f(program.u("uFlare"), settings.current.flare * 3);
      gl.uniform1f(program.u("uRadius"), settings.current.radius);
      gl.uniform1f(program.u("uPx"), view.dpr);
      gl.uniform1f(program.u("uSmearBlur"), 0.6 + settings.current.smear * 0.8);
      gl.uniform1i(program.u("uImage"), 0);
      gl.activeTexture(gl.TEXTURE0);
      for (const c of cards()) {
        const photo = photos[c.k % n];
        if (!photo.ready) continue;
        gl.uniform1f(program.u("uCenter"), c.center);
        gl.uniform1f(program.u("uScale"), c.s);
        gl.uniform2f(program.u("uImageSize"), photo.w, photo.h);
        gl.bindTexture(gl.TEXTURE_2D, photo.tex);
        gl.drawArrays(gl.TRIANGLES, 0, plane.length / 2);
      }
      gl.bindVertexArray(null);
    };

    const frame = (dt: number, now: number) => {
      // Scrolling moves the target; a moment after the wheel stops, it settles on the nearest card.
      if (wheelSnap && now > wheelSnap) {
        row.target = Math.round(row.target);
        wheelSnap = 0;
      }
      if (!drag) {
        // A critically damped spring: quick, no overshoot.
        const k = 38;
        const acc = k * (row.target - row.pos) - 2 * Math.sqrt(k) * row.vel;
        row.vel += acc * dt;
        row.pos += row.vel * dt;
      }
      const settled = !drag && !wheelSnap && Math.abs(row.target - row.pos) < 0.0004 && Math.abs(row.vel) < 0.002;
      if (settled) {
        row.pos = row.target;
        row.vel = 0;
      }
      const index = mod(Math.round(row.pos), slots) % n;
      if (index !== shown) {
        shown = index;
        setActive(index);
      }
      draw();
      // How far the row is from having a card dead centre: 0 at rest, 0.5 halfway to the next.
      const off = row.pos - Math.round(row.pos);
      if (label.current) {
        const t = Math.min(1, Math.abs(off) * 2);
        label.current.style.opacity = String(1 - t * t * (3 - 2 * t));
        label.current.style.transform = `translateX(${-off * measure().pitch * 0.35}px)`;
      }
      return !settled;
    };

    const loop = frameLoop(host, frame);
    wake = loop.wake;
    wakeRef.current = wake;

    engine.current = {
      step: (dir) => {
        row.target = Math.round(row.target) + dir;
        wake();
      },
      middle: () => {
        const box = el.getBoundingClientRect();
        const { cardW, cardH } = measure();
        return { left: box.left + (box.width - cardW) / 2, top: box.top + (box.height - cardH) / 2, width: cardW, height: cardH };
      },
      // The shortest way round to a copy of that item.
      go: (index) => {
        const here = Math.round(row.target);
        let best = Infinity;
        for (let k = 0; k < slots; k++) {
          if (k % n !== index) continue;
          const off = mod(k - here + slots / 2, slots) - slots / 2;
          if (Math.abs(off) < Math.abs(best)) best = off;
        }
        row.target = here + best;
        wake();
      },
    };

    const localX = (e: PointerEvent) => e.clientX - el.getBoundingClientRect().left - view.w / 2;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      // Keeps the drag when the pointer leaves the canvas; a pointer that's already gone just drags without it.
      try {
        el.setPointerCapture(e.pointerId);
      } catch {}
      drag = { x: e.clientX, t: performance.now(), moved: 0, id: e.pointerId };
      row.vel = 0;
      wake();
    };
    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const now = performance.now();
      const dt = Math.max(1, now - drag.t) / 1000;
      const dx = e.clientX - drag.x;
      const d = -dx / measure().pitch;
      row.pos += d;
      row.target = row.pos;
      row.vel = row.vel * 0.5 + (d / dt) * 0.5;
      drag.moved += Math.abs(dx);
      Object.assign(drag, { x: e.clientX, t: now });
      wake();
    };
    const onUp = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      // A cancelled pointer is the page taking over to scroll, never a tap.
      const click = drag.moved < 6 && e.type !== "pointercancel";
      if (performance.now() - drag.t > 90) row.vel = 0;
      drag = null;
      if (click) {
        // The nearest card under the pointer comes to the middle.
        const m = measure();
        const x = localX(e);
        const y = e.clientY - el.getBoundingClientRect().top - view.h / 2;
        const hit = cards()
          .reverse()
          .find((c) => {
            const left = bend(c.center - (m.cardW * c.s) / 2, m.start).x;
            const right = bend(c.center + (m.cardW * c.s) / 2, m.start).x;
            const t = bend(c.center, m.start).t;
            return x >= Math.min(left, right) && x <= Math.max(left, right) && Math.abs(y) <= ((m.cardH * c.s) / 2) * (1 + settings.current.flare * 3 * t * t);
          });
        row.target = Math.round(row.pos) + (hit ? Math.round(hit.off) : 0);
        if (hit && Math.round(hit.off) === 0) select.current?.(hit.k % n, engine.current!.middle(), settings.current.radius);
      } else {
        // A throw carries on for a while, then lands on a card.
        row.target = Math.round(row.pos + row.vel * 0.32);
      }
      wake();
    };
    const onWheel = (e: WheelEvent) => {
      // Only sideways scrolling drives the row, so the page still scrolls vertically over it.
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      const delta = e.deltaX;
      e.preventDefault();
      row.target += (delta * (e.deltaMode === 1 ? 16 : 1)) / measure().pitch;
      wheelSnap = performance.now() + 160;
      wake();
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      loop.stop();
      ro.disconnect();
      unwatch();
      engine.current = null;
      wakeRef.current = null;
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("wheel", onWheel);
      photos.forEach((p) => disposePhoto(gl, p));
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program.program);
    };
  }, [items, restored]);

  const item = items[active] ?? items[0];

  return (
    <div
      ref={box}
      role="region"
      aria-roledescription="carousel"
      aria-label="Picks for you"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target === e.currentTarget && engine.current) select.current?.(active, engine.current.middle(), radius);
        if (e.key === "ArrowRight") engine.current?.step(1);
        if (e.key === "ArrowLeft") engine.current?.step(-1);
      }}
      className={`relative overflow-hidden outline-none select-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-saffron-500/60 ${className}`}
    >
      <canvas ref={canvas} aria-hidden="true" className="block h-[68vw] max-h-[26rem] w-full md:h-[min(52vw,26rem)] cursor-grab touch-pan-y active:cursor-grabbing" />

      <ul className="sr-only">
        {items.map((it, i) => (
          <li key={it.src}>
            <button type="button" tabIndex={-1} onClick={() => engine.current?.go(i)}>
              Show {it.title ?? it.alt}
            </button>
          </li>
        ))}
      </ul>

      {/* Under the middle card: its title, caption and place in the row. */}
      <div className="pointer-events-none flex flex-col items-center px-6 -mt-[min(3.5vw,1.5rem)] text-center">
        <p aria-live="polite" className="sr-only">{`${item.alt}, ${active + 1} of ${items.length}`}</p>
        {/* Driven by the row's position in the frame loop, so it moves and fades with the photos. */}
        <div ref={label} aria-hidden="true" className="flex flex-col items-center will-change-transform">
          <p className="text-xl font-semibold leading-tight md:text-2xl">{item.title ?? item.alt}</p>
          <div className="mt-1.5 flex items-center gap-3">{item.caption}</div>
        </div>
      </div>
    </div>
  );
}

export default SmearCarousel;
