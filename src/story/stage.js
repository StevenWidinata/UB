import {
  WebGLRenderer, Scene, PerspectiveCamera, PMREMGenerator, DirectionalLight, HemisphereLight,
  ACESFilmicToneMapping, SRGBColorSpace, WebGLRenderTarget, HalfFloatType, Mesh, PlaneGeometry, MeshBasicMaterial, CanvasTexture,
  Group, Vector3, MathUtils
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { makeMaterials, buildFan, buildStove, buildBlender, buildMixer } from "./models.js";

const smooth = t => t * t * (3 - 2 * t);
const clamp01 = v => Math.min(1, Math.max(0, v));

// Keyframes per model over the story position p (0 = intro … 6 = service).
// Each key is [p, visible 0..1, explode 0..1, yaw in radians].
function around(k, yaw) {
  return [[-9, 0, 1, yaw - 0.7], [k - 0.55, 0, 1, yaw - 0.7], [k - 0.15, 1, 0, yaw - 0.1],
    [k + 0.2, 1, 0, yaw + 0.12], [k + 0.5, 0, 1, yaw + 0.5], [99, 0, 1, yaw + 0.5]];
}
const KEYS = {
  kipas: [
    [-9, 1, 0, -0.22], [0, 1, 0, -0.22], [0.75, 1, 0, -0.85], [1.2, 1, 0, -1.0],
    [1.5, 0, 1, -1.4], [4.45, 0, 1, -0.4], [4.85, 1, 0.8, -0.95], [5.22, 1, 0.8, -1.05],
    [5.75, 1, 0, -0.4], [99, 1, 0, -0.32]
  ],
  kompor: around(2, 0.3),
  blender: around(3, -0.35),
  mixer: around(4, 0.4)
};
// Stove is wide and flat, so it is tipped towards the camera
const TILT = { kipas: 0, kompor: 0.5, blender: 0, mixer: 0.05 };

function sample(keys, p) {
  let i = 0;
  while (i < keys.length - 2 && p > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1];
  const t = smooth(clamp01((p - a[0]) / (b[0] - a[0])));
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
}

// Reflections (what makes chrome and steel look metallic) come from a room
// scene blurred by PMREMGenerator. Almost all of their cost is shader compiling,
// which normally blocks the page. Here every shader involved is compiled in the
// background first (KHR_parallel_shader_compile via compileAsync), so the real
// build afterwards only draws. Uses two private PMREMGenerator members
// (_renderCube, _boxMesh): three is pinned to 0.187.0 in package.json.
async function buildReflections(renderer) {
  const room = new RoomEnvironment();
  const pmrem = new PMREMGenerator(renderer);
  // Shaders are keyed on the output: compile them for an off-screen half-float target, as PMREM uses
  const offscreen = new WebGLRenderTarget(4, 4, { type: HalfFloatType });
  const cam = new PerspectiveCamera(90, 1, 0.1, 100);
  const compileOffscreen = obj => {
    renderer.setRenderTarget(offscreen);
    const done = renderer.compileAsync(obj, cam);
    renderer.setRenderTarget(null);
    return done;
  };
  try {
    await compileOffscreen(room);
    // Dry run: lets PMREM create its blur shaders without drawing with them
    const used = new Set();
    const draw = pmrem._renderCube;
    pmrem._renderCube = (target, lod, material) => { used.add(material); };
    pmrem.fromScene(room, 0.04).dispose();
    pmrem._renderCube = draw;
    const box = pmrem._boxMesh;
    for (const material of used) {
      box.material = material;
      await compileOffscreen(box);
    }
  } catch (e) {
    // If the internals ever change, fall back to the plain (blocking) build
  }
  const env = pmrem.fromScene(room, 0.04).texture;
  pmrem.dispose();
  offscreen.dispose();
  return env;
}

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(6,20,14,0.55)");
  r.addColorStop(0.55, "rgba(6,20,14,0.22)");
  r.addColorStop(1, "rgba(6,20,14,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

// Give the browser a moment to handle input between build steps
const breathe = () => (globalThis.scheduler?.yield ? globalThis.scheduler.yield() : new Promise(r => setTimeout(r, 0)));

export async function createStage({ canvas, labelLayer, reduced }) {
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (e) {
    return null;
  }
  if (!renderer.getContext()) return null;

  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  await breathe();
  scene.environment = await buildReflections(renderer);
  scene.environmentIntensity = 0.85;

  const key = new DirectionalLight(0xfff1d6, 1.6);
  key.position.set(4, 6, 5);
  const rim = new DirectionalLight(0xcfe8dc, 1.1);
  rim.position.set(-5, 3, -4);
  scene.add(key, rim, new HemisphereLight(0xf4efe0, 0x0e2a1f, 0.5));

  const camera = new PerspectiveCamera(30, 1, 0.1, 60);
  camera.position.set(0, 1.1, 11);
  camera.lookAt(0, 0.05, 0);

  const M = makeMaterials();
  const models = [];
  for (const build of [buildFan, buildStove, buildBlender, buildMixer]) {
    await breathe();
    models.push(build(M));
  }
  const anchor = new Group();   // placed on the right (desktop) or top (phone)
  const turn = new Group();     // drag / pointer rotation
  anchor.add(turn);
  scene.add(anchor);

  const shadowMat = new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false });
  for (const m of models) {
    m.root.rotation.x = TILT[m.name];
    const sh = new Mesh(new PlaneGeometry(1, 1), shadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = -m.height / 2 + 0.005;
    const w = m.name === "kompor" ? 4.2 : m.name === "mixer" ? 2.6 : 2.4;
    sh.scale.set(w, m.name === "kompor" ? 2.6 : w * 0.9, 1);
    m.root.add(sh);
    m.shadow = sh;
    turn.add(m.root);
  }
  const fan = models[0];

  // Exploded view labels (fan parts)
  const labelEls = fan.labels.map(l => {
    const el = document.createElement("span");
    el.className = "part-label";
    el.textContent = l.text;
    labelLayer.appendChild(el);
    return { ...l, el };
  });

  const state = {
    p: 0, target: 0, intro: reduced ? 0 : 1,
    drag: 0, dragVel: 0, dragging: false,
    tiltX: 0, tiltY: 0, pointerX: 0, pointerY: 0,
    w: 1, h: 1, t: 0, boost: 0
  };

  // Quality: cheap devices start at a lower resolution, and any device that
  // keeps dropping frames steps down again (at most twice)
  const lowEnd = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  let dprCap = lowEnd ? 1.25 : 2;
  let slowSum = 0, slowN = 0, steps = 0;
  function watchFrames(dt) {
    if (steps >= 2 || state.t < 1.5) return;
    slowSum += dt; slowN++;
    if (slowN < 90) return;
    if (slowSum / slowN > 1 / 40) {
      steps++;
      dprCap = Math.max(1, dprCap * 0.7);
      resize();
    }
    slowSum = 0; slowN = 0;
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    state.w = w; state.h = h;
    const dpr = Math.min(window.devicePixelRatio || 1, w < 720 ? Math.min(1.75, dprCap) : dprCap);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const visH = 2 * camera.position.z * Math.tan(MathUtils.degToRad(camera.fov / 2));
    const visW = visH * camera.aspect;
    if (camera.aspect > 1.05) {
      anchor.position.set(visW * 0.22, -0.15, 0);
      anchor.scale.setScalar(Math.min(1.04, (visH * 0.6) / 3.6, (visW * 0.42) / 3.4));
    } else {
      // Phone / portrait: object in the upper part, copy panel below
      anchor.position.set(0, visH * 0.15, 0);
      anchor.scale.setScalar(Math.min(0.95, (visW * 0.8) / 3.5, (visH * 0.46) / 3.6));
    }
  }

  const v3 = new Vector3();
  function placeLabels(amount) {
    for (const l of labelEls) {
      if (amount < 0.02) { l.el.style.opacity = "0"; continue; }
      // Anchor in the part's parent space, so a spinning part's label stays put
      l.obj.parent.localToWorld(v3.copy(l.obj.position).add(l.offset));
      v3.project(camera);
      const x = (v3.x * 0.5 + 0.5) * state.w;
      const y = (-v3.y * 0.5 + 0.5) * state.h;
      // Keep the label inside the screen edge
      const lw = l.w || (l.w = l.el.offsetWidth + 18);
      const cx = Math.min(x, state.w - lw - 12);
      l.el.style.opacity = String(amount);
      l.el.style.transform = `translate(${cx.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }

  function frame(dt) {
    state.t += dt;
    watchFrames(dt);
    // Ease the story position towards the scroll target
    const k = reduced ? 1 : 1 - Math.exp(-dt * 7);
    state.p += (state.target - state.p) * k;
    const p = reduced ? Math.round(state.target) : state.p;

    // Drag inertia, then drift back to the composed angle
    if (!state.dragging) {
      state.drag += state.dragVel * dt;
      state.dragVel *= Math.exp(-dt * 3.2);
      if (Math.abs(state.dragVel) < 0.15) state.drag *= Math.exp(-dt * 0.9);
    }
    state.tiltX += (state.pointerY * 0.1 - state.tiltX) * (1 - Math.exp(-dt * 4));
    state.tiltY += (state.pointerX * 0.16 - state.tiltY) * (1 - Math.exp(-dt * 4));
    turn.rotation.set(state.tiltX, state.drag + state.tiltY, 0);
    state.boost *= Math.exp(-dt * 2);

    for (const m of models) {
      let [vis, ex, yaw] = sample(KEYS[m.name], p);
      if (m === fan && p < 1) ex = Math.max(ex, state.intro);
      if (reduced && m !== fan) ex = vis > 0.5 ? 0 : 1;
      const s = 1 - Math.pow(1 - vis, 3);
      m.root.visible = vis > 0.01;
      m.root.scale.setScalar(Math.max(0.0001, s));
      m.root.rotation.y = yaw;
      m.shadow.visible = ex < 0.4;
      m.explode(ex * (1 + 2.2 * (1 - vis)));

      // Running parts: fan blades, blender blade, whisks
      const on = (1 - ex) * vis;
      let speed = m === fan ? 5 + 9 * clamp01(p - 5.4) : 9;
      if (reduced) speed = 0;
      for (const sp of m.spinners) sp.angle += dt * speed * sp.speed * on * (1 + state.boost);
      if (m.flames) {
        for (const g of m.flames) {
          g.visible = on > 0.6;
          if (!reduced) g.children.forEach(f => {
            f.scale.y = 0.85 + 0.25 * Math.sin(state.t * 18 + f.userData.phase);
          });
        }
      }
    }

    // Labels belong to the exploded fan only
    placeLabels(clamp01(1 - Math.abs(p - 5) / 0.32));
    renderer.render(scene, camera);
  }

  // Compile shaders in parallel where the browser supports it, before the first frame
  const ready = (renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve()).catch(() => {});

  return {
    state, resize, frame, ready,
    setTarget(p) { state.target = p; },
    kick(v) { state.boost = Math.min(2, state.boost + v); },
    dispose() { renderer.dispose(); }
  };
}
