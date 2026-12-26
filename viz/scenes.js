// The four cases seen from the inside: you stand on the dance floor, on the
// festival field, behind the wheel and in the old system. Each scene gets a
// stage element and a few callbacks, and returns frame() and dispose().
import { T, C, hex, kit, rnd, wrap } from "./kit.js";

const o = new T.Object3D();
const put = (mesh, i, x, y, z, sx = 1, sy = 1, sz = 1, rz = 0) => {
  o.position.set(x, y, z);
  o.scale.set(sx, sy, sz);
  o.rotation.set(0, 0, rz);
  o.updateMatrix();
  mesh.setMatrixAt(i, o.matrix);
};

// People as dark shapes: a body, a head and, for some, an arm in the air.
function people(k, count, place) {
  const dark = k.solid(0x040407);
  const bodies = new T.InstancedMesh(new T.CapsuleGeometry(0.21, 0.5, 3, 8), dark, count);
  const heads = new T.InstancedMesh(new T.SphereGeometry(0.13, 8, 6), dark, count);
  const arms = new T.InstancedMesh(new T.CapsuleGeometry(0.045, 0.5, 2, 5), dark, count);
  k.scene.add(bodies, heads, arms);
  return (jump) => {
    for (let i = 0; i < count; i += 1) {
      const [x, z, tall] = place(i);
      const up = jump(i);
      const y = 1.02 * tall + up;
      put(bodies, i, x, y, z, 1.25, tall, 0.75);
      put(heads, i, x, y + 0.62 * tall, z);
      const raised = rnd(i + 300) > 0.62;
      put(arms, i, x + (rnd(i + 301) > 0.5 ? 0.3 : -0.3), raised ? y + 0.75 + up * 0.6 : -5, z, 1, 1, 1, (rnd(i + 302) - 0.5) * 0.7);
    }
    bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = arms.instanceMatrix.needsUpdate = true;
  };
}

/* ---------- Rave to Save: in the crowd, facing the stage ---------- */

