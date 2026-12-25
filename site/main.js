// The page counts how much you move, the way Rave to Save counted a dance floor.
// That one number drives everything that moves here: the bands, the weight of
// the headline, the speed of the brand line and the counter in the corner.
// No dependencies. Without this file the page is still complete.

(() => {
  const root = document.documentElement;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const nl = new Intl.NumberFormat("nl-NL");
  const euro = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" });

  /* ---------- Movement: pixels travelled become steps ---------- */

  const PX_PER_STEP = 24;
  const STEPS_PER_EURO = 1000;

  let travelled = 0; // pixels, pointer and scroll together
  let burst = 0; // pixels since the last frame
  let energy = 0; // 0 to 1, eased
  let steps = 0;

  const pointer = { x: 0.5, y: 0.5, seen: 0, lastX: null, lastY: null };
  let lastScroll = window.scrollY;

  const add = (px) => {
    travelled += px;
    burst += px;
  };

  window.addEventListener(
    "pointermove",
    (e) => {
      if (pointer.lastX !== null) {
        add(Math.hypot(e.clientX - pointer.lastX, e.clientY - pointer.lastY));
      }
      pointer.lastX = e.clientX;
      pointer.lastY = e.clientY;
      pointer.x = e.clientX / window.innerWidth;
      pointer.y = e.clientY / window.innerHeight;
      pointer.seen = 1;
    },
    { passive: true },
  );

  window.addEventListener("pointerleave", () => {
    pointer.lastX = null;
  });

  window.addEventListener(
    "scroll",
    () => {
      const y = window.scrollY;
      add(Math.abs(y - lastScroll));
      lastScroll = y;
    },
    { passive: true },
  );

  const stepEls = document.querySelectorAll("[data-steps]");
  const euroEls = document.querySelectorAll("[data-euro]");
  const meter = document.querySelector("[data-meter]");
  const live = document.querySelector("[data-live]");
  const hint = document.querySelector("[data-hint]");

  if (live) live.hidden = false;
  if (hint) hint.hidden = false;

  const showSteps = () => {
    const now = Math.floor(travelled / PX_PER_STEP);
    if (now === steps) return;
    steps = now;
    const text = nl.format(steps);
    stepEls.forEach((el) => (el.textContent = text));
    const money = euro.format(steps / STEPS_PER_EURO);
    euroEls.forEach((el) => (el.textContent = money));
    if (meter && meter.hidden) meter.hidden = false;
  };

  /* ---------- Entrances ---------- */

  const reveals = document.querySelectorAll("[data-reveal]");
  if ("IntersectionObserver" in window) {
    const seen = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("in");
          seen.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    reveals.forEach((el) => seen.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("in"));
  }

  /* ---------- Statements that fill in word by word ---------- */

  const fills = [...document.querySelectorAll("[data-fill]")].map((el) => {
    const words = el.textContent.trim().split(/\s+/);
    el.textContent = "";
    const spans = words.map((word, i) => {
      const span = document.createElement("span");
      span.className = "w";
      span.textContent = word;
      el.append(span, i < words.length - 1 ? " " : "");
      return span;
    });
    return { el, spans, lit: -1 };
  });

  const fill = () => {
    const vh = window.innerHeight;
    fills.forEach((item) => {
      const box = item.el.getBoundingClientRect();
      if (box.bottom < -vh || box.top > vh * 2) return;
      // Starts as the statement enters the lower part of the screen,
      // done by the time it reaches the middle.
      const progress = (vh * 0.88 - box.top) / (vh * 0.5 + box.height * 0.6);
      const lit = Math.round(Math.min(1, Math.max(0, progress)) * item.spans.length);
      if (lit === item.lit) return;
      item.lit = lit;
      item.spans.forEach((span, i) => span.classList.toggle("on", i < lit));
    });
  };

  /* ---------- The brand line ---------- */

  const marquee = document.querySelector("[data-marquee]");
  let slides = [];
  if (marquee && !calm.matches) {
    const list = marquee.querySelector("ul");
    // Enough copies to cover the widest screens; the extra ones are for the eye only.
    for (let i = 0; i < 2; i += 1) {
      const copy = list.cloneNode(true);
      copy.setAttribute("aria-hidden", "true");
      copy.removeAttribute("aria-label");
      marquee.append(copy);
    }
    marquee.classList.add("run");
    slides = marquee.getAnimations ? marquee.getAnimations({ subtree: true }) : [];
  }

  /* ---------- The bands ---------- */

  const canvas = document.querySelector(".fx");
  const hero = document.querySelector(".hero");
  const contact = document.querySelector(".contact");

  const VERT = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }";
  const FRAG = `
    precision highp float;
    uniform vec2 res;
    uniform float time;
    uniform float energy;
    uniform vec3 mouse; // x, y (0 to 1, y up), presence

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = p * 2.03 + 11.7;
        a *= 0.5;
      }
      return v;
    }

    float band(float y, float centre, float width) {
      float d = (y - centre) / width;
      return exp(-d * d);
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / res;
      float aspect = res.x / res.y;
      float x = uv.x * aspect;

      // Slow, wide noise bends the bands. Stretched along x so they smear sideways.
      float bend = fbm(vec2(x * 0.42 + time * 0.55, uv.y * 1.6 - time * 0.18));
      float fine = fbm(vec2(x * 0.16 - time * 0.4, uv.y * 4.5 + 3.1));
      float amp = 0.16 + 0.2 * energy;
      float y = uv.y + (bend - 0.5) * amp * 2.0 + (fine - 0.5) * amp * 0.7;

      // The bands lean toward the pointer.
      float near = exp(-pow((uv.x - mouse.x) * aspect * 1.7, 2.0)) * mouse.z;
      float pull = (mouse.y - 0.5) * 0.55 * near;

      float b = 0.0;
      b += band(y, 0.50 + pull, 0.150) * 0.80;
      b += band(y, 0.41 + pull * 0.7, 0.030) * 1.00;
      b += band(y, 0.63 + pull * 0.5, 0.018) * 0.70;
      b += band(y, 0.27 + pull * 0.3, 0.010) * 0.45;

      // Sideways streaks inside the light.
      float streak = fbm(vec2(x * 0.3 + time * 1.3, y * 34.0));
      b *= 0.5 + 0.95 * streak;
      b *= 0.8 + 0.75 * energy + 0.25 * near;

      vec3 navy = vec3(0.027, 0.035, 0.110);
      vec3 violet = vec3(0.34, 0.04, 0.46);
      vec3 pink = vec3(1.0, 0.18, 0.604);
      vec3 hot = vec3(1.0, 0.86, 0.93);

      vec3 col = navy;
      col += violet * smoothstep(0.0, 0.55, b) * 0.6;
      col = mix(col, pink, smoothstep(0.22, 1.0, b));
      col = mix(col, hot, smoothstep(1.05, 1.7, b) * 0.85);

      // Grain, so the gradients never band.
      col += (hash(gl_FragCoord.xy + fract(time) * 91.0) - 0.5) * 0.035;

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const startBands = () => {
    if (!canvas || calm.matches) return null;
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) return null;

    const compile = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
    };
    const vert = compile(gl.VERTEX_SHADER, VERT);
    const frag = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vert || !frag) return null;

    const program = gl.createProgram();
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);

    const u = {
      res: gl.getUniformLocation(program, "res"),
      time: gl.getUniformLocation(program, "time"),
      energy: gl.getUniformLocation(program, "energy"),
      mouse: gl.getUniformLocation(program, "mouse"),
    };

    const size = () => {
      // Soft light does not need every pixel; this keeps phones cool.
      const scale = Math.min(window.devicePixelRatio || 1, 1.5) * 0.6;
      const w = Math.max(1, Math.round(canvas.clientWidth * scale));
      const h = Math.max(1, Math.round(canvas.clientHeight * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };
    size();
    window.addEventListener("resize", size);

    return (phase, mx, my, seen) => {
      gl.uniform2f(u.res, canvas.width, canvas.height);
      gl.uniform1f(u.time, phase);
      gl.uniform1f(u.energy, energy);
      gl.uniform3f(u.mouse, mx, 1 - my, seen);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  };

  const draw = startBands();

  // Only draw while a window onto the bands is on screen.
  let windowsOpen = 1;
  if (draw && "IntersectionObserver" in window) {
    const open = new Set([hero]);
    const watch = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) open.add(entry.target);
        else open.delete(entry.target);
      });
      windowsOpen = open.size;
    });
    [hero, contact].forEach((el) => el && watch.observe(el));
  }

  /* ---------- One loop ---------- */

  let phase = Math.random() * 40;
  let last = performance.now();
  let easedX = 0.5;
  let easedY = 0.5;
  let shownEnergy = -1;

  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    // Roughly 2,400 pixels a second counts as flat out.
    const target = Math.min(1, burst / dt / 2400);
    burst = 0;
    energy += (target - energy) * (target > energy ? 0.14 : 0.035);

    showSteps();
    fill();

    if (!calm.matches) {
      const rounded = Math.round(energy * 50) / 50;
      if (rounded !== shownEnergy) {
        shownEnergy = rounded;
        root.style.setProperty("--energy", rounded);
        slides.forEach((slide) => (slide.playbackRate = 1 + rounded * 5));
      }
    }

    if (meter && contact) {
      // Step aside once the contact section fills the screen.
      meter.classList.toggle("away", contact.getBoundingClientRect().top < window.innerHeight * 0.45);
    }

    if (draw && windowsOpen && !document.hidden) {
      phase += dt * (0.1 + energy * 0.55);
      easedX += (pointer.x - easedX) * 0.06;
      easedY += (pointer.y - easedY) * 0.06;
      draw(phase, easedX, easedY, pointer.seen);
    }

    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
})();
