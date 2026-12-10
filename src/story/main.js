import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { initPage } from "./page.js";

gsap.registerPlugin(ScrollTrigger);

const story = document.querySelector("[data-story]");
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

// Start-up runs in small separate tasks, so the page never freezes for long
const nextTask = () => (globalThis.scheduler?.yield ? globalThis.scheduler.yield() : new Promise(r => setTimeout(r, 0)));

// Smooth scrolling for wheel and trackpad. Touch keeps native scrolling.
let lenis = null;
function startSmoothScroll() {
  if (reduced) return;
  lenis = new Lenis({ lerp: 0.1, autoRaf: false });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

// In-page links: smooth scroll, then move keyboard focus to the target.
// Story chapters are centred on screen so their text is fully visible.
document.addEventListener("click", e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || !lenis || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const id = a.getAttribute("href").slice(1);
  const target = id ? document.getElementById(id) : null;
  if (!target) return;
  e.preventDefault();
  const offset = target.classList.contains("ch") ? (target.offsetHeight - window.innerHeight) / 2 : 0; // sections carry their own scroll-margin-top
  // A section drawn for the first time mid-scroll can move the target a little: land, then settle
  lenis.scrollTo(target, { offset, duration: 1.2, onComplete: () => lenis.scrollTo(target, { offset, duration: 0.4 }) });
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
  history.pushState(null, "", `#${id}`);
});

(async function boot() {
  await nextTask();
  startSmoothScroll();
  await nextTask();
  if (story) initStory();
  await nextTask();
  await initPage({ reduced, finePointer, nextTask });
  ScrollTrigger.refresh();
  // When a skipped section is drawn its real height replaces the placeholder: re-measure
  let refreshSoon = 0;
  document.querySelectorAll("#produk, #pesan, #lokasi, .foot").forEach(el =>
    el.addEventListener("contentvisibilityautostatechange", () => {
      clearTimeout(refreshSoon);
      refreshSoon = setTimeout(() => ScrollTrigger.refresh(), 120);
    }));
})();

function initStory() {
  const canvas = story.querySelector(".stage-canvas");
  const labelLayer = story.querySelector(".stage-labels");
  const chapters = [...story.querySelectorAll("[data-ch]")];
  const hint = story.querySelector(".stage-hint");

  // Cheap WebGL check now; the heavy 3D setup waits until the browser is idle,
  // so the first screen can be read and tapped straight away
  const probe = document.createElement("canvas");
  const gl = probe.getContext("webgl2") || probe.getContext("webgl");
  if (!gl) return; // CSS fallback drawing stays
  // Software rendering (no GPU) would make the 3D stutter: keep the drawing instead
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return;
  document.documentElement.classList.add("has-webgl");
  if (hint) hint.textContent = finePointer ? "Tarik barangnya untuk memutar" : "Geser barangnya untuk memutar";

  // Chapter copy fades through as it passes the stage
  if (!reduced) {
    chapters.forEach((ch, i) => {
      const copy = ch.querySelector(".ch-copy");
      const tl = gsap.timeline({ scrollTrigger: { trigger: ch, start: "top bottom", end: "bottom top", scrub: true } });
      if (i === 0) {
        tl.to(copy, { opacity: 1, duration: 0.5 }).to(copy, { opacity: 0, y: -56, duration: 0.5, ease: "power1.in" });
      } else {
        tl.fromTo(copy, { opacity: 0, y: 56 }, { opacity: 1, y: 0, duration: 0.32, ease: "power2.out" })
          .to(copy, { opacity: 1, duration: 0.36 })
          .to(copy, { opacity: 0, y: -56, duration: 0.32, ease: "power1.in" });
      }
    });
  }

  // three.js lives in its own file: fetched right away, read in a separate task
  const stageModule = import("./stage.js");
  const idle = window.requestIdleCallback || (fn => setTimeout(fn, 1));
  idle(() => { startStage(); }, { timeout: 700 });

  async function startStage() {
  let stage = null;
  try {
    const { createStage } = await stageModule;
    stage = await createStage({ canvas, labelLayer, reduced });
  } catch (e) {
    stage = null; // network or GPU trouble: the drawing stays
  }
  if (!stage) { document.documentElement.classList.remove("has-webgl"); return; }
  await stage.ready;
  // The fan assembles itself once it is ready to draw
  if (!reduced) gsap.to(stage.state, { intro: 0, duration: 1.9, ease: "power3.out" });

  // Tabbing into a chapter centres it, so its faded-in copy is fully shown
  story.addEventListener("focusin", e => {
    const ch = e.target.closest("[data-ch]");
    if (!ch || !lenis) return;
    lenis.scrollTo(centres[chapters.indexOf(ch)], { duration: 0.6 });
  });

  // Story position: 0 when the intro is centred, k when chapter k is centred
  let centres = [];
  function measure() {
    centres = chapters.map(ch => {
      const r = ch.getBoundingClientRect();
      return window.scrollY + r.top + r.height / 2 - window.innerHeight / 2;
    });
  }
  function storyPos() {
    const y = window.scrollY;
    if (y <= centres[0]) return 0;
    for (let i = 0; i < centres.length - 1; i++) {
      if (y <= centres[i + 1]) return i + (y - centres[i]) / (centres[i + 1] - centres[i]);
    }
    return centres.length - 1;
  }

  let active = -1;
  function update() {
    const p = storyPos();
    stage.setTarget(p);
    const idx = Math.round(p);
    if (idx !== active) {
      active = idx;
      document.dispatchEvent(new CustomEvent("story:chapter", { detail: idx }));
    }
    if (hint) hint.classList.toggle("is-hidden", p > 0.35);
  }

  ScrollTrigger.create({
    trigger: story, start: "top bottom", end: "bottom top",
    onUpdate: update,
    onRefresh: () => { measure(); stage.resize(); update(); }
  });
  window.addEventListener("resize", () => stage.resize());

  // Drag (mouse) or sideways swipe (touch) spins the object
  let down = null;
  story.addEventListener("pointerdown", e => {
    if (e.button !== 0 || e.target.closest("a, button, input, select, textarea, .ch-copy")) return;
    down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, axis: null };
  });
  window.addEventListener("pointermove", e => {
    if (finePointer && !down) {
      stage.state.pointerX = e.clientX / window.innerWidth - 0.5;
      stage.state.pointerY = e.clientY / window.innerHeight - 0.5;
    }
    if (!down || e.pointerId !== down.id) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (!down.axis && Math.hypot(dx, dy) > 6) down.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    if (down.axis !== "x") return;
    const now = performance.now();
    const dt = Math.max(1, now - down.t) / 1000;
    const da = dx * 0.009;
    stage.state.dragging = true;
    stage.state.drag += da;
    stage.state.dragVel = da / dt;
    down.x = e.clientX; down.y = e.clientY; down.t = now;
  });
  const release = () => { down = null; stage.state.dragging = false; };
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);

  // Fast scrolling briefly spins the running parts harder
  if (lenis) lenis.on("scroll", ({ velocity }) => { if (Math.abs(velocity) > 8) stage.kick(0.04); });

  // Render only while the story is on screen and the tab is visible
  let onScreen = true;
  new IntersectionObserver(([en]) => { onScreen = en.isIntersecting; }, { rootMargin: "100px" }).observe(story);
  let last = performance.now();
  gsap.ticker.add(() => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (onScreen && !document.hidden) stage.frame(dt);
  });

  measure();
  stage.resize();
  update();
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  }
}