function rave(stage, io) {
  const k = kit(stage, { fov: 64, fog: 0.022, sky: ["#020206", "#0b0508"] });
  k.box(200, 0.1, 200, k.solid(0x050508), 0, -0.05, 0);
  // The stage: a wall of light, a dark deck and a truss with moving lights.
  const COLS = 26;
  const ROWS = 10;
  const paintWall = k.wall(COLS, ROWS, 1, 0, 2.2, -20);
  k.box(30, 1.6, 5, k.solid(0x08080c), 0, 0.8, -18.5);
  k.box(30, 0.5, 0.5, k.solid(0x08080c), 0, 12.6, -18);
  [-14.6, 14.6].forEach((x) => k.box(0.6, 13, 0.6, k.solid(0x08080c), x, 6.5, -18));
  // The floor catches the light of the wall.
  const spill = k.halo(C.amber, 46, 0, 0.3, -12, k.scene, 0.5);
  const haze = [C.amber, C.cyan, C.gold].map((c, i) => k.halo(c, 30, (i - 1) * 9, 7, -19, k.scene, 0.25));
  const heads = [...Array(10)].map((_, i) => {
    const pivot = new T.Group();
    pivot.position.set((i - 4.5) * 3, 12.3, -18);
    k.scene.add(pivot);
    const b = k.beam(i % 3 === 1 ? C.cyan : i % 3 ? C.gold : C.amber, 34, 1.5, 0.55, pivot);
    b.rotation.x = Math.PI;
    k.halo(0xffffff, 1.6, 0, 0, 0, pivot);
    return pivot;
  });
  const strobe = k.halo(0xffffff, 60, 0, 8, -19, k.scene, 0);

  const COUNT = 230;
  const crowd = people(k, COUNT, (i) => {
    // Denser towards the stage, with a gap right in front of you.
    const z = 3.4 - Math.pow(rnd(i), 0.8) * 18;
    let x = (rnd(i + 80) - 0.5) * 26;
    if (z > 1.5 && Math.abs(x) < 0.8) x += x < 0 ? -0.9 : 0.9;
    return [x, z, 0.92 + rnd(i + 5) * 0.2];
  });

  // Confetti comes down once the floor really moves.
  const N = 360;
  const bits = new Float32Array(N * 3);
  const conf = new T.BufferGeometry();
  conf.setAttribute("position", new T.BufferAttribute(bits, 3));
  const confMat = new T.PointsMaterial({ color: C.gold, size: 0.09, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: T.AdditiveBlending });
  k.scene.add(new T.Points(conf, confMat));

  const hot = [new T.Color(C.amber), new T.Color(C.gold), new T.Color(C.cyan)];
  let beat = 0;
  return {
    ...k,
    frame(t, dt) {
      const e = io.energy();
      beat += dt * (2.3 + e * 6.5);
      const kick = Math.pow(Math.abs(Math.sin(beat)), 8);
      const level = 0.28 + e * 0.72;
      paintWall((x, y, col) => {
        // Rings from the middle, with an equaliser along the bottom.
        const d = Math.hypot(x - (COLS - 1) / 2, (y - 3) * 1.4);
        const ring = Math.pow(0.5 + 0.5 * Math.sin(d * 0.8 - beat * 1.2), 3);
        const eq = y < 1 + 7 * Math.abs(Math.sin(beat * 0.5 + x * 0.9)) * level ? 1 : 0;
        const v = Math.min(1, ring * 0.85 + eq * 0.5) * level + kick * e * 0.5;
        col.copy(hot[eq && !ring ? 2 : (x + Math.floor(beat * 0.25)) % 7 === 0 ? 2 : y % 2]).multiplyScalar(0.03 + v);
      });
      heads.forEach((p, i) => {
        p.rotation.z = Math.sin(t * (0.45 + e * 1.3) + i * 0.7) * 0.6;
        p.rotation.x = -0.75 + Math.cos(t * 0.35 + i * 1.9) * 0.4;
        p.children[0].material.opacity = 0.2 + level * 0.5;
      });
      crowd((i) => Math.abs(Math.sin(beat + rnd(i + 40) * 6.283)) * (0.05 + e * 0.42));
      spill.material.opacity = 0.25 + level * 0.4 + kick * 0.2;
      haze.forEach((h, i) => (h.material.opacity = 0.1 + level * 0.25 * (0.6 + 0.4 * Math.sin(t + i * 2))));
      strobe.material.opacity = e > 0.55 ? kick * (e - 0.55) * 1.6 : 0;
      confMat.opacity = Math.max(0, e - 0.25) * 1.2;
      for (let i = 0; i < N; i += 1) {
        bits[i * 3] = (rnd(i) - 0.5) * 30 + Math.sin(t + i) * 0.5;
        bits[i * 3 + 1] = wrap(11 - t * (1.2 + rnd(i + 9)) - rnd(i + 3) * 12, 12);
        bits[i * 3 + 2] = 2 - rnd(i + 6) * 20;
      }
      conf.attributes.position.needsUpdate = true;
      k.camera.position.set(Math.sin(t * 0.4) * 0.15, 1.92 + kick * e * 0.1, 5.2);
      k.camera.rotation.set(0.2 + k.look.tilt, -k.look.turn + Math.sin(t * 0.25) * 0.06, 0);
    },
  };
}

/* ---------- Woov: on the field at night, every friend a beam of light ---------- */

