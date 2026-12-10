// Procedural appliance models. Every model is built standing on y = 0, facing +z.
// Each movable piece is registered as a "part" with a direction it flies along
// when the model is taken apart (the exploded view used for the sparepart chapter).
import {
  Group, Mesh, Vector3, Euler, Shape, DoubleSide, AdditiveBlending,
  MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial,
  CylinderGeometry, SphereGeometry, TorusGeometry, BoxGeometry, ConeGeometry,
  CapsuleGeometry, LatheGeometry, ExtrudeGeometry, Vector2
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const TAU = Math.PI * 2;

export function makeMaterials() {
  return {
    cream: new MeshStandardMaterial({ color: 0xefe8d6, roughness: 0.42 }),
    creamDark: new MeshStandardMaterial({ color: 0xd9cfb6, roughness: 0.5 }),
    chrome: new MeshStandardMaterial({ color: 0xdfe3e4, metalness: 1, roughness: 0.2 }),
    steel: new MeshStandardMaterial({ color: 0xc9cdcc, metalness: 0.85, roughness: 0.34 }),
    iron: new MeshStandardMaterial({ color: 0x232826, metalness: 0.4, roughness: 0.55 }),
    dark: new MeshStandardMaterial({ color: 0x1b201e, roughness: 0.45 }),
    green: new MeshStandardMaterial({ color: 0x2c6b52, roughness: 0.38 }),
    yellow: new MeshStandardMaterial({ color: 0xf2c230, roughness: 0.32 }),
    blade: new MeshStandardMaterial({ color: 0xf2c230, roughness: 0.22, transparent: true, opacity: 0.9, side: DoubleSide }),
    glass: new MeshPhysicalMaterial({
      color: 0xf4fbf8, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.2,
      side: DoubleSide, depthWrite: false, clearcoat: 1
    }),
    hob: new MeshStandardMaterial({ color: 0x0b0e0d, roughness: 0.1, metalness: 0.3 }),
    flame: new MeshBasicMaterial({ color: 0x5b93ff, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false }),
    flameCore: new MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.7, blending: AdditiveBlending, depthWrite: false })
  };
}

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}

// A model keeps its parts and knows how to put them at "explode" amount x (0 = assembled)
class Model {
  constructor(name, height) {
    this.name = name;
    this.height = height;
    this.root = new Group();      // positioned / scaled by the stage
    this.body = new Group();      // centred vertically, holds the parts
    this.body.position.y = -height / 2;
    this.root.add(this.body);
    this.parts = [];
    this.labels = [];
    this.spinners = [];
  }
  part(obj, dir, spin = [0, 0, 0], label) {
    this.body.add(obj);
    const p = {
      obj,
      home: obj.position.clone(),
      homeRot: obj.rotation.clone(),
      dir: new Vector3(...dir),
      spin: new Euler(...spin)
    };
    this.parts.push(p);
    if (label) this.labels.push({ obj, text: label[0], offset: new Vector3(...label[1]) });
    return obj;
  }
  explode(x) {
    for (const p of this.parts) {
      p.obj.position.copy(p.home).addScaledVector(p.dir, x);
      p.obj.rotation.set(p.homeRot.x + p.spin.x * x, p.homeRot.y + p.spin.y * x, p.homeRot.z + p.spin.z * x);
    }
    // Spinning parts (blades, whisks) keep their own running angle on top
    for (const s of this.spinners) s.obj.rotation[s.axis] += s.angle;
  }
}

// Radial wire guard of a stand fan, merged into one geometry
function fanGuardGeometry(dish) {
  const parts = [];
  const rim = new TorusGeometry(1.06, 0.024, 8, 96);
  parts.push(rim);
  for (const r of [0.42, 0.74]) {
    const ring = new TorusGeometry(r, 0.011, 6, 72);
    ring.translate(0, 0, dish * (1 - r / 1.06));
    parts.push(ring);
  }
  const n = 30;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const len = 0.86;
    const spoke = new CylinderGeometry(0.008, 0.008, len, 4);
    spoke.rotateZ(Math.PI / 2);
    spoke.rotateY(Math.atan2(dish * 0.8, len)); // lean the spoke into the dish
    spoke.translate(0.2 + len / 2, 0, dish * 0.45);
    spoke.rotateZ(a);
    parts.push(spoke);
  }
  return mergeGeometries(parts.map(g => g.toNonIndexed()));
}

