// A small stage for one three.js scene: renderer, camera, sizing, drag to look
// around, and the handful of textures and shapes every scene uses.
import * as T from "three";

export { T };
export const C = { amber: 0xff8a1f, gold: 0xffd36b, cyan: 0x22d4ff, red: 0xff3b2f, night: 0x05050a };
export const hex = (n) => "#" + n.toString(16).padStart(6, "0");

// The same "random" numbers on every visit, so a scene never jumps.
export const rnd = (i) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export const wrap = (v, n) => ((v % n) + n) % n;

const paint = (w, h, draw) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
};

export function kit(stage, { fov = 62, fog = 0.02, sky = ["#03030a", "#0a0a18"] } = {}) {
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  // Phones get fewer pixels: the haze hides it and the frame rate needs it.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.5 : 2));
  const canvas = renderer.domElement;
  canvas.className = "viz";
  canvas.setAttribute("aria-hidden", "true");
  stage.prepend(canvas);

  const scene = new T.Scene();
  scene.background = new T.Color(sky[1]);
  scene.fog = new T.FogExp2(new T.Color(sky[1]), fog);
  const camera = new T.PerspectiveCamera(fov, 16 / 9, 0.05, 600);
  camera.rotation.order = "YXZ";
  scene.add(camera);

  // One soft dot and one fading strip do every glow and beam.
  const dot = paint(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.25, "rgba(255,255,255,0.45)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  });
  const fade = paint(4, 128, (g) => {
    const r = g.createLinearGradient(0, 128, 0, 0);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 4, 128);
  });

  // The sky: a dome that is darkest overhead and lightest at the horizon.
  const dome = new T.Mesh(
    new T.SphereGeometry(500, 24, 12),
    new T.MeshBasicMaterial({
      side: T.BackSide,
      fog: false,
      depthWrite: false,
      map: paint(4, 256, (g) => {
        const r = g.createLinearGradient(0, 0, 0, 256);
        r.addColorStop(0, sky[0]);
        r.addColorStop(0.5, sky[1]);
        r.addColorStop(1, sky[1]);
        g.fillStyle = r;
        g.fillRect(0, 0, 4, 256);
      }),
    }),
  );
  scene.add(dome);

  const k = {
    T,
    scene,
    camera,
    look: { turn: 0, tilt: 0 },
    solid: (color, more = {}) => new T.MeshBasicMaterial({ color, ...more }),
    light: (color, opacity = 1, more = {}) =>
      new T.MeshBasicMaterial({ color, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false, ...more }),
    box(w, h, d, material, x = 0, y = 0, z = 0, parent = scene) {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), material);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    },
    // A soft ball of light that always faces you.
    halo(color, size, x = 0, y = 0, z = 0, parent = scene, opacity = 1) {
      const s = new T.Sprite(new T.SpriteMaterial({ map: dot, color, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
      s.scale.set(size, size, 1);
      s.position.set(x, y, z);
      parent.add(s);
      return s;
    },
    // A cone of light that is brightest at its source and fades out.
    beam(color, length, wide, opacity = 0.5, parent = scene) {
      const g = new T.CylinderGeometry(wide, 0.04, length, 14, 1, true);
      g.translate(0, length / 2, 0);
      const m = new T.Mesh(g, k.light(color, opacity, { map: fade }));
      m.material.map.flipY = true;
      parent.add(m);
      return m;
    },
    stars(count = 260) {
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i += 1) {
        const a = rnd(i) * 6.283;
        const up = 0.12 + rnd(i + 7) * 1.3;
        pos.set([Math.cos(a) * 400 * Math.cos(up), 400 * Math.sin(up), Math.sin(a) * 400 * Math.cos(up)], i * 3);
      }
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.BufferAttribute(pos, 3));
      scene.add(new T.Points(g, new T.PointsMaterial({ color: 0xffffff, size: 1.5, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 })));
    },
    // Words in the scene. Returns the sprite and a way to change them.
    label(size = 1, back = "rgba(5,5,10,0.78)") {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 128;
      const g = c.getContext("2d");
      const tex = new T.CanvasTexture(c);
      tex.colorSpace = T.SRGBColorSpace;
      const sprite = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
      sprite.scale.set(4 * size, size, 1);
      let shown = "";
      return {
        sprite,
        set(words, tint = "#ffffff") {
          if (words + tint === shown) return;
          shown = words + tint;
          g.clearRect(0, 0, 512, 128);
          g.font = '700 58px "Golos Text", system-ui, sans-serif';
          g.textAlign = "center";
          g.textBaseline = "middle";
          const tw = Math.min(504, g.measureText(words).width + 60);
          if (back) {
            g.fillStyle = back;
            g.beginPath();
            if (g.roundRect) g.roundRect(256 - tw / 2, 18, tw, 92, 46);
            else g.rect(256 - tw / 2, 18, tw, 92);
            g.fill();
          }
          g.fillStyle = tint;
          g.fillText(words, 256, 67, 470);
          tex.needsUpdate = true;
        },
      };
    },
    windows: (seed = 0, lit = 0.28) =>
      paint(64, 128, (g) => {
        g.fillStyle = "#06060b";
        g.fillRect(0, 0, 64, 128);
        for (let y = 0; y < 14; y += 1)
          for (let x = 0; x < 6; x += 1) {
            if (rnd(seed + x * 31 + y * 7) > lit) continue;
            g.fillStyle = rnd(seed + x + y * 13) > 0.3 ? "#ffd9a0" : "#9fd8ff";
            g.globalAlpha = 0.35 + rnd(seed + x * 3 + y) * 0.6;
            g.fillRect(4 + x * 10, 6 + y * 9, 6, 5);
          }
      }),
    // A wall of light tiles, as on a stage. paint(x, y, color) sets each one.
    wall(cols, rows, size, x, y, z, parent = scene) {
      const mesh = new T.InstancedMesh(new T.PlaneGeometry(size * 0.86, size * 0.86), new T.MeshBasicMaterial({ fog: false }), cols * rows);
      const o = new T.Object3D();
      for (let i = 0; i < cols * rows; i += 1) {
        o.position.set(x + ((i % cols) - (cols - 1) / 2) * size, y + Math.floor(i / cols) * size, z);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      }
      parent.add(mesh);
      const col = new T.Color();
      return (fn) => {
        for (let i = 0; i < cols * rows; i += 1) {
          fn(i % cols, Math.floor(i / cols), col);
          mesh.setColorAt(i, col);
        }
        mesh.instanceColor.needsUpdate = true;
      };
    },
    render() {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      if (!w || !h) return;
      if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      dome.position.copy(camera.position);
      renderer.render(scene, camera);
    },
    dispose() {
      canvas.removeEventListener("pointerdown", down);
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        const m = o.material;
        (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => {
          if (x.map) x.map.dispose();
          x.dispose();
        });
      });
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };

  // Dragging sideways looks around; up and down still scrolls the page.
  let last = null;
  const down = (e) => {
    last = [e.clientX, e.clientY];
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", (e) => {
    if (!last) return;
    k.look.turn = Math.max(-1.2, Math.min(1.2, k.look.turn + (e.clientX - last[0]) * 0.006));
    if (e.pointerType === "mouse") k.look.tilt = Math.max(-0.3, Math.min(0.4, k.look.tilt + (e.clientY - last[1]) * 0.004));
    last = [e.clientX, e.clientY];
  });
  const up = () => (last = null);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  return k;
}
