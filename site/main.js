// The page counts how much you move, the way Rave to Save counted a dance floor.
// That one number drives everything that moves here: the bands, the weight of
// the headline, the speed of the brand line and the counter in the corner.
// No dependencies. Without this file the page is still complete.

(() => {
  const root = document.documentElement;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const nl = new Intl.NumberFormat("nl-NL");
  const euro = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" });


  /* ---------- WhatsApp: one place for the number ---------- */
  // Put the number on <html data-whatsapp="316…"> (country code, digits only).
  // While it is empty the buttons keep opening a mail.

  const whatsapp = (root.dataset.whatsapp || "").replace(/\D/g, "");
  if (whatsapp) {
    const fields = "\n\nWat ik wil maken:\nVoor wie:\nWanneer het af moet:";
    const texts = {
      idee: "Hoi Jonas, ik heb een idee." + fields,
      dag: "Hoi Jonas, ik wil beginnen met één dag verkennen." + fields,
      maand: "Hoi Jonas, ik wil mijn website of app elke maand beter maken.\n\nWat het is:\nWie het bouwde:\nWat er beter moet:",
    };
    document.querySelectorAll("a[data-chat]").forEach((a) => {
      a.href = `https://wa.me/${whatsapp}?text=${encodeURIComponent(texts[a.dataset.chat] || texts.idee)}`;
      a.target = "_blank";
      a.rel = "noopener";
    });
  }

  /* ---------- Chat: every contact button opens a window to Jonas ---------- */
  // The window only takes over when the relay answers that it is live.
  // Until then a button keeps its own link, so nothing is sent into nothing.

  const chat = document.getElementById("chat");
  if (chat && typeof chat.showModal === "function") {
    const API = "/api/chat";
    const log = chat.querySelector("[data-chat-log]");
    const input = chat.querySelector("[data-chat-input]");
    const state = chat.querySelector("[data-chat-state]");
    const openers = {
      idee: "Hoi! Wat wil je maken, en voor wie?",
      dag: "Hoi! Vertel in een paar zinnen wat je wilt verkennen, dan plannen we de dag.",
      maand: "Hoi! Om welke website of app gaat het, en wat moet er beter?",
    };

    let id = "";
    try {
      id = localStorage.getItem("chat-id") || "";
      if (!id) {
        id = crypto.randomUUID();
        localStorage.setItem("chat-id", id);
      }
    } catch (error) {
      id = "";
    }

    let live = null; // unknown until the relay has answered
    let last = 0;
    let topic = "";
    let timer = 0;
    let asked = false;
    const seen = new Set();

    const add = (text, who, extra) => {
      const li = document.createElement("li");
      li.className = [who === "visitor" ? "me" : who === "assistent" ? "bot" : "", extra || ""].join(" ").trim();
      li.textContent = text;
      log.append(li);
      log.scrollTop = log.scrollHeight;
      return li;
    };

    const poll = async () => {
      try {
        const res = await fetch(`${API}?id=${id}&after=${last}`);
        const data = await res.json();
        (data.messages || []).forEach((m) => {
          last = Math.max(last, m.at);
          const key = `${m.at}:${m.text}`;
          if (seen.has(key)) return;
          seen.add(key);
          if (m.from !== "visitor" || !log.querySelector(`li.me[data-text="${CSS.escape(m.text)}"]`)) {
            add(m.text, m.from).dataset.text = m.text;
          }
          if (m.from === "jonas") state.textContent = "Jonas heeft geantwoord";
        });
      } catch (error) {
        /* try again on the next round */
      }
    };

    const send = async (text, li) => {
      li.className = "me wait";
      try {
        const res = await fetch(API, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id, text, topic }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error("not sent");
        li.className = "me";
        if (!asked) {
          asked = true;
          // Jonas may be away: ask, in the conversation, where he can reach you.
          setTimeout(() => {
            add("Bezorgd. Ik antwoord hier zodra ik kan. Moet je weg? Zet je nummer of mail erbij, dan kom ik bij je terug.", "jonas").dataset.local = "1";
          }, 900);
        }
      } catch (error) {
        li.className = "me fail";
        li.textContent = `${text}\n\nNiet verzonden. Tik om het opnieuw te proberen.`;
        li.onclick = () => {
          li.onclick = null;
          li.textContent = text;
          send(text, li);
        };
      }
    };

    const submit = () => {
      const text = input.value.trim();
      if (!text) return;
      input.value = "";
      input.style.height = "";
      const li = add(text, "visitor");
      li.dataset.text = text;
      send(text, li);
    };

    const open = (kind) => {
      topic = kind;
      if (!log.children.length) add(openers[kind] || openers.idee, "jonas").dataset.local = "1";
      chat.showModal();
      input.focus();
      poll();
      clearInterval(timer);
      timer = setInterval(poll, 4000);
    };

    chat.addEventListener("close", () => clearInterval(timer));
    chat.addEventListener("click", (event) => {
      if (event.target === chat) chat.close();
    });
    chat.querySelector("[data-chat-close]").addEventListener("click", () => chat.close());
    chat.querySelector("[data-chat-send]").addEventListener("click", submit);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        submit();
      }
    });
    input.addEventListener("input", () => {
      input.style.height = "";
      input.style.height = `${input.scrollHeight}px`;
    });

    const check = id
      ? fetch(`${API}?status`)
          .then((res) => res.json())
          .then((data) => (live = Boolean(data.ok)))
          .catch(() => (live = false))
      : Promise.resolve((live = false));

    document.querySelectorAll("a[data-chat]").forEach((a) => {
      a.addEventListener("click", (event) => {
        if (live !== true) return; // the link's own target takes over
        event.preventDefault();
        open(a.dataset.chat);
      });
    });
    void check;
  }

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
  const bar = document.querySelector("[data-bar]");

  document.querySelectorAll("[data-demo]").forEach((el) => (el.hidden = false));

  const showSteps = () => {
    const now = Math.floor(travelled / PX_PER_STEP);
    if (now === steps) return;
    steps = now;
    const text = nl.format(steps);
    stepEls.forEach((el) => (el.textContent = text));
    const money = euro.format(steps / STEPS_PER_EURO);
    euroEls.forEach((el) => (el.textContent = money));
    if (bar) bar.style.transform = `scaleX(${(steps % STEPS_PER_EURO) / STEPS_PER_EURO})`;
    if (meter && meter.hidden) meter.hidden = false;
    findBySteps();
  };

  /* ---------- Woov: friends moving over a festival site ---------- */

  const woov = (() => {
    const box = document.querySelector('[data-demo="woov"]');
    const canvas = box && box.querySelector("canvas");
    const ctx = canvas && canvas.getContext("2d");
    if (!ctx) return () => {};
    const near = box.querySelector("[data-near]");
    const SITE_WIDTH_M = 300;
    const friends = ["Sam", "Noor", "Daan", "Lotte"].map((name, i) => ({ name, seed: 1.7 + i * 2.31 }));
    const places = [
      { label: "Main", x: 0.06, y: 0.12, w: 0.3, h: 0.3 },
      { label: "Tent", x: 0.66, y: 0.5, w: 0.26, h: 0.36 },
      { label: "Bar", x: 0.44, y: 0.1, w: 0.14, h: 0.18 },
    ];
    const me = { x: 0.5, y: 0.72 };
    let shown = "";

    const place = (e) => {
      const r = canvas.getBoundingClientRect();
      me.x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      me.y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    };
    canvas.addEventListener("pointermove", place);
    canvas.addEventListener("pointerdown", place);

    return (t) => {
      const r = canvas.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight || !r.width) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(r.width * dpr);
      const h = Math.round(r.height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ink = "#22d4ff";
      ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = dpr;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
      ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
      ctx.font = `600 ${11 * dpr}px "Golos Text", sans-serif`;
      ctx.textBaseline = "top";
      places.forEach((p) => {
        ctx.strokeRect(p.x * w, p.y * h, p.w * w, p.h * h);
        ctx.fillText(p.label, p.x * w + 6 * dpr, p.y * h + 6 * dpr);
      });

      let best = null;
      friends.forEach((f) => {
        // Slow wandering, the same every time for a given moment.
        f.x = 0.5 + 0.4 * Math.sin(t * 0.21 + f.seed) * Math.cos(t * 0.13 + f.seed * 2.0);
        f.y = 0.5 + 0.36 * Math.sin(t * 0.17 + f.seed * 1.3) * Math.cos(t * 0.09 + f.seed);
        const d = Math.hypot((f.x - me.x) * SITE_WIDTH_M, ((f.y - me.y) * SITE_WIDTH_M * h) / w);
        if (!best || d < best.d) best = { f, d };
      });

      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.moveTo(me.x * w, me.y * h);
      ctx.lineTo(best.f.x * w, best.f.y * h);
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.shadowColor = ink;
      ctx.shadowBlur = 14 * dpr;
      friends.forEach((f) => {
        ctx.beginPath();
        ctx.arc(f.x * w, f.y * h, 4 * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillText(f.name, f.x * w + 8 * dpr, f.y * h - 5 * dpr);
      });

      // You: a square, like the counter in the corner.
      ctx.fillStyle = "#ff8a1f";
      ctx.shadowColor = "#ff8a1f";
      ctx.fillRect(me.x * w - 6 * dpr, me.y * h - 6 * dpr, 12 * dpr, 12 * dpr);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#07070c";
      ctx.fillRect(me.x * w - 2 * dpr, me.y * h - 2 * dpr, 4 * dpr, 4 * dpr);

      const text = `${best.f.name} is ${Math.round(best.d)} meter verderop`;
      if (text !== shown) {
        shown = text;
        near.textContent = text;
      }
    };
  })();

  /* ---------- Proefrit: the agent speaks as you pass ---------- */

  const rit = (() => {
    const box = document.querySelector('[data-demo="rit"]');
    if (!box) return () => {};
    const car = box.querySelector("[data-car]");
    const say = box.querySelector("[data-say]");
    const spots = [...box.querySelectorAll(".spot")];
    const lines = [
      { at: 0.22, text: "“Hier past een week boodschappen in.”" },
      { at: 0.52, text: "“De auto remt zelf als er iemand oversteekt.”" },
      { at: 0.82, text: "“Vanaf hier houdt hij zelf afstand.”" },
    ];
    let shown = null;

    return () => {
      const r = box.getBoundingClientRect();
      const vh = window.innerHeight;
      if (r.bottom < 0 || r.top > vh) return;
      // The drive runs while the panel crosses the middle of the screen.
      const p = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (vh * 0.7)));
      car.style.left = `${4 + p * 92}%`;
      const x = 0.04 + p * 0.92;
      const hit = lines.findIndex((line) => Math.abs(line.at - x) < 0.09);
      if (hit === shown) return;
      shown = hit;
      spots.forEach((spot, i) => spot.classList.toggle("on", i === hit));
      say.textContent = hit < 0 ? "Scroll om te rijden" : lines[hit].text;
    };
  })();

  /* ---------- Legacy: find the decisions hidden in the old system ---------- */

  const cellBox = document.querySelector("[data-cells]");
  const foundEl = document.querySelector("[data-found]");
  const cells = [];
  let found = 0;

  const find = (cell) => {
    if (!cell || cell.classList.contains("on")) return;
    cell.classList.add("on");
    found += 1;
    foundEl.textContent = found;
  };

  if (cellBox && foundEl) {
    for (let i = 0; i < 40; i += 1) cells.push(cellBox.appendChild(document.createElement("span")));
    const touch = (e) => {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (el && el.parentNode === cellBox) find(el);
    };
    cellBox.addEventListener("pointermove", touch);
    cellBox.addEventListener("pointerdown", touch);
  }

  // Moving anywhere on the page digs too: one decision per 60 steps, in a fixed scattered order.
  function findBySteps() {
    if (!cells.length) return;
    const due = Math.min(cells.length, Math.floor(steps / 60));
    for (let i = 0; i < due; i += 1) find(cells[(i * 17 + 5) % cells.length]);
  }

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
    // A <br> in the markup is kept, so a statement can set its own line break.
    const parts = [...el.childNodes];
    el.textContent = "";
    const spans = [];
    parts.forEach((node) => {
      if (node.nodeName === "BR") {
        el.append(node);
        return;
      }
      node.textContent.trim().split(/\s+/).filter(Boolean).forEach((word) => {
        const span = document.createElement("span");
        span.className = "w";
        span.textContent = word;
        el.append(span, " ");
        spans.push(span);
      });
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

      // Glowing bands: amber, gold and red against cyan.
      vec3 amber = vec3(1.0, 0.54, 0.12);
      vec3 gold = vec3(1.0, 0.83, 0.42);
      vec3 cyan = vec3(0.13, 0.83, 1.0);
      vec3 red = vec3(1.0, 0.23, 0.18);

      vec3 glow = vec3(0.0);
      glow += amber * band(y, 0.52 + pull, 0.110) * 0.75;
      glow += gold * band(y, 0.43 + pull * 0.7, 0.026) * 1.00;
      glow += cyan * band(y, 0.66 + pull * 0.5, 0.030) * 0.90;
      glow += red * band(y, 0.30 + pull * 0.3, 0.060) * 0.55;
      glow += cyan * band(y, 0.20 + pull * 0.2, 0.010) * 0.60;
      glow += gold * band(y, 0.80, 0.008) * 0.45;

      // Sideways streaks inside the light.
      float streak = fbm(vec2(x * 0.3 + time * 1.3, y * 34.0));
      glow *= 0.45 + 0.95 * streak;
      glow *= 0.8 + 0.75 * energy + 0.25 * near;

      vec3 ground = vec3(0.027, 0.027, 0.047);
      vec3 col = ground + glow;
      // The brightest cores burn toward white.
      float peak = max(glow.r, max(glow.g, glow.b));
      col = mix(col, vec3(1.0), smoothstep(1.0, 1.7, peak) * 0.6);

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
    woov(now / 1000);
    rit();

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