export function buildFan(M) {
  const m = new Model("kipas", 3.62);
  const headY = 2.52;

  // Base with the speed knobs
  const base = new Group();
  base.add(mesh(new CylinderGeometry(0.8, 0.92, 0.16, 64), M.cream, 0, 0.08, 0));
  base.add(mesh(new CylinderGeometry(0.93, 0.93, 0.03, 64), M.dark, 0, 0.015, 0));
  const k1 = mesh(new CylinderGeometry(0.09, 0.1, 0.09, 24), M.yellow, 0.32, 0.2, 0.5);
  const k2 = mesh(new CylinderGeometry(0.07, 0.08, 0.07, 24), M.green, -0.05, 0.19, 0.58);
  base.add(k1, k2);
  m.part(base, [0, -0.7, 0.2], [0.2, 0, 0], ["Kaki", [0.95, 0.12, 0]]);

  // Pole: cream lower tube, chrome upper tube, green collar
  const pole = new Group();
  pole.add(mesh(new CylinderGeometry(0.075, 0.09, 1.3, 24), M.cream, 0, 0.81, 0));
  pole.add(mesh(new CylinderGeometry(0.1, 0.1, 0.07, 24), M.green, 0, 1.47, 0));
  pole.add(mesh(new CylinderGeometry(0.045, 0.045, 0.84, 16), M.chrome, 0, 1.88, 0));
  m.part(pole, [0, -0.32, 0], [0, 0, 0], ["Tiang", [0.12, 1.1, 0]]);

  // Motor housing behind the back guard
  const motor = new Group();
  const housing = mesh(new CylinderGeometry(0.33, 0.29, 0.56, 48), M.cream, 0, 0, 0);
  housing.rotation.x = Math.PI / 2;
  const cap = mesh(new SphereGeometry(0.29, 40, 20, 0, TAU, 0, Math.PI / 2), M.cream, 0, 0, -0.28);
  cap.rotation.x = -Math.PI / 2;
  cap.scale.y = 0.55;
  const collar = mesh(new CylinderGeometry(0.34, 0.34, 0.05, 48), M.green, 0, 0, 0.27);
  collar.rotation.x = Math.PI / 2;
  const neck = mesh(new CylinderGeometry(0.06, 0.07, 0.36, 16), M.dark, 0, -0.33, -0.12);
  motor.add(housing, cap, collar, neck);
  motor.position.set(0, headY, -0.42);
  m.part(motor, [0, 0.05, -1.55], [0, 0.4, 0], ["Dinamo", [0, 0.42, 0]]);

  // Guards
  const backGuard = mesh(fanGuardGeometry(-0.16), M.chrome, 0, headY, -0.1);
  m.part(backGuard, [0, 0, -0.75], [0, 0.25, 0], ["Jaring belakang", [0, 1.12, 0]]);

  const frontGuard = new Group();
  frontGuard.add(mesh(fanGuardGeometry(0.2), M.chrome));
  const badge = mesh(new CylinderGeometry(0.17, 0.17, 0.03, 40), M.cream, 0, 0, 0.2);
  badge.rotation.x = Math.PI / 2;
  const badgeRing = mesh(new TorusGeometry(0.17, 0.018, 8, 40), M.green, 0, 0, 0.215);
  frontGuard.add(badge, badgeRing);
  frontGuard.position.set(0, headY, 0.12);
  m.part(frontGuard, [0, 0, 1.75], [0, -0.3, 0], ["Jaring depan", [0, 1.12, 0]]);

  // Blades: three yellow translucent blades on a hub, they spin
  const blades = new Group();
  const shape = new Shape();
  shape.moveTo(0, 0.12);
  shape.bezierCurveTo(0.36, 0.18, 0.52, 0.66, 0.2, 0.9);
  shape.bezierCurveTo(0.04, 1.0, -0.22, 0.95, -0.24, 0.72);
  shape.bezierCurveTo(-0.27, 0.46, -0.12, 0.22, 0, 0.12);
  const bladeGeo = new ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.01, bevelSegments: 2, curveSegments: 20 });
  for (let i = 0; i < 3; i++) {
    const pivot = new Group();
    const b = new Mesh(bladeGeo, M.blade);
    b.rotation.y = 0.38;
    pivot.add(b);
    pivot.rotation.z = (i / 3) * TAU;
    blades.add(pivot);
  }
  const hub = mesh(new CylinderGeometry(0.15, 0.17, 0.12, 32), M.cream);
  hub.rotation.x = Math.PI / 2;
  const nose = mesh(new SphereGeometry(0.11, 24, 16), M.yellow, 0, 0, 0.07);
  nose.scale.z = 0.6;
  blades.add(hub, nose);
  blades.position.set(0, headY, 0.02);
  m.part(blades, [0, 0, 0.75], [0, 0, 0], ["Baling-baling", [0, -1.02, 0]]);
  m.spinners.push({ obj: blades, axis: "z", speed: 1, angle: 0 });
  m.fanBlades = blades;
  return m;
}