function woov(stage, io) {
  const k = kit(stage, { fov: 62, fog: 0.0075, sky: ["#02030b", "#0a2230"] });
  k.stars();
  k.box(900, 0.1, 900, k.solid(0x050d12), 0, -0.05, 0);
  // Far off: the main stage with its lights in the sky, and a wheel.
  const paintWall = k.wall(16, 6, 2.2, -62, 4, -120);
  k.box(42, 16, 1, k.solid(0x04060a, { fog: false }), -62, 8, -121);
  k.halo(C.cyan, 110, -62, 8, -119, k.scene, 0.35);
  const sweeps = [...Array(5)].map((_, i) => {
    const b = k.beam(i % 2 ? C.cyan : 0xffffff, 150, 5, 0.22);
    b.position.set(-78 + i * 8, 16, -120);
    return b;
  });
  const wheel = new T.Group();
  for (let i = 0; i < 24; i += 1) {
    const a = (i / 24) * 6.283;
    k.box(1, 1, 1, k.solid(i % 2 ? C.gold : C.amber, { fog: false }), Math.cos(a) * 17, Math.sin(a) * 17, 0, wheel);
    if (i % 3 === 0) k.box(17, 0.18, 0.18, k.solid(0x3a2a14, { fog: false }), Math.cos(a) * 8.5, Math.sin(a) * 8.5, 0, wheel).rotation.z = a;
  }
  wheel.position.set(58, 21, -125);
  k.scene.add(wheel);
  k.box(1, 22, 1, k.solid(0x120e08, { fog: false }), 58, 10, -126);
  k.halo(C.amber, 70, 58, 21, -124, k.scene, 0.3);
  // Tents with a lit doorway, and strings of lamps between poles.
  for (let i = 0; i < 9; i += 1) {
    const a = i * 0.71 + 0.5;
    const d = 34 + rnd(i + 6) * 46;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const tent = new T.Mesh(new T.ConeGeometry(4.5 + rnd(i) * 3, 5 + rnd(i + 3) * 3, 6), k.solid(0x0a1016));
    tent.position.set(x, 3, z);
    k.scene.add(tent);
    const tint = i % 2 ? C.gold : C.amber;
    k.box(1.6, 2.2, 0.2, k.solid(tint), x * 0.94, 1.1, z * 0.94).lookAt(0, 1.1, 0);
    k.halo(tint, 14, x * 0.93, 1.6, z * 0.93, k.scene, 0.5);
  }
  const lamps = new T.InstancedMesh(new T.SphereGeometry(0.16, 6, 4), k.solid(0xffe2a8, { fog: false }), 150);
  for (let i = 0; i < 150; i += 1) {
    const line = Math.floor(i / 25);
    const along = (i % 25) / 24;
    const a = line * 1.05 + 0.3;
    const from = 16 + line * 3;
    put(lamps, i, Math.cos(a) * from + Math.cos(a + 1.6) * (along - 0.5) * 46, 5.6 - Math.sin(along * Math.PI) * 1.8, Math.sin(a) * from + Math.sin(a + 1.6) * (along - 0.5) * 46);
  }
  k.scene.add(lamps);
  const walkers = people(k, 90, (i) => {
    const a = rnd(i) * 6.283;
    const d = 9 + rnd(i + 2) * 60;
    return [Math.cos(a) * d, Math.sin(a) * d, 0.9 + rnd(i + 4) * 0.2];
  });
  walkers(() => 0);

  const names = ["Sam", "Noor", "Daan", "Lotte"];
  const friends = names.map((name, i) => {
    const g = new T.Group();
    const ray = k.beam(C.cyan, 140, 0.5, 0.75, g);
    const orb = k.halo(C.cyan, 5, 0, 1.6, 0, g);
    const ring = new T.Mesh(new T.RingGeometry(0.92, 1, 40), k.light(C.cyan));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    g.add(ring);
    const tag = k.label(1);
    g.add(tag.sprite);
    k.scene.add(g);
    return { name, seed: 1.7 + i * 2.31, g, ray, orb, ring, tag, m: 0 };
  });
  // Footsteps of light on the ground, pointing at whoever is nearest.
  const trail = [...Array(7)].map(() => {
    const m = new T.Mesh(new T.PlaneGeometry(0.5, 0.9), k.light(C.cyan));
    m.rotation.order = "YXZ";
    k.scene.add(m);
    return m;
  });

  let yaw = 0;
  let shown = "";
  return {
    ...k,
    frame(t) {
      friends.forEach((f) => {
        const x = Math.sin(t * 0.21 + f.seed) * Math.cos(t * 0.13 + f.seed * 2) * 95;
        const z = -38 + Math.sin(t * 0.17 + f.seed * 1.3) * Math.cos(t * 0.09 + f.seed) * 60;
        f.g.position.set(x, 0, z);
        f.m = Math.round(Math.hypot(x, z));
      });
      const order = [...friends].sort((a, b) => a.m - b.m);
      order.forEach((f, i) => {
        const near = i === 0;
        f.ray.scale.set(near ? 2.4 : 1, 1, near ? 2.4 : 1);
        f.ray.material.opacity = near ? 0.9 : 0.45;
        f.orb.scale.setScalar(near ? 9 : 5);
        const pulse = (t * 0.7 + f.seed) % 1;
        f.ring.scale.setScalar(1 + pulse * (near ? 6 : 3));
        f.ring.material.opacity = 1 - pulse;
        // Labels grow with distance so they stay readable, and stack so they don't cover each other.
        const s = (near ? 1.5 : 1) * (0.9 + f.m * 0.034) * (stage.clientWidth < 520 ? 1.5 : 1);
        f.tag.sprite.scale.set(4 * s, s, 1);
        f.tag.sprite.position.y = 3.2 + f.m * 0.035 + i * s * 1.15;
        f.tag.set(`${f.name} · ${f.m} m`, near ? hex(C.cyan) : "#ffffff");
      });
      const near = order[0];
      const want = Math.atan2(-near.g.position.x, -near.g.position.z);
      yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * 0.035;
      trail.forEach((m, i) => {
        const along = ((i + (t * 1.2) % 1) / trail.length) * Math.min(near.m - 2, 24) + 2;
        m.position.set(-Math.sin(want) * along, 0.05, -Math.cos(want) * along);
        m.rotation.set(-Math.PI / 2, want, 0);
        m.material.opacity = 0.7 * (1 - along / 26);
      });
      paintWall((x, y, col) => col.setHex(C.cyan).multiplyScalar(0.15 + 0.85 * Math.pow(0.5 + 0.5 * Math.sin(x * 0.7 + y + t * 2.4), 2)));
      sweeps.forEach((b, i) => {
        b.rotation.z = Math.sin(t * 0.3 + i * 1.3) * 0.7;
        b.rotation.x = Math.cos(t * 0.23 + i) * 0.3;
      });
      wheel.rotation.z = t * 0.12;
      k.camera.position.set(0, 1.7 + Math.sin(t * 1.7) * 0.025, 0);
      k.camera.rotation.set(0.13 + k.look.tilt, yaw - k.look.turn, 0);
      const text = `${near.name} is ${near.m} meter verderop`;
      if (text !== shown) io.near((shown = text));
    },
  };
}

