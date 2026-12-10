// Scroll effects for the sections below the 3D story
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

const CHAPTERS = ["Etalase", "Kipas angin", "Kompor gas", "Blender", "Mixer", "Sparepart", "Service"];

export async function initPage({ reduced, finePointer, nextTask }) {
  document.documentElement.classList.add("has-page-js");
  rail(reduced);
  await nextTask();
  dock();
  // Each section's effects are set up about one screen before it scrolls into view,
  // so loading the page only does the work for the first screen
  whenNear("produk", s => { reveals(reduced, s); shelf(reduced); brands(reduced); });
  whenNear("pesan", s => { reveals(reduced, s); nota(reduced, finePointer); });
  whenNear("lokasi", s => { reveals(reduced, s); shutter(reduced); });
}

function whenNear(id, setup) {
  const section = document.getElementById(id);
  if (!section) return;
  const io = new IntersectionObserver(([en]) => {
    if (!en.isIntersecting) return;
    io.disconnect();
    setup(section);
  }, { rootMargin: "100% 0px" });
  io.observe(section);
}

// Headlines: each word rises out of its own mask, once
function reveals(reduced, scope) {
  if (reduced) return;
  scope.querySelectorAll("[data-reveal]").forEach(el => {
    const words = el.textContent.trim().split(/\s+/);
    el.textContent = "";
    const inner = words.map((w, i) => {
      const mask = document.createElement("span");
      mask.className = "rw";
      const span = document.createElement("span");
      span.textContent = w;
      mask.appendChild(span);
      el.appendChild(mask);
      if (i < words.length - 1) el.appendChild(document.createTextNode(" "));
      return span;
    });
    gsap.from(inner, {
      yPercent: 110, duration: 0.9, ease: "power3.out", stagger: 0.07,
      scrollTrigger: { trigger: el, start: "top 88%", once: true }
    });
  });
}

// Shelf: a curved shelf that turns as you pass (desktop), a swipe carousel (phone)
function shelf(reduced) {
  const row = document.getElementById("rak");
  if (!row) return;
  const boxes = [...row.querySelectorAll(".box")];
  const phone = window.matchMedia("(max-width: 720px)");
  let settle = 0;

  function arc() {
    const mid = (boxes.length - 1) / 2;
    boxes.forEach((b, i) => {
      b.style.setProperty("--o", String(i - mid));
      b.style.setProperty("--ao", String(Math.abs(i - mid)));
    });
  }
  function coverflow() {
    const rc = row.getBoundingClientRect();
    const mid = rc.left + rc.width / 2;
    boxes.forEach(b => {
      const r = b.getBoundingClientRect();
      const o = Math.max(-2, Math.min(2, (r.left + r.width / 2 - mid) / r.width));
      b.style.setProperty("--o", o.toFixed(3));
      b.style.setProperty("--ao", Math.abs(o).toFixed(3));
    });
  }
  function centre(box, smooth) {
    const left = box.offsetLeft - (row.clientWidth - box.offsetWidth) / 2;
    row.scrollTo({ left, behavior: smooth && !reduced ? "smooth" : "auto" });
  }
  // On a phone the box that comes to rest in the middle becomes the chosen one
  function pickMiddle() {
    let best = null, d = Infinity;
    boxes.forEach(b => {
      const o = Math.abs(parseFloat(b.style.getPropertyValue("--o")) || 0);
      if (o < d) { d = o; best = b; }
    });
    if (best && best.getAttribute("aria-pressed") !== "true") best.click();
  }
  function layout() {
    row.style.removeProperty("--turn");
    if (phone.matches) {
      const chosen = boxes.find(b => b.getAttribute("aria-pressed") === "true") || boxes[0];
      centre(chosen, false);
      coverflow();
    } else {
      arc();
    }
  }

  row.addEventListener("scroll", () => {
    if (!phone.matches) return;
    requestAnimationFrame(coverflow);
    clearTimeout(settle);
    settle = setTimeout(pickMiddle, 160);
  }, { passive: true });
  row.addEventListener("click", e => {
    const b = e.target.closest(".box");
    if (b && phone.matches) centre(b, true);
  });
  phone.addEventListener("change", layout);
  layout();

  if (!reduced) {
    ScrollTrigger.create({
      trigger: ".shelf", start: "top bottom", end: "bottom top",
      onUpdate: s => {
        if (!phone.matches) row.style.setProperty("--turn", `${((0.5 - s.progress) * 26).toFixed(2)}deg`);
      }
    });
  }
}

// Brand names slide across as the section scrolls by
function brands(reduced) {
  const wrap = document.querySelector(".brands");
  const list = wrap?.querySelector(".brand-list");
  if (!list || reduced) return;
  list.classList.add("is-sliding");
  gsap.fromTo(list,
    { x: () => wrap.clientWidth * 0.2 },
    {
      x: () => -(list.scrollWidth - wrap.clientWidth),
      ease: "none",
      scrollTrigger: { trigger: wrap, start: "top bottom", end: "bottom top", scrub: 0.4, invalidateOnRefresh: true }
    });
}