export function buildStove(M) {
  const m = new Model("kompor", 0.7);

  const body = mesh(new RoundedBoxGeometry(3.2, 0.42, 1.72, 4, 0.07), M.steel, 0, 0.21, 0);
  const strip = mesh(new RoundedBoxGeometry(3.0, 0.2, 0.04, 2, 0.015), M.green, 0, 0.22, 0.86);
  const bodyG = new Group();
  bodyG.add(body, strip);
  m.part(bodyG, [0, -0.9, 0], [0, 0, 0]);

  const top = mesh(new RoundedBoxGeometry(3.08, 0.04, 1.6, 2, 0.018), M.hob, 0, 0.44, 0);
  m.part(top, [0, 0.35, 0], [0.12, 0, 0]);

  // Front knobs
  for (const x of [-0.75, 0.75]) {
    const knob = new Group();
    const k = mesh(new CylinderGeometry(0.15, 0.17, 0.13, 32), M.cream);
    k.rotation.x = Math.PI / 2;
    const tick = mesh(new BoxGeometry(0.04, 0.17, 0.03), M.yellow, 0, 0.02, 0.07);
    knob.add(k, tick);
    knob.position.set(x, 0.22, 0.94);
    m.part(knob, [x * 0.25, -0.1, 1.2], [0, 0, x > 0 ? 1.4 : -1.4]);
  }

  // Burners with flames, and the pan supports above them
  m.flames = [];
  for (const x of [-0.78, 0.78]) {
    const burner = new Group();
    burner.add(mesh(new CylinderGeometry(0.36, 0.38, 0.06, 48), M.iron, 0, 0, 0));
    burner.add(mesh(new CylinderGeometry(0.21, 0.23, 0.06, 40), M.dark, 0, 0.06, 0));
    const flames = new Group();
    const n = 18;
    const fg = new ConeGeometry(0.035, 0.16, 8, 1, true);
    const cg = new ConeGeometry(0.018, 0.08, 6, 1, true);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const f = new Group();
      f.add(new Mesh(fg, M.flame));
      const core = new Mesh(cg, M.flameCore);
      core.position.y = -0.03;
      f.add(core);
      f.position.set(Math.cos(a) * 0.25, 0.1, Math.sin(a) * 0.25);
      f.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
      f.userData.phase = i * 1.7;
      flames.add(f);
    }
    burner.add(flames);
    m.flames.push(flames);
    burner.position.set(x, 0.49, -0.05);
    m.part(burner, [x * 0.2, 1.0, 0], [0, 0.6, 0]);

    const support = new Group();
    support.add(mesh(new TorusGeometry(0.46, 0.028, 8, 48), M.dark));
    support.children[0].rotation.x = Math.PI / 2;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.3;
      const prong = mesh(new BoxGeometry(0.3, 0.05, 0.05), M.dark, Math.cos(a) * 0.36, 0.05, Math.sin(a) * 0.36);
      prong.rotation.y = -a;
      support.add(prong);
    }
    support.position.set(x, 0.56, -0.05);
    m.part(support, [x * 0.3, 1.75, 0], [0, -0.5, 0]);
  }
  return m;
}