/* ---------- Proefrit: behind the wheel, the agent speaks as places come by ---------- */

const STOPS = [
  { at: 0.2, name: "SUPERMARKT", text: "“Hier past een week boodschappen in.”" },
  { at: 0.5, name: "SCHOOL", text: "“De auto remt zelf als er iemand oversteekt.”" },
  { at: 0.8, name: "SNELWEG", text: "“Vanaf hier houdt hij zelf afstand.”" },
];

function rit(stage, io) {
  const k = kit(stage, { fov: 60, fog: 0.0085, sky: ["#02030a", "#131a33"] });
  k.stars(160);
  const LOOP = 540; // metres in one round
  const LAP = 20; // seconds
  // You drive on the right: the middle of the road is to your left.
  const MID = -1.75;
  k.box(900, 0.1, 900, k.solid(0x05060b), 0, -0.06, 0);
  k.box(10.5, 0.02, 700, k.solid(0x0c0d14), MID, 0, -300);
  [MID - 5.1, MID + 5.1].forEach((x) => k.box(0.14, 0.02, 700, k.solid(0x8d8d99), x, 0.02, -300));
  const dashes = new T.InstancedMesh(new T.BoxGeometry(0.14, 0.02, 3), k.solid(0xffffff), 30);
  k.scene.add(dashes);
  // The light your own lamps throw on the road.
  const pool = new T.Mesh(new T.PlaneGeometry(9, 34), k.light(0xfff0cf, 0.5));
  pool.material.map = k.halo(0, 0).material.map;
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.04, -15);
  k.scene.add(pool);

  // City blocks with lit windows on both sides, and street lamps.
  const tex = k.windows(3);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  const blocks = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), k.solid(0xffffff, { map: tex }), 40);
  k.scene.add(blocks);
  const posts = new T.InstancedMesh(new T.BoxGeometry(0.16, 7.5, 0.16), k.solid(0x12131c), 20);
  k.scene.add(posts);
  const lamps = [...Array(20)].map(() => k.halo(C.gold, 5));

  // The three places, each with what the agent says about it built in.
  const sign = (words, x, y, parent) => {
    const tag = k.label(7.5);
    tag.sprite.position.set(x, y, 0);
    parent.add(tag.sprite);
    tag.set(words);
    return tag;
  };
  const places = STOPS.map((stop, i) => {
    const g = new T.Group();
    const lit = [];
    const glowing = (color) => {
      const m = k.solid(color, { fog: false });
      lit.push(m);
      return m;
    };
    if (i === 0) {
      // A supermarket: a long glass front full of light, trolleys outside.
      k.box(30, 8, 16, k.solid(0x10111a), 21, 4, 0, g);
      k.box(28, 4.6, 0.3, glowing(0xfff0cf), 21, 2.7, 8.1, g).rotation.y = 0;
      k.box(31, 1.1, 3, glowing(C.amber), 21, 6, 9, g);
      k.box(26, 5, 0.4, glowing(0xfff0cf), 6.05, 2.9, 0, g).rotation.y = Math.PI / 2;
      for (let n = 0; n < 5; n += 1) k.box(0.9, 0.9, 1.4, k.solid(0x2a2c3a), 5 + n * 0.3, 0.6, 10 + n * 1.6, g);
      k.halo(0xfff0cf, 46, 8, 4, 4, g, 0.45);
    }
    if (i === 1) {
      // A school with a crossing in front of it, and someone on the crossing.
      k.box(20, 7, 12, k.solid(0x10111a), 17, 3.5, 0, g);
      const roof = new T.Mesh(new T.ConeGeometry(12.5, 5, 4), k.solid(0x0b0c13));
      roof.rotation.y = Math.PI / 4;
      roof.position.set(17, 9.5, 0);
      g.add(roof);
      for (let n = 0; n < 5; n += 1) k.box(2.2, 2.2, 0.3, glowing(0xbfe6ff), 7.05, 3.6, -4.4 + n * 2.2, g).rotation.y = Math.PI / 2;
      for (let n = 0; n < 7; n += 1) k.box(0.7, 0.03, 4, k.solid(0xffffff), MID - 4.2 + n * 1.4, 0.03, 16, g);
      [MID - 5.6, MID + 5.6].forEach((x) => {
        k.box(0.14, 3.4, 0.14, k.solid(0x12131c), x, 1.7, 14.4, g);
        g.add(k.halo(C.amber, 3.4, x, 3.5, 14.4, g));
      });
    }
    if (i === 2) {
      // The motorway: a blue sign over the road and a car ahead that you follow.
      [MID - 6, MID + 6].forEach((x) => k.box(0.5, 9, 0.5, k.solid(0x12131c), x, 4.5, 0, g));
      k.box(12.5, 0.5, 0.5, k.solid(0x12131c), MID, 9, 0, g);
      k.box(9.5, 3.4, 0.2, glowing(0x1f6fff), MID, 7.1, 0.3, g);
      k.box(4, 0.28, 0.22, glowing(0xffffff), MID + 1.6, 7.1, 0.45, g);
      const tip = new T.Mesh(new T.ConeGeometry(0.6, 1, 3), glowing(0xffffff));
      tip.rotation.z = -Math.PI / 2;
      tip.position.set(MID + 4, 7.1, 0.45);
      g.add(tip);
    }
    const tag = sign(stop.name, i === 2 ? MID : 12, i === 2 ? 10.4 : 11.5, g);
    k.scene.add(g);
    return { g, lit, tag, level: 0 };
  });
  // The person on the crossing, and the car ahead on the motorway.
  const walker = new T.Group();
  k.box(0.5, 1.1, 0.3, k.solid(0xf4f1ea), 0, 1.05, 0, walker);
  k.box(0.3, 0.3, 0.3, k.solid(0xf4f1ea), 0, 1.8, 0, walker);
  k.box(0.2, 0.55, 0.2, k.solid(0xf4f1ea), -0.14, 0.28, 0, walker);
  k.box(0.2, 0.55, 0.2, k.solid(0xf4f1ea), 0.14, 0.28, 0, walker);
  places[1].g.add(walker);
  const ahead = new T.Group();
  k.box(1.9, 1.3, 0.2, k.solid(0x07080d), 0, 0.9, 0, ahead);
  [-0.75, 0.75].forEach((x) => {
    k.box(0.36, 0.14, 0.1, k.solid(C.red, { fog: false }), x, 0.95, 0.14, ahead);
    k.halo(C.red, 2.6, x, 0.95, 0.3, ahead, 0.9);
  });
  k.scene.add(ahead);

  // The car you sit in. It hangs on the camera so it never moves in view.
  const car = new T.Group();
  const trim = k.solid(0x030305, { fog: false });
  const soft = k.solid(0x1d1f2a, { fog: false });
  k.box(2.3, 0.2, 1.8, k.solid(0x0e1018, { fog: false }), 0.38, -0.5, -1.9, car); // bonnet
  k.box(2.3, 0.012, 0.03, k.solid(0x3b4054, { fog: false }), 0.38, -0.395, -1.02, car); // its edge catches light
  k.box(2.8, 0.5, 0.5, trim, 0.38, -0.62, -0.78, car); // dashboard
  k.box(2.8, 0.2, 0.5, trim, 0.38, 0.52, -0.62, car); // roof edge
  [-0.78, 1.54].forEach((x) => (k.box(0.09, 1.4, 0.09, trim, x, 0.02, -0.76, car).rotation.z = x < 0 ? -0.3 : 0.3));
  k.box(0.24, 0.08, 0.04, soft, 0.38, 0.37, -0.6, car); // mirror
  const wheel = new T.Group();
  wheel.add(new T.Mesh(new T.TorusGeometry(0.2, 0.02, 8, 32), soft));
  k.box(0.4, 0.035, 0.02, soft, 0, 0, 0, wheel);
  k.box(0.035, 0.2, 0.02, soft, 0, -0.1, 0, wheel);
  wheel.position.set(0, -0.37, -0.6);
  wheel.rotation.x = -0.3;
  car.add(wheel);
  // The agent lives in the screen in the middle of the dashboard.
  k.box(0.34, 0.15, 0.02, k.solid(0x0b1226, { fog: false }), 0.44, -0.27, -0.7, car);
  k.box(0.36, 0.17, 0.015, soft, 0.44, -0.27, -0.71, car);
  const voice = [...Array(11)].map((_, i) => k.box(0.011, 0.045, 0.012, k.solid(C.gold, { fog: false }), 0.44 + (i - 5) * 0.024, -0.27, -0.685, car));
  const screenGlow = k.halo(C.gold, 0.7, 0.44, -0.27, -0.68, car, 0.25);
  k.camera.add(car);

  let said = -2;
  return {
    ...k,
    frame(t, dt) {
      const p = (t / LAP) % 1;
      const road = p * LOOP;
      const hit = STOPS.findIndex((s) => p > s.at - 0.085 && p < s.at + 0.035);
      for (let i = 0; i < 30; i += 1) put(dashes, i, MID, 0.02, -wrap(i * 12 - road, 360) + 6);
      dashes.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 40; i += 1) {
        const side = i % 2 ? 1 : -1;
        const at = Math.floor(i / 2) * 27;
        const z = -wrap(at - road, LOOP) + 30;
        const w = 12 + rnd(i) * 12;
        const h = 9 + rnd(i + 2) * 24;
        // Blocks step back where one of the three places stands.
        const gap = side > 0 && STOPS.some((s, n) => n < 2 && Math.abs(at - 30 - (s.at * LOOP + 14)) < 36);
        put(blocks, i, MID + side * (17 + w / 2 + rnd(i + 5) * 8) + (gap ? 60 : 0), h / 2, z, w, h, 16);
      }
      blocks.instanceMatrix.needsUpdate = true;
      lamps.forEach((lamp, i) => {
        const x = MID + (i % 2 ? 6.4 : -6.4);
        const z = -wrap(Math.floor(i / 2) * 36 - road, 360) + 12;
        put(posts, i, x, 3.75, z);
        lamp.position.set(x + (i % 2 ? -0.8 : 0.8), 7.4, z);
      });
      posts.instanceMatrix.needsUpdate = true;
      places.forEach((pl, i) => {
        pl.g.position.z = -wrap(STOPS[i].at * LOOP - road + 60, LOOP) + 46;
        pl.level += ((i === hit ? 1 : 0) - pl.level) * Math.min(1, dt * 4);
        pl.lit.forEach((m) => m.color.copy(m.userData.base || (m.userData.base = m.color.clone())).multiplyScalar(0.45 + pl.level * 0.55));
        pl.tag.set(STOPS[i].name, i === hit ? hex(C.gold) : "#ffffff");
      });
      // Someone crosses as you come near the school.
      const toCrossing = -(places[1].g.position.z + 16);
      walker.position.set(MID + 4.6 - Math.max(0, Math.min(1, (70 - toCrossing) / 60)) * 9.2, 0, 16);
      walker.children[2].position.z = Math.sin(t * 7) * 0.18;
      walker.children[3].position.z = -Math.sin(t * 7) * 0.18;
      // On the motorway a car stays the same distance ahead.
      const onMotorway = p > STOPS[2].at - 0.06 && p < STOPS[2].at + 0.16;
      ahead.position.set(0, 0, onMotorway ? -24 - Math.sin(t * 0.9) * 2.5 : -400);
      const talk = hit >= 0;
      voice.forEach((bar, i) => (bar.scale.y = talk ? 0.35 + Math.abs(Math.sin(t * 9 + i * 1.3)) * 1.7 * (1 - Math.abs(i - 5) / 7) : 0.12));
      screenGlow.material.opacity = talk ? 0.35 + 0.15 * Math.sin(t * 9) : 0.12;
      wheel.rotation.z = Math.sin(t * 0.6) * 0.05;
      k.camera.position.set(0, 1.22 + Math.sin(t * 13) * 0.003, 0);
      k.camera.rotation.set(-0.015 + k.look.tilt * 0.6, -k.look.turn * 0.7 + Math.sin(t * 0.3) * 0.015, 0);
      if (hit !== said) io.say((said = hit) < 0 ? "De agent kijkt mee" : STOPS[hit].text);
    },
  };
}

