import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { createStage } from "./stage.js";

gsap.registerPlugin(ScrollTrigger);

const story = document.querySelector("[data-story]");
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

// Smooth scrolling for wheel and trackpad. Touch keeps native scrolling.
let lenis = null;
if (!reduced) {
  lenis = new Lenis({ lerp: 0.1, anchors: { offset: -64 }, autoRaf: false });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

if (story) initStory();

function initStory() {
  const canvas = story.querySelector(".stage-canvas");
  const labelLayer = story.querySelector(".stage-labels");
  const chapters = [...story.querySelectorAll("[data-ch]")];
  const railLinks = [...story.querySelectorAll(".rail a")];
  const hint = story.querySelector(".stage-hint");

  const stage = createStage({ canvas, labelLayer, reduced });
  if (!stage) return; // no WebGL: the CSS fallback drawing stays
  document.documentElement.classList.add("has-webgl");
  if (hint) hint.textContent = finePointer ? "Tarik barangnya untuk memutar" : "Geser barangnya untuk memutar";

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
      railLinks.forEach((a, i) => a.toggleAttribute("aria-current", i === idx));
    }
    if (hint) hint.classList.toggle("is-hidden", p > 0.35);
  }

  ScrollTrigger.create({
    trigger: story, start: "top bottom", end: "bottom top",
    onUpdate: update,
    onRefresh: () => { measure(); stage.resize(); update(); }
  });
  window.addEventListener("resize", () => stage.resize());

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

    // Opening: the wordmark letters rise and the fan assembles itself once
    const letters = story.querySelectorAll(".sign-name .ltr");
    gsap.from(letters, { yPercent: 110, duration: 0.9, ease: "power3.out", stagger: 0.045, delay: 0.1 });
    gsap.to(stage.state, { intro: 0, duration: 1.9, ease: "power3.out", delay: 0.15 });
  }

  // Rail links scroll smoothly to their chapter
  railLinks.forEach((a, i) => a.addEventListener("click", e => {
    if (!lenis) return;
    e.preventDefault();
    lenis.scrollTo(centres[i], { duration: 1.4 });
    history.replaceState(null, "", a.getAttribute("href"));
  }));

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