export function buildBlender(M) {
  const m = new Model("blender", 2.78);

  const base = new Group();
  base.add(mesh(new CylinderGeometry(0.6, 0.72, 0.9, 56), M.cream, 0, 0.45, 0));
  base.add(mesh(new CylinderGeometry(0.73, 0.73, 0.03, 56), M.dark, 0, 0.015, 0));
  const dial = mesh(new CylinderGeometry(0.12, 0.12, 0.07, 32), M.yellow, 0, 0.5, 0.66);
  dial.rotation.x = Math.PI / 2 - 0.12;
  base.add(dial);
  for (const x of [-0.3, 0.3]) {
    const btn = mesh(new RoundedBoxGeometry(0.16, 0.08, 0.06, 2, 0.02), M.green, x, 0.32, 0.67);
    btn.rotation.x = -0.12;
    base.add(btn);
  }
  m.part(base, [0, -0.8, 0], [0, 0, 0]);

  const collar = mesh(new CylinderGeometry(0.47, 0.5, 0.2, 48), M.dark, 0, 1.0, 0);
  m.part(collar, [0, 0.25, 0], [0, 0.6, 0]);

  // Glass jar, lathed from a profile
  const prof = [
    new Vector2(0.42, 1.08), new Vector2(0.5, 1.25), new Vector2(0.58, 1.8),
    new Vector2(0.62, 2.45), new Vector2(0.64, 2.56)
  ];
  const jar = new Group();
  jar.add(mesh(new LatheGeometry(prof, 64), M.glass));
  const handle = mesh(new TorusGeometry(0.36, 0.06, 12, 40, Math.PI), M.dark, 0.66, 1.84, 0);
  handle.rotation.z = -Math.PI / 2;
  jar.add(handle);
  m.part(jar, [0, 1.05, 0], [0, -0.5, 0]);

  // Blade assembly inside the jar, spins
  const blade = new Group();
  blade.add(mesh(new CylinderGeometry(0.05, 0.06, 0.12, 16), M.chrome));
  for (let i = 0; i < 2; i++) {
    const wing = mesh(new BoxGeometry(0.66, 0.02, 0.07), M.chrome);
    wing.rotation.y = i * (Math.PI / 2);
    wing.rotation.z = i ? 0.25 : -0.25;
    blade.add(wing);
  }
  blade.position.set(0, 1.18, 0);
  m.part(blade, [0, 0.55, 0.15], [0, 0, 0]);
  m.spinners.push({ obj: blade, axis: "y", speed: 1.6, angle: 0 });

  const lid = new Group();
  lid.add(mesh(new CylinderGeometry(0.67, 0.65, 0.1, 56), M.dark));
  lid.add(mesh(new CylinderGeometry(0.15, 0.17, 0.12, 32), M.yellow, 0, 0.1, 0));
  lid.position.set(0, 2.6, 0);
  m.part(lid, [0, 1.85, 0], [0.4, 0, 0]);
  return m;
}

function whiskGeometry() {
  const parts = [];
  const shaft = new CylinderGeometry(0.03, 0.03, 0.78, 10);
  shaft.translate(0, 1.04, 0);
  parts.push(shaft);
  for (let i = 0; i < 4; i++) {
    const loop = new TorusGeometry(0.19, 0.014, 6, 40);
    loop.scale(1, 2.0, 1);
    loop.rotateY((i / 4) * Math.PI);
    loop.translate(0, 0.38, 0);
    parts.push(loop);
  }
  return mergeGeometries(parts.map(g => g.toNonIndexed()));
}

export function buildMixer(M) {
  const m = new Model("mixer", 2.95);

  const body = new Group();
  const shell = mesh(new CapsuleGeometry(0.42, 1.5, 10, 32), M.cream);
  shell.rotation.z = Math.PI / 2;
  shell.scale.set(0.9, 1, 1);
  body.add(shell);
  const eject = mesh(new RoundedBoxGeometry(0.2, 0.08, 0.14, 2, 0.03), M.green, 0.5, 0.4, 0.06);
  body.add(eject);
  body.position.set(0, 1.78, 0);
  m.part(body, [0, 0.25, 0], [0, 0, 0]);

  const handle = new Group();
  const arc = mesh(new TorusGeometry(0.62, 0.12, 16, 56, Math.PI), M.green);
  arc.scale.set(1.15, 0.95, 1);
  const slider = mesh(new RoundedBoxGeometry(0.28, 0.08, 0.16, 2, 0.03), M.yellow, -0.1, 0.66, 0);
  slider.rotation.z = 0.12;
  handle.add(arc, slider);
  handle.position.set(0, 2.13, 0);
  m.part(handle, [0, 1.05, 0], [0, 0, 0.3]);

  const wg = whiskGeometry();
  for (const x of [-0.27, 0.27]) {
    const w = mesh(wg, M.chrome, x, 0, 0.02);
    m.part(w, [x * 1.6, -1.1, 0], [0, 0, x > 0 ? -0.3 : 0.3]);
    m.spinners.push({ obj: w, axis: "y", speed: x > 0 ? 1.4 : -1.4, angle: 0 });
  }
  return m;
}