/* ---------- Legacy: a walk through the old system, decisions light up ---------- */

function legacy(stage, io) {
  const k = kit(stage, { fov: 64, fog: 0.034, sky: ["#030306", "#050509"] });
  const DECISIONS = 40;
  const DEEP = 44; // racks along the corridor
  const HIGH = 7;
  const STEP = 1.9;
  const LOOP = DEEP * STEP;
  const total = DEEP * HIGH * 2;
  k.box(9, 0.1, 400, k.solid(0x040406), 0, -0.05, -150);
  const panel = k.windows(9, 0);
  {
    // The front of a unit: vents, a handle and a label strip.
    const g = panel.image.getContext("2d");
    g.fillStyle = "#9a9a9a";
    g.fillRect(0, 0, 64, 128);
    g.fillStyle = "#4a4a4a";
    for (let y = 14; y < 118; y += 7) g.fillRect(6, y, 30, 3);
    g.fillStyle = "#ffffff";
    g.fillRect(44, 20, 12, 40);
    g.fillStyle = "#2c2c2c";
    g.fillRect(46, 76, 8, 36);
    g.strokeStyle = "#2c2c2c";
    g.strokeRect(1, 1, 62, 126);
    panel.needsUpdate = true;
  }
  const units = new T.InstancedMesh(new T.BoxGeometry(1.7, 0.56, 1.6), k.solid(0xffffff, { map: panel }), total);
  k.scene.add(units);
  // Small status lights on the racks: this thing is still running.
  const LEDS = 260;
  const ledPos = new Float32Array(LEDS * 3);
  const ledGeo = new T.BufferGeometry();
  ledGeo.setAttribute("position", new T.BufferAttribute(ledPos, 3));
  k.scene.add(new T.Points(ledGeo, new T.PointsMaterial({ color: 0x8fe9b0, size: 0.05, transparent: true, opacity: 0.8 })));
  // Strip lights overhead and their shine on the floor.
  const strips = [...Array(8)].map(() => ({ lamp: k.box(1.1, 0.05, 2.6, k.solid(0xcfd8ff)), shine: k.halo(0x8fa4ff, 7, 0, 0, 0, k.scene, 0.12) }));
  // The scanner: a frame of light that moves ahead of you and finds things.
  const scan = new T.Group();
  [[0, 4.3, 6.6, 0.05], [0, 0.03, 6.6, 0.05], [-3.3, 2.15, 0.05, 4.3], [3.3, 2.15, 0.05, 4.3]].forEach(([x, y, w, h]) => k.box(w, h, 0.05, k.solid(C.red, { fog: false }), x, y, 0, scan));
  const sheet = new T.Mesh(new T.PlaneGeometry(6.6, 4.3), k.light(C.red, 0.07));
  sheet.position.y = 2.15;
  scan.add(sheet);
  k.scene.add(scan);
  // Forty units hold a decision, spread over the corridor. A few glows mark the nearest.
  const picked = [...Array(total).keys()].sort((a, b) => rnd(a + 11) - rnd(b + 11)).slice(0, DECISIONS);
  const hot = new Set(picked);
  const glows = [...Array(10)].map(() => k.halo(C.red, 3.4, 0, -9, 0, k.scene, 0.85));
  const tags = [...Array(3)].map(() => {
    const tag = k.label(0.5, "rgba(255,59,47,0.92)");
    k.scene.add(tag.sprite);
    return tag;
  });
  const numberOf = new Map(picked.sort((a, b) => a - b).map((slot, n) => [slot, n + 1]));

  const grey = new T.Color();
  const red = new T.Color(C.red);
  let shown = -1;
  return {
    ...k,
    frame(t) {
      // One walk down the corridor, a short pause at the end, then again.
      const walked = Math.min(LOOP + 6, (t * 2.6) % (LOOP + 16));
      const reach = 17 + Math.sin(t * 0.8) * 1.5; // how far ahead the scanner is
      let found = 0;
      let g = 0;
      let l = 0;
      const near = [];
      for (let i = 0; i < total; i += 1) {
        const side = i % 2 ? 1 : -1;
        const row = Math.floor(i / 2) % HIGH;
        const z = walked - Math.floor(i / (HIGH * 2)) * STEP - 5;
        const seen = hot.has(i) && z > -reach;
        if (seen) found += 1;
        // A found unit slides out of its rack and glows.
        put(units, i, side * (3.35 - (seen ? 0.22 : 0)), 0.36 + row * 0.62, z);
        units.setColorAt(i, seen ? red : grey.setScalar(0.012 + rnd(i) * 0.03));
        if (seen && z < -1.5 && z > -reach) near.push([z, side * 2.3, 0.36 + row * 0.62, i]);
        if (l < LEDS && rnd(i + 70) > 0.6 && z < 1 && z > -60 && Math.sin(t * (1 + rnd(i) * 3) + i) > -0.5) {
          ledPos.set([side * 2.48, 0.5 + row * 0.62, z + 0.5], l * 3);
          l += 1;
        }
      }
      for (; l < LEDS; l += 1) ledPos.set([0, -9, 0], l * 3);
      ledGeo.attributes.position.needsUpdate = true;
      units.instanceMatrix.needsUpdate = true;
      units.instanceColor.needsUpdate = true;
      near.sort((a, b) => b[0] - a[0]);
      glows.forEach((h) => (h.position.y = -9));
      near.slice(0, glows.length).forEach(([z, x, y], n) => {
        glows[g].position.set(x, y, z);
        glows[g].material.opacity = 0.55 + 0.3 * Math.sin(t * 3 + n);
        g += 1;
      });
      // The freshest finds carry their number.
      const fresh = near.filter((f) => f[0] < -4 && f[0] > -13).slice(0, tags.length);
      tags.forEach((tag, n) => {
        const f = fresh[n];
        tag.sprite.visible = Boolean(f);
        if (!f) return;
        tag.sprite.position.set(f[1] * 0.62, f[2] + 0.5, f[0]);
        tag.set(`Beslissing ${numberOf.get(f[3])}`);
      });
      strips.forEach((s, i) => {
        const z = -wrap(i * 9 - walked, 72) + 6;
        s.lamp.position.set(0, 4.6, z);
        s.shine.position.set(0, 0.1, z);
      });
      scan.position.z = -reach;
      sheet.material.opacity = 0.05 + 0.04 * Math.sin(t * 5);
      k.camera.position.set(Math.sin(t * 0.45) * 0.3, 1.75 + Math.sin(t * 3.2) * 0.025, 0);
      k.camera.rotation.set(0.04 + k.look.tilt, -k.look.turn + Math.sin(t * 0.3) * 0.12, 0);
      if (found !== shown) io.found((shown = found));
    },
  };
}

const scenes = { rave, woov, rit, legacy };
export const mount = (name, stage, io) => scenes[name](stage, io);
