(() => {
  const WA = "628159908547";
  const waLink = (text) => `https://wa.me/${WA}?text=${encodeURIComponent(text)}`;

  // Line drawings on the cardboard boxes, one per category
  const ICON = {
    kompor: '<rect x="6" y="34" width="52" height="16" rx="3"/><ellipse cx="20" cy="28" rx="10" ry="3"/><ellipse cx="44" cy="28" rx="10" ry="3"/><path d="M11 28l-2 6M29 28l2 6M35 28l-2 6M53 28l2 6"/><circle cx="20" cy="42" r="3"/><circle cx="44" cy="42" r="3"/>',
    kipas: '<circle cx="32" cy="22" r="16"/><circle cx="32" cy="22" r="3"/><path d="M32 19c-2-6 1-10 5-11 2 4 0 8-5 11ZM35 23c6-1 9 1 10 5-4 2-8 0-10-5ZM30 25c0 6-3 9-7 9-1-4 2-8 7-9ZM29 21c-6 0-9-3-9-7 4-1 8 2 9 7Z"/><path d="M32 38v16M22 58c0-2 4-3 10-3s10 1 10 3z"/>',
    blender: '<path d="M21 12h22l-4 26H25z"/><path d="M20 8h24v4H20z"/><path d="M27 20h10M28 27h8"/><path d="M22 38h20l3 16H19z"/><circle cx="32" cy="46" r="2.5"/>',
    mixer: '<path d="M10 26c0-6 4-9 10-9h26c6 0 9 3 9 8v2c0 5-3 7-8 7H18c-5 0-8-3-8-8Z"/><path d="M20 17c2-6 7-9 14-9s11 3 13 9"/><path d="M26 34v14M38 34v14"/><path d="M26 48c-4 0-6 3-4 7 1 2 3 2 4 0M26 48c4 0 6 3 4 7-1 2-3 2-4 0M38 48c-4 0-6 3-4 7 1 2 3 2 4 0M38 48c4 0 6 3 4 7-1 2-3 2-4 0"/>',
    sparepart: '<circle cx="26" cy="30" r="7"/><path d="M26 15v5M26 40v5M11 30h5M36 30h5M15.4 19.4l3.5 3.5M33.1 37.1l3.5 3.5M15.4 40.6l3.5-3.5M33.1 22.9l3.5-3.5"/><path d="M42 44l10 10M46 40l-6 6 4 4 6-6"/><path d="M44 12h10v8a5 5 0 0 1-10 0z"/><path d="M47 8v4M51 8v4M49 25v6"/>'
  };

  const KATEGORI = [
    { id: "kompor", nama: "Kompor gas", h: "low" },
    { id: "kipas", nama: "Kipas angin", h: "tall" },
    { id: "blender", nama: "Blender", h: "mid" },
    { id: "mixer", nama: "Mixer", h: "low" },
    { id: "sparepart", nama: "Sparepart", h: "mid" }
  ];
  const MEREK = ["Philips", "Cosmos", "Miyako", "Maspion", "Getra", "Victon", "Emstar", "Zeppelin", "Hock"];

  // Shelf
  const rak = document.getElementById("rak");
  rak.innerHTML = KATEGORI.map(k => `
    <button type="button" class="box" data-id="${k.id}" data-h="${k.h}" aria-pressed="false">
      <span class="box-face">
        <span class="box-tag" aria-hidden="true"></span>
        <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k.id]}</svg>
        <span class="box-label">${k.nama}</span>
      </span>
    </button>`).join("");

  const pJudul = document.getElementById("pilihan-judul");
  const pTeks = document.getElementById("pilihan-teks");
  const pWa = document.getElementById("pilihan-wa");
  const pNota = document.getElementById("pilihan-nota");

  function pilih(id) {
    const k = KATEGORI.find(x => x.id === id);
    rak.querySelectorAll(".box").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
    const lower = k.nama.toLowerCase();
    pJudul.textContent = k.nama;
    pTeks.textContent = k.id === "sparepart"
      ? "Sebutkan barang dan mereknya, kami cek sparepart yang cocok."
      : `Tanyakan model ${lower} yang ada, stok dan harga terbaru. Rusak? Bisa juga diservice.`;
    pWa.textContent = k.id === "sparepart" ? "Tanya sparepart" : `Tanya stok ${lower}`;
    pWa.href = waLink(k.id === "sparepart"
      ? "Halo Toko Usaha Baru, saya mau tanya sparepart untuk: "
      : `Halo Toko Usaha Baru, saya mau tanya stok dan harga ${lower}.`);
    pNota.dataset.id = id;
  }
  rak.addEventListener("click", e => {
    const b = e.target.closest(".box");
    if (b) pilih(b.dataset.id);
  });
  pilih("kipas");

  // Order note
  const form = document.getElementById("form");
  const barang = document.getElementById("barang");
  const merek = document.getElementById("merek");
  barang.innerHTML = KATEGORI.map(k => `<option>${k.nama}</option>`).join("") + "<option>Lainnya</option>";
  merek.innerHTML = '<option value="">Belum tahu</option>' + MEREK.map(m => `<option>${m}</option>`).join("") + "<option>Merek lain</option>";
  barang.value = "Kipas angin";

  const out = {
    keperluan: document.getElementById("n-keperluan"),
    barang: document.getElementById("n-barang"),
    merek: document.getElementById("n-merek"),
    detail: document.getElementById("n-detail"),
    nama: document.getElementById("n-nama")
  };
  const kirim = document.getElementById("kirim");

  // A changed line is "written" onto the note again
  function isi(el, val, kosong, tulis) {
    const teks = val || kosong;
    if (tulis && el.textContent && el.textContent !== teks) {
      el.classList.remove("ink");
      requestAnimationFrame(() => el.classList.add("ink"));
    }
    el.textContent = teks;
    el.classList.toggle("empty", !val);
  }
  function render() {
    const d = new FormData(form);
    const v = {
      keperluan: d.get("keperluan"),
      barang: d.get("barang"),
      merek: d.get("merek"),
      detail: String(d.get("detail") || "").trim(),
      nama: String(d.get("nama") || "").trim()
    };
    isi(out.keperluan, v.keperluan, "", true);
    isi(out.barang, v.barang, "", true);
    isi(out.merek, v.merek, "belum tahu", true);
    isi(out.detail, v.detail, "…");
    isi(out.nama, v.nama, "…");

    const lines = [`Halo Toko Usaha Baru${v.nama ? `, saya ${v.nama}` : ""}.`, "",
      `Keperluan: ${v.keperluan}`, `Barang: ${v.barang}`];
    if (v.merek) lines.push(`Merek: ${v.merek}`);
    if (v.detail) lines.push(`Detail: ${v.detail}`);
    kirim.href = waLink(lines.join("\n"));
  }
  form.addEventListener("input", render);
  form.addEventListener("change", render);
  form.addEventListener("submit", e => e.preventDefault());
  render();

  function setKeperluan(val) {
    const r = form.querySelector(`input[name="keperluan"][value="${val}"]`);
    if (r) r.checked = true;
  }
  pNota.addEventListener("click", () => {
    const k = KATEGORI.find(x => x.id === pNota.dataset.id);
    setKeperluan(k.id === "sparepart" ? "Cari sparepart" : "Beli barang");
    barang.value = k.id === "sparepart" ? "Lainnya" : k.nama;
    render();
  });
  document.querySelectorAll(".js-ke-service").forEach(a => a.addEventListener("click", () => { setKeperluan("Service"); render(); }));

  // Open / closed status in Jakarta time (Mon–Sat 09.00–17.00)
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta", weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23"
  }).formatToParts(new Date()).map(p => [p.type, p.value]));
  const day = parts.weekday, min = Number(parts.hour) * 60 + Number(parts.minute);
  const buka = day !== "Sun" && min >= 540 && min < 1020;
  let teks;
  if (buka) teks = "Sedang buka, tutup pukul 17.00";
  else if (day !== "Sun" && min < 540) teks = "Sedang tutup, buka hari ini pukul 09.00";
  else if (day === "Sat" || day === "Sun") teks = "Sedang tutup, buka lagi Senin pukul 09.00";
  else teks = "Sedang tutup, buka besok pukul 09.00";
  document.querySelectorAll("[data-status]").forEach(el => {
    el.textContent = teks; el.dataset.open = String(buka); el.hidden = false;
  });

  // Today in the opening-hours list
  document.querySelectorAll(".week li").forEach(li => {
    if (li.dataset.day !== day) return;
    li.setAttribute("aria-current", "date");
    const tag = document.createElement("span");
    tag.className = "today";
    tag.textContent = "hari ini";
    li.firstElementChild.appendChild(tag);
  });

  // Plain WA links get a short greeting
  document.querySelectorAll(".js-wa").forEach(a => { a.href = waLink("Halo Toko Usaha Baru, "); });
  // Chapter links carry their own opening line
  document.querySelectorAll("[data-wa]").forEach(a => { a.href = waLink(a.dataset.wa); });
})();
