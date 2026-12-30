// The page counts how much you move, the way Rave to Save counted a dance floor.
// That one number drives everything that moves here: the bands, the weight of
// the headline, the speed of the brand line and the counter in the corner.
// No dependencies. Without this file the page is still complete.

(() => {
  const root = document.documentElement;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const nl = new Intl.NumberFormat("nl-NL");
  const euro = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" });


  /* ---------- Footer: the same on every page ---------- */
  // Built here, so the company details stay out of the page source and
  // there is one place to change them.

  const legal = document.querySelector(".legal");
  if (legal) {
    const mail = ["mail", "jonaskuiler.com"].join("@");
    legal.innerHTML = `
      <div class="foot">
        <div class="foot-id">
          <a class="name" href="/"><img src="/logo.svg" alt="" width="40" height="40" />Jonas Kuiler</a>
          <p>Apps en AI voor de echte wereld. Van idee tot live.</p>
        </div>
        <nav aria-label="Onderaan">
          <h2>Site</h2>
          <ul>
            <li><a href="/#werk">Werk</a></li>
            <li><a href="/case-studies/">Cases</a></li>
            <li><a href="/website-in-een-dag/">Website in een dag</a></li>
          </ul>
        </nav>
        <div>
          <h2>Contact</h2>
          <ul>
            <li><a data-chat="idee" href="mailto:${mail}?subject=Mijn%20idee">Beschrijf je idee</a></li>
            <li><a href="mailto:${mail}">${mail}</a></li>
            <li>Reactie binnen één werkdag</li>
          </ul>
        </div>
        <div>
          <h2>Bedrijf</h2>
          <address>
            Jonas Kuiler Software Development<br />
            Zandvoortweg 132A<br />
            3741 BJ Baarn
          </address>
          <dl>
            <div><dt>KvK</dt><dd>83410260</dd></div>
            <div><dt>Btw</dt><dd>NL003817175B85</dd></div>
          </dl>
        </div>
      </div>
      <p class="foot-end">
        <span>© ${new Date().getFullYear()} Jonas Kuiler</span>
        <a href="#">Naar boven</a>
      </p>`;
  }

  /* ---------- WhatsApp: one place for the number ---------- */
  // Put the number on <html data-whatsapp="316…"> (country code, digits only).
  // While it is empty the buttons keep opening a mail.

  const whatsapp = (root.dataset.whatsapp || "").replace(/\D/g, "");
  if (whatsapp) {
    const fields = "\n\nWat ik wil maken:\nVoor wie:\nWanneer het af moet:";
    const texts = {
      idee: "Hoi Jonas, ik heb een idee." + fields,
      dag: "Hoi Jonas, ik wil beginnen met één dag verkennen." + fields,
      site: "Hoi Jonas, ik wil mijn website in een dag.\n\nVoor wie of wat de website is:\nWat erop moet:\nWat ik al heb aan tekst en foto’s:",
      maand: "Hoi Jonas, ik wil mijn website of app elke maand beter maken.\n\nWat het is:\nWie het bouwde:\nWat er beter moet:",
    };
    document.querySelectorAll("a[data-chat]").forEach((a) => {
      a.href = `https://wa.me/${whatsapp}?text=${encodeURIComponent(texts[a.dataset.chat] || texts.idee)}`;
      a.target = "_blank";
      a.rel = "noopener";
    });
  }

  /* ---------- Header and bottom bar ---------- */
  // Wide screens keep the header in view; it gets a dark plate once you scroll.
  // Phones get the header's button back as a bar along the bottom, from the end
  // of the hero until the contact section, which has a button of its own.

  {
    const end = document.querySelector(".contact");
    let queued = false;
    const place = () => {
      queued = false;
      const h = window.innerHeight;
      root.classList.toggle("scrolled", window.scrollY > 24);
      root.classList.toggle(
        "docked",
        window.scrollY > h * 0.6 && !(end && end.getBoundingClientRect().top < h * 0.75),
      );
    };
    const ask = () => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(place);
      }
    };
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    place();
  }

  /* ---------- Chat: every contact button opens a window to Jonas ---------- */
  // The window only takes over when the relay answers that it is live.
  // Until then a button keeps its own link, so nothing is sent into nothing.
  // The window itself is a separate file, fetched when someone first opens it.

  let live = false;
  fetch("/api/chat?status")
    .then((res) => res.json())
    .then((data) => (live = Boolean(data.ok)))
    .catch(() => {});

  const openChat = (kind, opener) => import("./chat.js").then((chat) => chat.open(kind, opener));

  document.querySelectorAll("a[data-chat]").forEach((a) => {
    a.addEventListener("click", (event) => {
      if (!live) return; // the link's own target takes over
      event.preventDefault();
      openChat(a.dataset.chat, a).catch(() => {
        live = false;
        window.location.href = a.href;
      });
    });
  });

  // A conversation that is already running stays in sight: a button in the
  // corner that opens it again, with a mark when there is an answer the
  // visitor has not read yet. It survives a reload, because the conversation
  // is kept by its id.
  const resume = document.querySelector("[data-chat-resume]");
  if (resume) {
    let chatOpen = false;
    const started = () => localStorage.getItem("chat-started") === "1" && localStorage.getItem("chat-id");
    const show = () => (resume.hidden = !started() || chatOpen);
    const check = async () => {
      if (!started() || chatOpen || document.hidden) return;
      try {
        const seen = Number(localStorage.getItem("chat-seen")) || 0;
        const res = await fetch(`/api/chat?id=${localStorage.getItem("chat-id")}&after=${seen}`);
        const data = await res.json();
        const fresh = (data.messages || []).filter((m) => m.from !== "visitor").length;
        resume.classList.toggle("new", fresh > 0);
        resume.querySelector("[data-chat-new]").textContent = fresh ? "Nieuw antwoord. " : "";
      } catch {
        // The next round tries again.
      }
    };
    resume.addEventListener("click", () => {
      resume.classList.remove("new");
      resume.querySelector("[data-chat-new]").textContent = "";
      openChat("idee", resume).catch(() => {});
    });
    window.addEventListener("chat:started", show);
    window.addEventListener("chat:open", () => ((chatOpen = true), show()));
    window.addEventListener("chat:closed", () => ((chatOpen = false), show(), check()));
    show();
    check();
    setInterval(check, 15000);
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
    legacy.dig();
  };

  /* ---------- Small drawings: one canvas per case ---------- */

  // The same "random" numbers on every visit, so a drawing never jumps.
  const rnd = (i) => {
    const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const FONT = '"Golos Text", sans-serif';
  const AMBER = "#ff8a1f";
  const GOLD = "#ffd36b";
  const CYAN = "#22d4ff";
  const RED = "#ff3b2f";

  // Sizes a canvas to its box and hands back what a drawing needs, or nothing
  // while the canvas is off screen.
  const sheet = (name) => {
    const box = document.querySelector(`[data-demo="${name}"]`);
    const canvas = box && box.querySelector("canvas");
    const ctx = canvas && canvas.getContext("2d");
    if (!ctx) return null;
    const at = { x: 0.5, y: 0.5, over: false };
    const place = (e) => {
      const r = canvas.getBoundingClientRect();
      at.x = clamp01((e.clientX - r.left) / r.width);
      at.y = clamp01((e.clientY - r.top) / r.height);
      at.over = true;
    };
    canvas.addEventListener("pointermove", place);
    canvas.addEventListener("pointerdown", place);
    canvas.addEventListener("pointerleave", () => (at.over = false));
    return {
      box,
      at,
      open() {
        // The 3D scene has taken over this case.
        if (box.dataset.live) return null;
        const r = canvas.getBoundingClientRect();
        if (r.bottom < 0 || r.top > window.innerHeight || !r.width) return null;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.round(r.width * dpr);
        const h = Math.round(r.height * dpr);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, w, h);
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
        ctx.setLineDash([]);
        return { ctx, w, h, u: dpr, rect: r };
      },
    };
  };

  const box = (ctx, x, y, w, h, r) => {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  };

  /* ---------- Rave to Save: a dance floor that moves when you do ---------- */

  const rave = (() => {
    const s = sheet("rave");
    if (!s) return () => {};
    const ROWS = 6;
    const COLS = 22;
    let beat = 0;

    return (t, dt) => {
      const o = s.open();
      if (!o) return;
      const { ctx, w, h, u } = o;
      beat += dt * (2.2 + energy * 7);

      // Light from above: three beams that sweep faster as the floor heats up.
      ctx.globalCompositeOperation = "lighter";
      [AMBER, CYAN, GOLD].forEach((color, i) => {
        const from = w * (0.2 + i * 0.3);
        const to = from + Math.sin(t * (0.5 + energy) + i * 2.1) * w * 0.28;
        const spread = w * 0.09;
        const beam = ctx.createLinearGradient(0, 0, 0, h * 0.8);
        beam.addColorStop(0, color);
        beam.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.globalAlpha = 0.07 + energy * 0.16;
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(from - 2 * u, 0);
        ctx.lineTo(from + 2 * u, 0);
        ctx.lineTo(to + spread, h * 0.8);
        ctx.lineTo(to - spread, h * 0.8);
        ctx.fill();
      });

      // The crowd: heads in rows, nearer rows larger. They bob on the beat,
      // and jump when you move.
      for (let j = 0; j < ROWS; j += 1) {
        const depth = j / (ROWS - 1);
        const size = (w / COLS) * (0.1 + depth * 0.14);
        for (let i = 0; i < COLS; i += 1) {
          const k = j * COLS + i;
          const x = ((i + 0.5 + (rnd(k) - 0.5) * 0.7 + (j % 2) * 0.5) / COLS) * w;
          const jump = Math.abs(Math.sin(beat + rnd(k + 500) * 6.28)) * (1.5 + energy * 13) * u * (0.6 + depth);
          const y = h * (0.16 + depth * 0.4) - jump;
          const lit = 0.18 + depth * 0.22 + energy * 0.5 * rnd(k + 900);
          ctx.globalAlpha = Math.min(1, lit);
          ctx.fillStyle = rnd(k + 300) > 0.7 ? GOLD : AMBER;
          ctx.beginPath();
          ctx.arc(x, y, size, 0, Math.PI * 2);
          ctx.fill();
          // Shoulders: a short stroke under the head.
          ctx.globalAlpha = Math.min(1, lit) * 0.45;
          ctx.fillRect(x - size * 1.5, y + size * 1.3, size * 3, size * 1.1);
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";

      // The floor fades into the dark, so the count stays readable on top.
      const floor = ctx.createLinearGradient(0, h * 0.42, 0, h);
      floor.addColorStop(0, "rgba(7, 7, 12, 0)");
      floor.addColorStop(0.55, "rgba(7, 7, 12, 0.86)");
      ctx.fillStyle = floor;
      ctx.fillRect(0, h * 0.42, w, h * 0.58);
    };
  })();

  /* ---------- Woov: friends moving over a festival site ---------- */

  const woov = (() => {
    const s = sheet("woov");
    if (!s) return () => {};
    const near = s.box.querySelector("[data-near]");
    const SITE_WIDTH_M = 300;
    const friends = ["Sam", "Noor", "Daan", "Lotte"].map((name, i) => ({ name, seed: 1.7 + i * 2.31 }));
    const places = [
      { label: "MAIN STAGE", x: 0.05, y: 0.1, w: 0.3, h: 0.3, kind: "stage" },
      { label: "TENT", x: 0.68, y: 0.5, w: 0.24, h: 0.34, kind: "tent" },
      { label: "BAR", x: 0.45, y: 0.08, w: 0.15, h: 0.16, kind: "bar" },
      { label: "FOOD", x: 0.1, y: 0.66, w: 0.2, h: 0.2, kind: "bar" },
    ];
    const centre = (p) => [p.x + p.w / 2, p.y + p.h / 2];
    const where = (f, t) => [
      0.5 + 0.4 * Math.sin(t * 0.21 + f.seed) * Math.cos(t * 0.13 + f.seed * 2.0),
      0.5 + 0.36 * Math.sin(t * 0.17 + f.seed * 1.3) * Math.cos(t * 0.09 + f.seed),
    ];
    s.at.y = 0.72;
    let shown = "";

    return (t) => {
      const o = s.open();
      if (!o) return;
      const { ctx, w, h, u } = o;
      const me = s.at;

      // Ground: height lines around the middle of the site.
      ctx.lineWidth = u;
      for (let i = 1; i <= 6; i += 1) {
        ctx.strokeStyle = `rgba(34, 212, 255, ${0.09 - i * 0.011})`;
        ctx.beginPath();
        ctx.ellipse(w * 0.52, h * 0.5, w * 0.11 * i, h * 0.13 * i, 0.25, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Paths between the places.
      ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
      ctx.setLineDash([2 * u, 6 * u]);
      ctx.lineWidth = 2 * u;
      places.forEach((p, i) => {
        const [ax, ay] = centre(p);
        const [bx, by] = centre(places[(i + 1) % places.length]);
        ctx.beginPath();
        ctx.moveTo(ax * w, ay * h);
        ctx.quadraticCurveTo(w * 0.52, h * 0.5, bx * w, by * h);
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // The places themselves.
      ctx.font = `700 ${9.5 * u}px ${FONT}`;
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      places.forEach((p) => {
        const x = p.x * w;
        const y = p.y * h;
        const pw = p.w * w;
        const ph = p.h * h;
        ctx.lineWidth = u;
        ctx.fillStyle = "rgba(34, 212, 255, 0.07)";
        ctx.strokeStyle = "rgba(255, 255, 255, 0.34)";
        if (p.kind === "stage") {
          // A stage with its sound spreading out over the field.
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + pw, y);
          ctx.lineTo(x + pw * 0.82, y + ph * 0.42);
          ctx.lineTo(x + pw * 0.18, y + ph * 0.42);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          for (let i = 1; i <= 3; i += 1) {
            const pulse = (t * 0.5 + i / 3) % 1;
            ctx.strokeStyle = `rgba(34, 212, 255, ${0.28 * (1 - pulse)})`;
            ctx.beginPath();
            ctx.arc(x + pw / 2, y + ph * 0.42, pw * (0.2 + pulse * 0.5), 0.15 * Math.PI, 0.85 * Math.PI);
            ctx.stroke();
          }
        } else if (p.kind === "tent") {
          ctx.beginPath();
          ctx.moveTo(x + pw / 2, y);
          ctx.lineTo(x + pw, y + ph * 0.4);
          ctx.lineTo(x + pw, y + ph);
          ctx.lineTo(x, y + ph);
          ctx.lineTo(x, y + ph * 0.4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
          for (let i = 1; i < 5; i += 1) {
            ctx.beginPath();
            ctx.moveTo(x + pw / 2, y);
            ctx.lineTo(x + (pw * i) / 5, y + ph);
            ctx.stroke();
          }
        } else {
          box(ctx, x, y, pw, ph, 3 * u);
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
        ctx.fillText(p.label, x + 6 * u, y + (p.kind === "tent" ? ph * 0.5 : 6 * u));
      });

      // The crowd: small lights gathered around the places.
      for (let i = 0; i < 90; i += 1) {
        const p = places[i % places.length];
        const [cx, cy] = centre(p);
        const a = rnd(i) * 6.28 + t * 0.05 * (rnd(i + 40) - 0.5);
        const d = 0.04 + rnd(i + 80) * 0.2;
        ctx.globalAlpha = 0.12 + 0.28 * Math.abs(Math.sin(t * 0.8 + i));
        ctx.fillStyle = "#fff";
        ctx.fillRect((cx + Math.cos(a) * d) * w, (cy + Math.sin(a) * d * 1.3) * h, 1.5 * u, 1.5 * u);
      }
      ctx.globalAlpha = 1;

      // Friends, each with the way they came.
      let best = null;
      friends.forEach((f) => {
        [f.x, f.y] = where(f, t);
        const d = Math.hypot((f.x - me.x) * SITE_WIDTH_M, ((f.y - me.y) * SITE_WIDTH_M * h) / w);
        if (!best || d < best.d) best = { f, d };
      });

      friends.forEach((f) => {
        for (let k = 1; k <= 8; k += 1) {
          const [tx, ty] = where(f, t - k * 0.9);
          ctx.globalAlpha = 0.4 * (1 - k / 9);
          ctx.fillStyle = CYAN;
          ctx.beginPath();
          ctx.arc(tx * w, ty * h, 1.6 * u, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      ctx.globalAlpha = 1;

      // The line to whoever is nearest, with the distance on it.
      const bx = best.f.x * w;
      const by = best.f.y * h;
      const mx = me.x * w;
      const my = me.y * h;
      ctx.strokeStyle = CYAN;
      ctx.lineWidth = 1.5 * u;
      ctx.setLineDash([5 * u, 5 * u]);
      ctx.lineDashOffset = -t * 18 * u;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = `700 ${10 * u}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      friends.forEach((f) => {
        const x = f.x * w;
        const y = f.y * h;
        const isNear = f === best.f;
        if (isNear) {
          const pulse = (t * 0.9) % 1;
          ctx.strokeStyle = `rgba(34, 212, 255, ${0.7 * (1 - pulse)})`;
          ctx.lineWidth = 1.5 * u;
          ctx.beginPath();
          ctx.arc(x, y, (10 + pulse * 14) * u, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.shadowColor = CYAN;
        ctx.shadowBlur = (isNear ? 18 : 8) * u;
        ctx.fillStyle = isNear ? CYAN : "#07070c";
        ctx.strokeStyle = CYAN;
        ctx.lineWidth = 1.5 * u;
        ctx.beginPath();
        ctx.arc(x, y, 9 * u, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = isNear ? "#07070c" : CYAN;
        ctx.fillText(f.name[0], x, y + 0.5 * u);
        ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
        ctx.textAlign = "left";
        ctx.fillText(f.name, x + 14 * u, y);
        ctx.textAlign = "center";
      });

      // The distance, halfway along the line, when there is room for it.
      const label = `${Math.round(best.d)} m`;
      const apart = Math.hypot(bx - mx, by - my) > 90 * u;
      const lx = (mx + bx) / 2;
      const ly = (my + by) / 2;
      const lw = ctx.measureText(label).width + 12 * u;
      ctx.fillStyle = "#07070c";
      ctx.strokeStyle = CYAN;
      ctx.lineWidth = u;
      if (apart) {
        box(ctx, lx - lw / 2, ly - 9 * u, lw, 18 * u, 9 * u);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = CYAN;
        ctx.fillText(label, lx, ly + 0.5 * u);
      }

      // You: a square, like the counter in the corner, with a ring going out.
      const ring = (t * 0.6) % 1;
      ctx.strokeStyle = `rgba(255, 138, 31, ${0.8 * (1 - ring)})`;
      ctx.lineWidth = 1.5 * u;
      ctx.beginPath();
      ctx.arc(mx, my, (8 + ring * 26) * u, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = AMBER;
      ctx.shadowColor = AMBER;
      ctx.shadowBlur = 16 * u;
      ctx.fillRect(mx - 7 * u, my - 7 * u, 14 * u, 14 * u);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#07070c";
      ctx.fillRect(mx - 2.5 * u, my - 2.5 * u, 5 * u, 5 * u);

      const text = `${best.f.name} is ${Math.round(best.d)} meter verderop`;
      if (text !== shown) {
        shown = text;
        near.textContent = text;
      }
    };
  })();

  /* ---------- Proefrit: the agent speaks as you pass ---------- */

  const rit = (() => {
    const s = sheet("rit");
    if (!s) return () => {};
    const say = s.box.querySelector("[data-say]");
    const lines = [
      { at: 0.22, name: "SUPERMARKT", kind: "shop", text: "“Hier past een week boodschappen in.”" },
      { at: 0.52, name: "SCHOOL", kind: "school", text: "“De auto remt zelf als er iemand oversteekt.”" },
      { at: 0.82, name: "SNELWEG", kind: "sign", text: "“Vanaf hier houdt hij zelf afstand.”" },
    ];
    let shown = null;
    let lit = [0, 0, 0];

    return (t, dt) => {
      const r = s.box.getBoundingClientRect();
      const vh = window.innerHeight;
      if (r.bottom < 0 || r.top > vh) return;
      // The drive runs while the panel crosses the middle of the screen.
      const p = clamp01((vh * 0.85 - r.top) / (vh * 0.7));
      const x = 0.04 + p * 0.92;
      const hit = lines.findIndex((line) => Math.abs(line.at - x) < 0.09);
      if (hit !== shown) {
        shown = hit;
        say.textContent = hit < 0 ? "Scroll om te rijden" : lines[hit].text;
      }

      const o = s.open();
      if (!o) return;
      const { ctx, w, h, u } = o;
      const road = h * 0.8;
      lit = lit.map((v, i) => v + ((i === hit ? 1 : 0) - v) * Math.min(1, dt * 8));

      // Night sky and a far skyline that slides by slower than the road.
      for (let i = 0; i < 26; i += 1) {
        ctx.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(t * 0.7 + i * 1.9));
        ctx.fillStyle = "#fff";
        ctx.fillRect(rnd(i) * w, rnd(i + 60) * h * 0.4, u, u);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
      for (let i = 0; i < 22; i += 1) {
        const bw = (0.03 + rnd(i + 10) * 0.05) * w;
        const bh = (0.08 + rnd(i + 20) * 0.26) * h;
        const bx = ((i / 22) * 1.3 - p * 0.25) * w;
        ctx.fillRect(bx, road - bh, bw, bh);
      }

      // The three places the agent knows about.
      ctx.font = `700 ${9.5 * u}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      lines.forEach((line, i) => {
        const on = lit[i];
        const cx = line.at * w;
        const bw = w * 0.15;
        const bh = h * 0.38;
        const top = road - bh;
        ctx.lineWidth = 1.5 * u;
        ctx.strokeStyle = on > 0.05 ? GOLD : "rgba(255, 255, 255, 0.45)";
        ctx.fillStyle = `rgba(255, 211, 107, ${0.05 + on * 0.3})`;
        ctx.shadowColor = GOLD;
        ctx.shadowBlur = on * 22 * u;
        ctx.beginPath();
        if (line.kind === "shop") {
          ctx.rect(cx - bw / 2, top + bh * 0.25, bw, bh * 0.75);
        } else if (line.kind === "school") {
          ctx.moveTo(cx - bw / 2, road);
          ctx.lineTo(cx - bw / 2, top + bh * 0.4);
          ctx.lineTo(cx, top);
          ctx.lineTo(cx + bw / 2, top + bh * 0.4);
          ctx.lineTo(cx + bw / 2, road);
          ctx.closePath();
        } else {
          ctx.rect(cx - bw / 2, top, bw, bh * 0.42);
        }
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.beginPath();
        if (line.kind === "shop") {
          // Awning and a row of windows.
          ctx.moveTo(cx - bw / 2 - 4 * u, top + bh * 0.25);
          ctx.lineTo(cx + bw / 2 + 4 * u, top + bh * 0.25);
          for (let k = 0; k < 4; k += 1) ctx.rect(cx - bw * 0.4 + k * bw * 0.22, top + bh * 0.5, bw * 0.14, bh * 0.28);
        } else if (line.kind === "school") {
          ctx.rect(cx - bw * 0.08, road - bh * 0.3, bw * 0.16, bh * 0.3);
          ctx.moveTo(cx + bw * 0.07, top + bh * 0.38);
          ctx.arc(cx, top + bh * 0.38, bw * 0.07, 0, Math.PI * 2);
        } else {
          // A gantry over the road with an arrow on its sign.
          ctx.moveTo(cx - bw * 0.42, top + bh * 0.42);
          ctx.lineTo(cx - bw * 0.42, road);
          ctx.moveTo(cx + bw * 0.42, top + bh * 0.42);
          ctx.lineTo(cx + bw * 0.42, road);
          ctx.moveTo(cx - bw * 0.2, top + bh * 0.21);
          ctx.lineTo(cx + bw * 0.2, top + bh * 0.21);
          ctx.lineTo(cx + bw * 0.1, top + bh * 0.11);
          ctx.moveTo(cx + bw * 0.2, top + bh * 0.21);
          ctx.lineTo(cx + bw * 0.1, top + bh * 0.31);
        }
        ctx.stroke();
        ctx.fillStyle = on > 0.5 ? GOLD : "rgba(255, 255, 255, 0.6)";
        ctx.fillText(line.name, cx, road + h * 0.095);
      });

      // The road, with its stripes running under the car.
      ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
      ctx.fillRect(0, road, w, h * 0.075);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
      ctx.lineWidth = u;
      ctx.beginPath();
      ctx.moveTo(0, road);
      ctx.lineTo(w, road);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
      ctx.lineWidth = 2 * u;
      ctx.setLineDash([14 * u, 14 * u]);
      ctx.lineDashOffset = p * w * 1.5;
      ctx.beginPath();
      ctx.moveTo(0, road + h * 0.04);
      ctx.lineTo(w, road + h * 0.04);
      ctx.stroke();
      ctx.setLineDash([]);

      // The car, its headlights, and the signal that tells it where it is.
      const cx = x * w;
      const cw = 46 * u;
      const ch = 12 * u;
      const cy = road + h * 0.02;
      const beam = ctx.createLinearGradient(cx, 0, cx + cw * 3.2, 0);
      beam.addColorStop(0, "rgba(255, 211, 107, 0.5)");
      beam.addColorStop(1, "rgba(255, 211, 107, 0)");
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(cx + cw / 2, cy - ch * 0.6);
      ctx.lineTo(cx + cw * 3.2, cy - ch * 2.2);
      ctx.lineTo(cx + cw * 3.2, cy + ch * 0.4);
      ctx.lineTo(cx + cw / 2, cy - ch * 0.2);
      ctx.fill();

      const ping = (t * 0.8) % 1;
      ctx.strokeStyle = `rgba(255, 211, 107, ${0.6 * (1 - ping)})`;
      ctx.lineWidth = 1.5 * u;
      ctx.beginPath();
      ctx.arc(cx, cy - ch * 1.6, (6 + ping * 20) * u, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      ctx.fillStyle = GOLD;
      ctx.shadowColor = GOLD;
      ctx.shadowBlur = 16 * u;
      box(ctx, cx - cw / 2, cy - ch, cw, ch, 4 * u);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - cw * 0.3, cy - ch);
      ctx.lineTo(cx - cw * 0.16, cy - ch * 1.85);
      ctx.lineTo(cx + cw * 0.14, cy - ch * 1.85);
      ctx.lineTo(cx + cw * 0.3, cy - ch);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#07070c";
      [-0.28, 0.28].forEach((side) => {
        ctx.beginPath();
        ctx.arc(cx + cw * side, cy, 5 * u, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 1.5 * u;
      [-0.28, 0.28].forEach((side) => {
        ctx.beginPath();
        ctx.arc(cx + cw * side, cy, 5 * u, 0, Math.PI * 2);
        ctx.stroke();
      });

      // The voice: a waveform over the car while the agent speaks.
      const voice = Math.max(...lit);
      if (voice > 0.02) {
        ctx.fillStyle = GOLD;
        for (let k = -4; k <= 4; k += 1) {
          const tall = (3 + Math.abs(Math.sin(t * 9 + k * 1.3)) * 13 * (1 - Math.abs(k) / 6)) * voice * u;
          ctx.fillRect(cx + k * 5 * u - u, cy - ch * 3.6 - tall, 2.5 * u, tall * 2);
        }
      }
    };
  })();

  /* ---------- Legacy: find the decisions hidden in the old system ---------- */

  const legacy = (() => {
    const s = sheet("legacy");
    const foundEl = document.querySelector("[data-found]");
    if (!s || !foundEl) return { draw() {}, dig() {} };
    const ROWS = 13;
    const DECISIONS = 40;

    // The old system as lines of code: bars of different lengths, some indented.
    const bars = [];
    for (let row = 0; row < ROWS; row += 1) {
      let x = 0.03 + Math.floor(rnd(row + 7) * 3) * 0.035;
      let n = 0;
      while (x < 0.93) {
        const len = Math.min(0.97 - x, 0.035 + rnd(row * 31 + n) * 0.11);
        bars.push({ row, x, len, found: 0, order: rnd(row * 53 + n * 7 + 1) });
        x += len + 0.012;
        n += 1;
      }
    }
    // Forty of them are decisions. Nothing shows which, until they are found.
    const hidden = [...bars].sort((a, b) => a.order - b.order).slice(0, DECISIONS);
    hidden.forEach((bar) => (bar.decision = true));
    let found = 0;
    let now = 0;

    const find = (bar) => {
      if (!bar || bar.found) return;
      bar.found = now || 0.001;
      found += 1;
      if (!s.box.dataset.live) foundEl.textContent = found;
    };

    return {
      // Moving anywhere on the page digs too: one decision per 60 steps.
      dig() {
        const due = Math.min(hidden.length, Math.floor(steps / 60));
        for (let i = 0; i < due; i += 1) find(hidden[i]);
      },
      draw(t) {
        now = t;
        const o = s.open();
        if (!o) return;
        const { ctx, w, h, u } = o;
        const me = s.at;
        const rowH = h / (ROWS + 1);
        const thick = Math.max(3 * u, rowH * 0.42);
        const scan = (t * 0.07) % 1.2;

        if (me.over) {
          // A lamp where the pointer is.
          const lamp = ctx.createRadialGradient(me.x * w, me.y * h, 0, me.x * w, me.y * h, w * 0.2);
          lamp.addColorStop(0, "rgba(255, 59, 47, 0.2)");
          lamp.addColorStop(1, "rgba(255, 59, 47, 0)");
          ctx.fillStyle = lamp;
          ctx.fillRect(0, 0, w, h);
        }

        bars.forEach((bar) => {
          const x = bar.x * w;
          const y = (bar.row + 1) * rowH - thick / 2;
          const mid = bar.x + bar.len / 2;
          const close = me.over ? Math.hypot((mid - me.x) * w, ((bar.row + 1) / (ROWS + 1) - me.y) * h) / w : 9;
          if (bar.decision && close < 0.1) find(bar);
          // The beam that passes over lifts each line for a moment.
          const swept = Math.max(0, 1 - Math.abs(mid - scan) * 9);
          if (bar.found) {
            const age = clamp01((t - bar.found) * 2.5);
            ctx.shadowColor = RED;
            ctx.shadowBlur = (10 + (1 - age) * 26) * u;
            ctx.fillStyle = RED;
            ctx.globalAlpha = 1;
            box(ctx, x, y, bar.len * w, thick, thick / 2);
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.fillStyle = "#fff";
            ctx.globalAlpha = 0.9;
            ctx.beginPath();
            ctx.arc(x + thick / 2, y + thick / 2, thick * 0.22, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.globalAlpha = 0.1 + rnd(bar.order * 99) * 0.1 + swept * 0.16 + Math.max(0, 0.3 - close) * 1.2;
            ctx.fillStyle = "#fff";
            box(ctx, x, y, bar.len * w, thick, thick / 2);
            ctx.fill();
          }
        });
        ctx.globalAlpha = 1;

        // The beam itself.
        const beam = ctx.createLinearGradient((scan - 0.08) * w, 0, scan * w, 0);
        beam.addColorStop(0, "rgba(255, 59, 47, 0)");
        beam.addColorStop(1, "rgba(255, 59, 47, 0.16)");
        ctx.fillStyle = beam;
        ctx.fillRect((scan - 0.08) * w, 0, 0.08 * w, h);
        ctx.fillStyle = "rgba(255, 59, 47, 0.7)";
        ctx.fillRect(scan * w, 0, u, h);
      },
    };
  })();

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

    // A safety net: whatever is on screen or already passed is shown, also
    // when the observer above is late or never reports. Nothing stays hidden.
    let checking = false;
    const catchUp = () => {
      checking = false;
      const h = window.innerHeight;
      reveals.forEach((el) => {
        if (!el.classList.contains("in") && el.getBoundingClientRect().top < h * 0.9) {
          el.classList.add("in");
          seen.unobserve(el);
        }
      });
    };
    const later = () => {
      if (checking) return;
      checking = true;
      setTimeout(catchUp, 250);
    };
    window.addEventListener("scroll", later, { passive: true });
    window.addEventListener("resize", later);
    later();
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

  /* ---------- The cases in 3D ---------- */

  // Each case becomes a scene you stand in. The scenes load when a case comes
  // near and are let go again when it is far away, so a phone holds two or
  // three at most. Without WebGL, or with reduced motion, the flat drawings stay.
  const scenes = new Map();
  const drawScenes = (() => {
    const boxes = [...document.querySelectorAll("[data-demo]")];
    const probe = document.createElement("canvas");
    if (!boxes.length || calm.matches || !("IntersectionObserver" in window) || !probe.getContext("webgl2")) return () => {};
    const ext = probe.getContext("webgl2").getExtension("WEBGL_lose_context");
    if (ext) ext.loseContext();

    const wanted = new Set();
    const broken = new Set();
    const text = (box, key) => {
      const el = box.querySelector(`[data-${key}]`);
      return (value) => el && (el.textContent = value);
    };
    let kit = null;
    const mount = (box) => {
      const name = box.dataset.demo;
      if (!kit || scenes.has(name) || broken.has(name) || !wanted.has(box)) return;
      try {
        const scene = kit.mount(name, box.querySelector(".stage"), {
          energy: () => energy,
          steps: () => steps,
          near: text(box, "near"),
          say: text(box, "say"),
          found: text(box, "found"),
        });
        scenes.set(name, { box, scene });
        box.dataset.live = "3d";
      } catch (error) {
        broken.add(name);
      }
    };
    const near = new IntersectionObserver(
      (entries) => {
        entries.forEach(({ target, isIntersecting }) => {
          const name = target.dataset.demo;
          if (isIntersecting) {
            wanted.add(target);
            if (!kit) kit = import("./viz.js").then((m) => ((kit = m), wanted.forEach(mount)), () => (kit = null));
            else if (kit.mount) mount(target);
          } else {
            wanted.delete(target);
            const live = scenes.get(name);
            if (!live) return;
            live.scene.dispose();
            scenes.delete(name);
            delete target.dataset.live;
          }
        });
      },
      { rootMargin: "70% 0px" },
    );
    boxes.forEach((box) => near.observe(box));

    return (t, dt) => {
      scenes.forEach(({ box, scene }) => {
        const r = box.getBoundingClientRect();
        if (r.bottom < 0 || r.top > window.innerHeight) return;
        scene.frame(t, dt);
        scene.render();
      });
    };
  })();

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
    rave(now / 1000, dt);
    woov(now / 1000);
    rit(now / 1000, dt);
    legacy.draw(now / 1000);
    drawScenes(now / 1000, dt);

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