// The paper note tips onto the wall as you arrive, then leans towards the mouse
function nota(reduced, finePointer) {
  const wrap = document.querySelector(".nota-wrap");
  const paper = wrap?.querySelector(".nota");
  if (!paper || reduced) return;
  gsap.fromTo(wrap,
    { transformPerspective: 1200, rotationX: 28, rotationZ: -5, y: 96, opacity: 0 },
    {
      rotationX: 0, rotationZ: 0, y: 0, opacity: 1, ease: "power2.out",
      scrollTrigger: { trigger: ".order", start: "top 90%", end: "top 40%", scrub: 0.6 }
    });
  if (!finePointer) return;
  const rx = gsap.quickTo(paper, "rotationX", { duration: 0.6, ease: "power3.out" });
  const ry = gsap.quickTo(paper, "rotationY", { duration: 0.6, ease: "power3.out" });
  wrap.addEventListener("pointermove", e => {
    const r = wrap.getBoundingClientRect();
    ry(((e.clientX - r.left) / r.width - 0.5) * 10);
    rx(-((e.clientY - r.top) / r.height - 0.5) * 8);
  });
  wrap.addEventListener("pointerleave", () => { rx(0); ry(0); });
}

// Page rail: fill line, section dots and a fan that turns with the scroll
function rail(reduced) {
  const nav = document.querySelector(".prog");
  if (!nav) return;
  const links = [...nav.querySelectorAll("a")];
  const first = links[0].querySelector("span");
  const fan = nav.querySelector(".prog-fan");
  const targets = links.map(a => document.getElementById(a.dataset.sec === "toko" ? "toko" : a.dataset.sec));
  let tops = [];
  let height = 0;

  function measure() {
    height = nav.clientHeight;
    tops = targets.map((el, i) => i === 0 ? 0 : el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.4);
    links.forEach((a, i) => { a.style.top = `${(i / (links.length - 1)) * height}px`; });
  }
  function update() {
    const y = window.scrollY;
    const end = document.documentElement.scrollHeight - window.innerHeight;
    let pos = 0;
    for (let i = 0; i < tops.length; i++) {
      if (y < tops[i]) break;
      const next = tops[i + 1];
      pos = next === undefined ? i : i + Math.min(1, (y - tops[i]) / Math.max(1, next - tops[i]));
    }
    if (y >= end - 2) pos = tops.length - 1;
    const f = pos / (links.length - 1);
    nav.style.setProperty("--fill", f.toFixed(4));
    fan.style.setProperty("--tip", `${(f * height).toFixed(1)}px`);
    if (!reduced) fan.style.setProperty("--spin", `${(y * 0.45).toFixed(1)}deg`);
    const cur = Math.min(links.length - 1, Math.floor(pos + 0.02));
    links.forEach((a, i) => {
      a.classList.toggle("passed", i < pos - 0.02);
      a.toggleAttribute("aria-current", i === cur);
    });
    if (cur > 0) first.textContent = CHAPTERS[0];
  }

  document.addEventListener("story:chapter", e => {
    if (window.scrollY < (tops[1] ?? Infinity)) first.textContent = CHAPTERS[e.detail] || CHAPTERS[0];
  });
  ScrollTrigger.create({ start: 0, end: "max", onUpdate: update, onRefresh: () => { measure(); update(); } });
  measure();
  update();
}

// The rolling door over the map rolls up as the shop front comes into view
function shutter(reduced) {
  const door = document.querySelector(".shutter");
  if (!door) return;
  if (reduced) { door.style.transform = "translateY(-101%)"; return; }
  gsap.fromTo(door, { yPercent: 0 }, {
    yPercent: -101, ease: "none",
    scrollTrigger: { trigger: ".sf-window", start: "top 88%", end: "top 45%", scrub: 0.5 }
  });
}

// Phone dock: appears once the opening buttons are scrolled away,
// steps aside while someone is typing in the form
function dock() {
  const root = document.documentElement;
  const opening = document.querySelector(".ch-intro .sign-actions");
  let past = !opening, typing = false;
  const sync = () => root.classList.toggle("dock-on", past && !typing);
  if (opening) {
    new IntersectionObserver(([en]) => {
      past = !en.isIntersecting && en.boundingClientRect.top < 0;
      sync();
    }).observe(opening);
  }
  const field = el => el.matches?.("input[type=text], textarea, select");
  document.addEventListener("focusin", e => { if (field(e.target)) { typing = true; sync(); } });
  document.addEventListener("focusout", e => { if (field(e.target)) { typing = false; sync(); } });
  sync();
}
