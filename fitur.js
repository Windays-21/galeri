/* Kilasfoto — Kolase, Polaroid, Video HD & Cari Foto Saya (AI)
   Semua diproses di HP tamu. Tidak ada foto yang diunggah ke server. */
(function () {
  const $ = id => document.getElementById(id);
  // Gambar dari Google yang boleh digambar ulang di kanvas (tidak "terkunci")
  const corsSrc = (id, w) => `https://lh3.googleusercontent.com/d/${id}=w${w}`;
  const smallThumb = id => `https://drive.google.com/thumbnail?id=${id}&sz=w320`;

  /* ---------- Data dari galeri ---------- */
  const gFiles = () => (typeof files !== "undefined" ? files : []);
  const gSet = () => (typeof settings !== "undefined" ? settings : {});
  function caption() {
    const s = gSet();
    return {
      title: (s.title || document.title || "Galeri Foto").trim(),
      date: (s.date || "").trim(),
      loc: (s.location || "").trim(),
    };
  }

  /* ---------- Ukuran ---------- */
  const SIZES = {
    feed: { w: 1080, h: 1350, label: "Polaroid / IG Feed (4:5) — 1080×1350" },
    story: { w: 1080, h: 1920, label: "Story / Reels (9:16) — 1080×1920" },
    square: { w: 1080, h: 1080, label: "Kotak (1:1) — 1080×1080" },
  };

  /* ---------- Template kolase (koordinat 0–1 di area foto) ---------- */
  const T = (n, name, desc, cells) => ({ n, name, desc, cells });
  const TEMPLATES = {
    split2: T(2, "2 Foto — Split Minimalis", "2 panel simetris bersih", [[0, 0, .5, 1], [.5, 0, .5, 1]]),
    spot2: T(2, "2 Foto — Spotlight 70/30", "1 foto utama besar + 1 pendamping", [[0, 0, 1, .68], [0, .68, 1, .32]]),
    hero3: T(3, "3 Foto — Editorial Hero", "1 foto utama besar + 2 momen", [[0, 0, 1, .62], [0, .62, .5, .38], [.5, .62, .5, .38]]),
    tri3: T(3, "3 Foto — Triptych Strip", "3 panel sejajar bergaya majalah", [[0, 0, 1, 1 / 3], [0, 1 / 3, 1, 1 / 3], [0, 2 / 3, 1, 1 / 3]]),
    grid4: T(4, "4 Foto — Grid 2×2", "4 panel simetris modern", [[0, 0, .5, .5], [.5, 0, .5, .5], [0, .5, .5, .5], [.5, .5, .5, .5]]),
    strip4: T(4, "4 Foto — Photobooth Strip", "Strip 4 momen ala photobooth", [[0, 0, 1, .25], [0, .25, 1, .25], [0, .5, 1, .25], [0, .75, 1, .25]]),
    hero4: T(4, "4 Foto — Hero + 3 Mini", "1 foto lebar + 3 foto mini rapi", [[0, 0, 1, .6], [0, .6, 1 / 3, .4], [1 / 3, .6, 1 / 3, .4], [2 / 3, .6, 1 / 3, .4]]),
    mosaic6: T(6, "6 Foto — Mosaic Story", "6 panel rangkuman acara lengkap", [[0, 0, .6, .5], [.6, 0, .4, .25], [.6, .25, .4, .25], [0, .5, .4, .25], [0, .75, .4, .25], [.4, .5, .6, .5]]),
    grid9: T(9, "9 Foto — Grid 3×3", "9 momen terbaik dalam 1 bingkai", (() => { const a = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) a.push([c / 3, r / 3, 1 / 3, 1 / 3]); return a; })()),
  };

  /* ---------- Gambar ---------- */
  const imgCache = new Map();
  function loadImg(id, w) {
    const key = id + "@" + w;
    if (imgCache.has(key)) return imgCache.get(key);
    const p = new Promise((res, rej) => {
      const im = new Image();
      im.crossOrigin = "anonymous";
      im.decoding = "async";
      let tries = 0;
      im.onload = () => res(im);
      im.onerror = () => { if (++tries < 3) setTimeout(() => { im.src = corsSrc(id, w) + "?r=" + tries; }, 800); else { imgCache.delete(key); rej(new Error("gagal memuat foto")); } };
      im.src = corsSrc(id, w);
    });
    imgCache.set(key, p);
    return p;
  }

  // Seperti object-fit: cover, sedikit condong ke atas supaya wajah tidak terpotong
  function drawCover(ctx, im, x, y, w, h, zoom = 1, biasY = .4) {
    const iw = im.naturalWidth, ih = im.naturalHeight;
    const s = Math.max(w / iw, h / ih) * zoom;
    const dw = iw * s, dh = ih * s;
    const dx = x + (w - dw) / 2;
    const dy = y + (h - dh) * biasY;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.drawImage(im, dx, dy, dw, dh);
    ctx.restore();
  }

  const PAPER = "#F4EFE5", INK = "#2A2622", MUTED = "#7D766D", HOLE = "#E3DDD1";

  function fitFont(ctx, text, weight, family, size, maxW) {
    let s = size;
    do { ctx.font = `${weight} ${s}px ${family}`; if (ctx.measureText(text).width <= maxW) break; s -= 2; } while (s > 12);
    return s;
  }

  // Bingkai kertas + tulisan nama event dan tanggal
  function frameLayout(W, H, hasLogo) {
    const p = Math.round(W * .06);
    const capH = hasLogo ? Math.round(Math.min(H * .21, W * .27)) : Math.round(Math.min(H * .16, W * .2));
    return { p, capH, logo: !!hasLogo, area: { x: p, y: p, w: W - 2 * p, h: H - p - capH } };
  }
  // Logo vendor (diatur di aplikasi, berlaku untuk semua event)
  async function getLogo() {
    const id = gSet().logo;
    if (!id) return null;
    try { return await loadImg(id, 600); } catch (e) { return null; }
  }
  function drawPaper(ctx, W, H) { ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H); }
  function drawCaption(ctx, W, H, L, logo) {
    const c = caption();
    const top = L.area.y + L.area.h;
    const mid = top + L.capH * (L.logo ? .36 : .48);
    if (logo) {
      const maxH = L.capH * .3, maxW = W * .32;
      const sc = Math.min(maxH / logo.naturalHeight, maxW / logo.naturalWidth);
      const lw = logo.naturalWidth * sc, lh = logo.naturalHeight * sc;
      ctx.drawImage(logo, (W - lw) / 2, top + L.capH * .74 - lh / 2, lw, lh);
    }
    const right = W - L.p;
    ctx.textBaseline = "middle";
    // Kanan: tanggal (dan lokasi kecil di bawahnya)
    ctx.textAlign = "right";
    ctx.fillStyle = MUTED;
    let rightW = 0;
    const lines = [c.date, c.loc].filter(Boolean);
    const rs = Math.round(W * .024);
    ctx.font = `400 ${rs}px Montserrat, sans-serif`;
    lines.forEach((t, i) => {
      rightW = Math.max(rightW, ctx.measureText(t).width);
      ctx.fillText(t, right, mid + (i - (lines.length - 1) / 2) * rs * 1.45);
    });
    // Kiri: nama event, huruf besar tebal
    ctx.textAlign = "left";
    ctx.fillStyle = INK;
    const title = c.title.toUpperCase();
    const maxW = (right - L.p) - (rightW ? rightW + W * .05 : 0);
    fitFont(ctx, title, 600, "Montserrat, sans-serif", Math.round(W * .042), maxW);
    ctx.fillText(title, L.p, mid);
  }

  async function ensureFonts() {
    try { await Promise.all(["600 40px Montserrat", "400 20px Montserrat", "italic 400 40px \"Cormorant Garamond\""].map(f => document.fonts.load(f))); } catch (e) { }
  }

  async function renderPolaroid(canvas, size, id, opts = {}) {
    const { w: W, h: H } = SIZES[size];
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    const logo = await getLogo();
    const L = frameLayout(W, H, logo);
    const im = id ? (opts.img || await loadImg(id, 1600)) : null;
    drawPaper(ctx, W, H);
    ctx.fillStyle = HOLE; ctx.fillRect(L.area.x, L.area.y, L.area.w, L.area.h);
    if (im) drawCover(ctx, im, L.area.x, L.area.y, L.area.w, L.area.h, opts.zoom || 1);
    drawCaption(ctx, W, H, L, logo);
  }

  async function renderCollage(canvas, size, tplKey, ids) {
    const { w: W, h: H } = SIZES[size];
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    const logo = await getLogo();
    const L = frameLayout(W, H, logo);
    const tpl = TEMPLATES[tplKey];
    const g = Math.round(W * .014);
    drawPaper(ctx, W, H);
    const A = { x: L.area.x - g / 2, y: L.area.y - g / 2, w: L.area.w + g, h: L.area.h + g };
    const imgs = await Promise.all(tpl.cells.map((_, i) => ids[i] ? loadImg(ids[i], tpl.n > 4 ? 900 : 1400).catch(() => null) : null));
    tpl.cells.forEach(([cx, cy, cw, ch], i) => {
      const x = Math.round(A.x + cx * A.w + g / 2), y = Math.round(A.y + cy * A.h + g / 2);
      const w = Math.round(cw * A.w - g), h = Math.round(ch * A.h - g);
      ctx.fillStyle = HOLE; ctx.fillRect(x, y, w, h);
      if (imgs[i]) drawCover(ctx, imgs[i], x, y, w, h);
      else { ctx.fillStyle = MUTED; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `500 ${Math.round(W * .03)}px Montserrat, sans-serif`; ctx.fillText(String(i + 1), x + w / 2, y + h / 2); }
    });
    drawCaption(ctx, W, H, L, logo);
  }

  /* ---------- Simpan / bagikan hasil ---------- */
  function fileName(ext) {
    const t = caption().title.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "Kilasfoto";
    return `${t}-${Date.now().toString(36)}.${ext}`;
  }
  async function deliver(blob, ext, btnHost) {
    const file = new File([blob], fileName(ext), { type: blob.type });
    const url = URL.createObjectURL(blob);
    btnHost.innerHTML = "";
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      const b = document.createElement("button");
      b.className = "kf-btn kf-primary"; b.textContent = ext === "jpg" ? "Simpan ke Galeri HP / Bagikan" : "Simpan Video / Bagikan";
      b.onclick = async () => { try { await navigator.share({ files: [file] }); } catch (e) { } };
      btnHost.appendChild(b);
    }
    const a = document.createElement("a");
    a.className = "kf-btn" + (btnHost.children.length ? "" : " kf-primary");
    a.href = url; a.download = file.name; a.textContent = "Unduh File";
    btnHost.appendChild(a);
  }
  const canvasBlob = (cv) => new Promise(r => cv.toBlob(r, "image/jpeg", .93));

  /* ---------- Video HD (rekam kanvas) ---------- */
  function pickMime() {
    if (!window.MediaRecorder) return null;
    const list = ["video/mp4;codecs=avc1.42E01E", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
    return list.find(m => { try { return MediaRecorder.isTypeSupported(m); } catch (e) { return false; } }) || null;
  }

  async function renderVideo(canvas, size, ids, perSec, onProgress) {
    const mime = pickMime();
    if (!mime || !canvas.captureStream) throw new Error("Browser ini belum bisa membuat video. Coba pakai Chrome atau Safari terbaru.");
    const { w: W, h: H } = SIZES[size];
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    const logo = await getLogo();
    const L = frameLayout(W, H, logo);
    onProgress("Menyiapkan foto…");
    const imgs = [];
    for (let i = 0; i < ids.length; i++) { imgs.push(await loadImg(ids[i], 1600)); onProgress(`Menyiapkan foto ${i + 1}/${ids.length}…`); }

    const FADE = .6, INTRO = 1.8, OUTRO = .8;
    const total = INTRO + ids.length * perSec + OUTRO;
    const drawAt = (t) => {
      drawPaper(ctx, W, H);
      ctx.fillStyle = HOLE; ctx.fillRect(L.area.x, L.area.y, L.area.w, L.area.h);
      if (t < INTRO) {
        // Kartu pembuka
        const c = caption();
        const a = Math.min(1, t / .5);
        ctx.globalAlpha = a; ctx.fillStyle = INK; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        const cx = L.area.x + L.area.w / 2, cy = L.area.y + L.area.h / 2;
        fitFont(ctx, c.title, "italic 400", '"Cormorant Garamond", serif', Math.round(W * .085), L.area.w * .86);
        ctx.fillText(c.title, cx, cy - W * .02);
        ctx.fillStyle = MUTED; ctx.font = `400 ${Math.round(W * .026)}px Montserrat, sans-serif`;
        ctx.fillText([c.date, c.loc].filter(Boolean).join("  ·  "), cx, cy + W * .07);
        ctx.globalAlpha = 1;
      } else {
        const u = t - INTRO;
        const i = Math.min(ids.length - 1, Math.floor(u / perSec));
        const local = u - i * perSec;
        const zoom = 1 + .06 * (local / perSec);
        drawCover(ctx, imgs[i], L.area.x, L.area.y, L.area.w, L.area.h, zoom);
        // Transisi masuk (crossfade dari foto sebelumnya / kartu pembuka)
        if (local < FADE) {
          ctx.globalAlpha = 1 - local / FADE;
          if (i > 0) drawCover(ctx, imgs[i - 1], L.area.x, L.area.y, L.area.w, L.area.h, 1.06);
          else { ctx.fillStyle = HOLE; ctx.fillRect(L.area.x, L.area.y, L.area.w, L.area.h); }
          ctx.globalAlpha = 1;
        }
      }
      drawCaption(ctx, W, H, L, logo);
    };

    drawAt(0);
    const stream = canvas.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8e6 });
    const chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise(r => rec.onstop = r);
    rec.start(500);
    const t0 = performance.now();
    await new Promise(resolve => {
      const tick = () => {
        const t = (performance.now() - t0) / 1000;
        if (t >= total) { drawAt(total); resolve(); return; }
        drawAt(t);
        onProgress(`Merekam video… ${Math.min(99, Math.round(t / total * 100))}% (jangan tutup layar)`);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    rec.stop();
    await done;
    stream.getTracks().forEach(tr => tr.stop());
    const type = mime.split(";")[0];
    return { blob: new Blob(chunks, { type }), ext: type.includes("mp4") ? "mp4" : "webm" };
  }

  /* ---------- Tampilan ---------- */
  const css = `
  .kf-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;padding:18px 16px 4px}
  .kf-act{font:inherit;font-size:13px;letter-spacing:.06em;padding:11px 18px;border-radius:999px;border:1px solid var(--line);background:var(--bg);color:var(--ink);cursor:pointer;display:inline-flex;align-items:center;gap:8px}
  .kf-act.main{background:var(--ink);color:var(--bg);border-color:var(--ink)}
  .kf-filter{display:none;justify-content:center;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 16px 0;font-size:13px;color:var(--muted)}
  .kf-filter.on{display:flex}
  .kf-filter button{font:inherit;font-size:12px;padding:7px 14px;border-radius:999px;border:1px solid var(--line);background:none;color:var(--ink);cursor:pointer}
  .kf-modal{position:fixed;inset:0;z-index:30;display:none;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.55);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
  .kf-modal.open{display:flex}
  @media(min-width:700px){.kf-modal{align-items:center}}
  .kf-sheet{width:100%;max-width:720px;max-height:94svh;display:flex;flex-direction:column;background:#141416;color:#ECEAE6;border-radius:20px 20px 0 0;font-family:Jost,-apple-system,sans-serif;font-weight:300;overflow:hidden}
  @media(min-width:700px){.kf-sheet{border-radius:20px}}
  .kf-head{display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid #26262a}
  .kf-head h3{font-family:"Cormorant Garamond",serif;font-weight:500;font-size:22px}
  .kf-x{background:none;border:none;color:#aaa;font-size:24px;cursor:pointer;padding:4px 8px}
  .kf-body{overflow:auto;padding:16px 20px 24px;-webkit-overflow-scrolling:touch}
  .kf-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:16px}
  .kf-tab{font:inherit;font-size:14px;padding:11px 6px;border-radius:12px;border:1px solid #2c2c31;background:#1b1b1f;color:#ddd;cursor:pointer}
  .kf-tab.on{background:#7380FF;border-color:#7380FF;color:#fff;font-weight:500}
  .kf-label{font-size:13px;color:#a7a7ad;margin:14px 0 8px;display:flex;justify-content:space-between;align-items:center}
  .kf-label button{font:inherit;font-size:12px;background:none;border:none;color:#a7a7ad;text-decoration:underline;cursor:pointer}
  .kf-select{width:100%;font:inherit;font-size:14px;padding:11px 12px;border-radius:12px;border:1px solid #2c2c31;background:#1b1b1f;color:#eee}
  .kf-tpls{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
  .kf-tpl{text-align:left;font:inherit;padding:10px 12px;border-radius:12px;border:1px solid #2c2c31;background:#1b1b1f;color:#eee;cursor:pointer}
  .kf-tpl b{display:block;font-weight:500;font-size:13px;color:#9aa3ff}
  .kf-tpl span{font-size:11.5px;color:#9c9ca3}
  .kf-tpl.on{border-color:#7380FF;box-shadow:0 0 0 1px #7380FF inset}
  .kf-pick{display:grid;grid-template-columns:repeat(auto-fill,minmax(78px,1fr));gap:6px;max-height:250px;overflow:auto;padding:2px}
  .kf-ph{position:relative;aspect-ratio:3/4;border-radius:8px;overflow:hidden;background:#222;cursor:pointer;border:2px solid transparent}
  .kf-ph img{width:100%;height:100%;object-fit:cover;display:block}
  .kf-ph.on{border-color:#7380FF}
  .kf-ph i{position:absolute;top:5px;right:5px;min-width:20px;height:20px;border-radius:10px;background:#7380FF;color:#fff;font-style:normal;font-size:11px;display:none;align-items:center;justify-content:center;padding:0 5px}
  .kf-ph.on i{display:flex}
  .kf-preview{margin-top:16px;padding:14px;border-radius:14px;background:#1b1b1f;text-align:center}
  .kf-preview canvas{max-width:100%;max-height:52svh;width:auto;height:auto;box-shadow:0 8px 30px rgba(0,0,0,.45)}
  .kf-status{font-size:13px;color:#a7a7ad;margin-top:10px;min-height:18px}
  .kf-out{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:12px}
  .kf-btn{font:inherit;font-size:14px;padding:12px 20px;border-radius:999px;border:1px solid #3a3a40;background:none;color:#eee;cursor:pointer;text-decoration:none;display:inline-block}
  .kf-primary{background:#7380FF;border-color:#7380FF;color:#fff;font-weight:500}
  .kf-btn[disabled]{opacity:.45;cursor:default}
  .kf-note{font-size:12px;color:#8d8d94;line-height:1.6;margin-top:10px}
  .kf-selfie{display:flex;flex-direction:column;align-items:center;gap:14px;padding:10px 0}
  .kf-selfie .face{width:150px;height:150px;border-radius:50%;background:#1f1f24 center/cover;border:2px dashed #3a3a40;display:flex;align-items:center;justify-content:center;color:#777;font-size:40px}
  .kf-bar{width:100%;height:6px;border-radius:3px;background:#26262a;overflow:hidden;margin-top:10px}
  .kf-bar div{height:100%;width:0;background:#7380FF;transition:width .3s}
  `;
  const style = document.createElement("style"); style.textContent = css; document.head.appendChild(style);

  // Tombol di halaman galeri
  const actions = document.createElement("div");
  actions.className = "kf-actions";
  actions.innerHTML = `<button class="kf-act main" id="kfOpenCollage">▦ Kolase &amp; Video</button><button class="kf-act" id="kfOpenAi">✦ Cari Foto Saya (AI)</button>`;
  const filterBar = document.createElement("div");
  filterBar.className = "kf-filter"; filterBar.id = "kfFilter";
  const desc = $("desc");
  desc.parentNode.insertBefore(actions, desc);
  desc.parentNode.insertBefore(filterBar, desc);

  function modal(title, bodyHtml) {
    const m = document.createElement("div");
    m.className = "kf-modal";
    m.innerHTML = `<div class="kf-sheet" role="dialog" aria-modal="true"><div class="kf-head"><h3>${title}</h3><button class="kf-x" aria-label="Tutup">×</button></div><div class="kf-body">${bodyHtml}</div></div>`;
    document.body.appendChild(m);
    const close = () => { m.classList.remove("open"); document.body.style.overflow = ""; };
    m.querySelector(".kf-x").onclick = close;
    m.addEventListener("click", e => { if (e.target === m) close(); });
    return { el: m, open: () => { m.classList.add("open"); document.body.style.overflow = "hidden"; }, close, q: s => m.querySelector(s) };
  }

  /* ---------- Modal kolase ---------- */
  const sizeOpts = Object.entries(SIZES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("");
  const tplHtml = Object.entries(TEMPLATES).map(([k, t]) => `<button class="kf-tpl" data-t="${k}"><b>${t.name}</b><span>${t.desc}</span></button>`).join("");
  const M = modal("Buat Kolase", `
    <div class="kf-tabs"><button class="kf-tab" data-m="polaroid">Polaroid</button><button class="kf-tab" data-m="collage">Kolase</button><button class="kf-tab" data-m="video">Video HD</button></div>
    <div id="kfTplWrap"><div class="kf-label">Pilih template kolase (9 variasi)</div><div class="kf-tpls">${tplHtml}</div></div>
    <div id="kfDurWrap"><div class="kf-label">Durasi per foto</div><select class="kf-select" id="kfDur"><option value="1.6">Cepat (1,6 detik)</option><option value="2.5" selected>Sedang (2,5 detik) — rekomendasi</option><option value="3.5">Santai (3,5 detik)</option></select></div>
    <div class="kf-label">Ukuran</div><select class="kf-select" id="kfSize">${sizeOpts}</select>
    <div class="kf-label"><span id="kfPickLbl">Pilih foto</span><button id="kfReset">Reset</button></div>
    <div class="kf-pick" id="kfPick"></div>
    <div class="kf-preview"><canvas id="kfCanvas"></canvas><div class="kf-status" id="kfStatus"></div><div class="kf-out" id="kfOut"></div></div>
  `);

  const st = { mode: "polaroid", tpl: "hero3", size: "feed", sel: [], busy: false };
  const maxSel = () => st.mode === "polaroid" ? 1 : st.mode === "video" ? 12 : TEMPLATES[st.tpl].n;
  // Pilihan disimpan semua (maks 12); yang dipakai hanya sebanyak kebutuhan mode/template
  const active = () => st.sel.slice(0, maxSel());

  function syncUi() {
    M.el.querySelectorAll(".kf-tab").forEach(b => b.classList.toggle("on", b.dataset.m === st.mode));
    M.el.querySelectorAll(".kf-tpl").forEach(b => b.classList.toggle("on", b.dataset.t === st.tpl));
    M.q("#kfTplWrap").style.display = st.mode === "collage" ? "" : "none";
    M.q("#kfDurWrap").style.display = st.mode === "video" ? "" : "none";
    const act = active();
    M.q("#kfPickLbl").textContent = `Pilih foto dari galeri (${act.length}/${maxSel()} ${st.mode === "video" ? "frame" : "foto"})`;
    M.el.querySelectorAll(".kf-ph").forEach(p => {
      const k = act.indexOf(p.dataset.id);
      p.classList.toggle("on", k >= 0);
      p.querySelector("i").textContent = k >= 0 ? k + 1 : "";
    });
  }

  function buildPicker() {
    const box = M.q("#kfPick");
    const list = gFiles();
    box.innerHTML = list.length ? "" : `<div class="kf-note">Belum ada foto di galeri ini.</div>`;
    list.forEach(f => {
      const d = document.createElement("div");
      d.className = "kf-ph"; d.dataset.id = f.id;
      d.innerHTML = `<img loading="lazy" alt="" src="${smallThumb(f.id)}"><i></i>`;
      d.onclick = () => {
        const act = active();
        const k = st.sel.indexOf(f.id);
        if (maxSel() === 1) { if (k >= 0) st.sel.splice(k, 1); st.sel.unshift(f.id); }
        else if (act.includes(f.id)) st.sel.splice(k, 1);
        else {
          if (k >= 0) st.sel.splice(k, 1);
          if (active().length >= maxSel()) return flash(`Maksimal ${maxSel()} foto. Ketuk foto bernomor untuk membatalkan.`);
          st.sel.splice(active().length, 0, f.id);
        }
        st.sel = st.sel.slice(0, 12);
        syncUi(); preview();
      };
      box.appendChild(d);
    });
  }

  function flash(t) { M.q("#kfStatus").textContent = t; }

  let pv = 0;
  async function preview() {
    const my = ++pv;
    const cv = M.q("#kfCanvas"), out = M.q("#kfOut");
    out.innerHTML = "";
    await ensureFonts();
    try {
      if (st.mode === "collage") await renderCollage(cv, st.size, st.tpl, active());
      else await renderPolaroid(cv, st.size, active()[0]);
    } catch (e) { if (my === pv) flash("Foto belum bisa dimuat. Coba lagi sebentar."); return; }
    if (my !== pv) return;
    const need = maxSel();
    if (st.mode === "video") {
      flash(active().length ? `${active().length} foto dipilih. Video ±${Math.round(1.8 + active().length * +M.q("#kfDur").value + .8)} detik.` : "Pilih 2–12 foto untuk dijadikan video.");
      const b = document.createElement("button");
      b.className = "kf-btn kf-primary"; b.textContent = "Buat & Unduh Video HD";
      b.disabled = active().length < 2;
      b.onclick = makeVideo;
      out.appendChild(b);
    } else if (active().length < need) {
      flash(st.mode === "polaroid" ? "Pilih 1 foto." : `Pilih ${need - active().length} foto lagi.`);
    } else {
      flash("Siap disimpan.");
      const blob = await canvasBlob(cv);
      if (my === pv) deliver(blob, "jpg", out);
    }
  }

  async function makeVideo() {
    if (st.busy) return;
    st.busy = true;
    const out = M.q("#kfOut"); out.innerHTML = "";
    M.el.querySelectorAll(".kf-tab,.kf-ph,.kf-select").forEach(x => x.style.pointerEvents = "none");
    try {
      await ensureFonts();
      const { blob, ext } = await renderVideo(M.q("#kfCanvas"), st.size, active(), +M.q("#kfDur").value, flash);
      flash(`Video selesai (${(blob.size / 1048576).toFixed(1)} MB).`);
      await deliver(blob, ext, out);
    } catch (e) {
      flash(e.message || "Video gagal dibuat.");
    } finally {
      st.busy = false;
      M.el.querySelectorAll(".kf-tab,.kf-ph,.kf-select").forEach(x => x.style.pointerEvents = "");
    }
  }

  M.el.querySelectorAll(".kf-tab").forEach(b => b.onclick = () => { if (st.busy) return; st.mode = b.dataset.m; M.q("#kfCanvas").parentNode.querySelector(".kf-out").innerHTML = ""; syncUi(); preview(); });
  M.el.querySelectorAll(".kf-tpl").forEach(b => b.onclick = () => { st.tpl = b.dataset.t; syncUi(); preview(); });
  M.q("#kfSize").onchange = e => { st.size = e.target.value; preview(); };
  M.q("#kfDur").onchange = () => preview();
  M.q("#kfReset").onclick = () => { if (st.busy) return; st.sel = []; syncUi(); preview(); };
  $("kfOpenCollage").onclick = () => {
    if (!gFiles().length) return alert("Belum ada foto di galeri ini.");
    if (!st.sel.length) st.sel = [gFiles()[0].id];
    buildPicker(); syncUi(); M.open(); preview();
  };

  /* ---------- Cari Foto Saya (AI) ---------- */
  const FA_VER = "1.7.15";
  const FA_URL = `https://cdn.jsdelivr.net/npm/@vladmandic/face-api@${FA_VER}/dist/face-api.js`;
  const FA_MODELS = `https://cdn.jsdelivr.net/npm/@vladmandic/face-api@${FA_VER}/model/`;
  const MATCH = 0.5; // makin kecil makin ketat
  let faReady = null;
  function loadFaceApi(onProgress) {
    if (faReady) return faReady;
    faReady = (async () => {
      onProgress("Memuat AI pengenal wajah… (sekali saja, ±12 MB)");
      if (!window.faceapi) await new Promise((res, rej) => { const s = document.createElement("script"); s.src = FA_URL; s.onload = res; s.onerror = () => rej(new Error("AI gagal dimuat. Cek koneksi internet.")); document.head.appendChild(s); });
      const fa = window.faceapi;
      try { await fa.tf.setBackend("webgl"); } catch (e) { }
      await fa.tf.ready();
      await fa.nets.ssdMobilenetv1.loadFromUri(FA_MODELS);
      await fa.nets.faceLandmark68Net.loadFromUri(FA_MODELS);
      await fa.nets.faceRecognitionNet.loadFromUri(FA_MODELS);
      return fa;
    })();
    faReady.catch(() => { faReady = null; });
    return faReady;
  }

  const descCache = new Map(); // id foto -> daftar wajah
  let aiMatches = null;

  const AI = modal("Cari Foto Saya", `
    <div class="kf-selfie">
      <div class="face" id="kfFace">☺</div>
      <div style="text-align:center;font-size:14px;line-height:1.6;color:#cfcfd4">Ambil selfie atau pilih foto wajahmu.<br>AI akan mencari foto-foto yang ada kamu di galeri ini.</div>
      <div class="kf-out" style="margin-top:0">
        <label class="kf-btn kf-primary">📷 Ambil Selfie<input type="file" accept="image/*" capture="user" id="kfCam" hidden></label>
        <label class="kf-btn">Pilih dari Galeri HP<input type="file" accept="image/*" id="kfFile" hidden></label>
      </div>
      <div class="kf-bar"><div id="kfBar"></div></div>
      <div class="kf-status" id="kfAiStatus" style="text-align:center"></div>
      <div class="kf-note" style="text-align:center">Wajahmu diproses langsung di HP ini dan tidak diunggah ke mana pun.<br>Tips: wajah menghadap depan, cahaya terang, tanpa masker/kacamata hitam.</div>
    </div>
  `);
  const aiStatus = t => AI.q("#kfAiStatus").textContent = t;
  const aiBar = p => AI.q("#kfBar").style.width = Math.round(p * 100) + "%";

  async function fileToImage(file) {
    const url = URL.createObjectURL(file);
    const im = new Image();
    await new Promise((res, rej) => { im.onload = res; im.onerror = () => rej(new Error("Foto tidak bisa dibaca.")); im.src = url; });
    // Perkecil supaya cepat
    const s = Math.min(1, 900 / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    return c;
  }

  async function facesIn(fa, id) {
    if (descCache.has(id)) return descCache.get(id);
    let res = [];
    try {
      const im = await loadImg(id, 1024);
      const r = await fa.detectAllFaces(im, new fa.SsdMobilenetv1Options({ minConfidence: .45 })).withFaceLandmarks().withFaceDescriptors();
      res = r.map(x => x.descriptor);
    } catch (e) { res = null; }
    if (res) descCache.set(id, res);
    return res || [];
  }

  async function runSearch(file) {
    if (st.aiBusy) return;
    st.aiBusy = true;
    aiBar(0);
    try {
      const fa = await loadFaceApi(aiStatus);
      aiStatus("Membaca wajahmu…");
      const selfie = await fileToImage(file);
      AI.q("#kfFace").style.backgroundImage = `url(${selfie.toDataURL("image/jpeg", .8)})`;
      AI.q("#kfFace").textContent = "";
      const det = await fa.detectSingleFace(selfie, new fa.SsdMobilenetv1Options({ minConfidence: .4 })).withFaceLandmarks().withFaceDescriptor();
      if (!det) throw new Error("Wajah tidak terdeteksi. Coba selfie lagi dengan wajah lebih jelas & terang.");
      const me = det.descriptor;
      const list = gFiles().slice();
      const found = [];
      let doneN = 0;
      const queue = list.slice();
      const worker = async () => {
        while (queue.length) {
          const f = queue.shift();
          const faces = await facesIn(fa, f.id);
          let best = 9;
          faces.forEach(d => { best = Math.min(best, fa.euclideanDistance(me, d)); });
          if (best < MATCH) found.push({ id: f.id, d: best });
          doneN++;
          aiBar(doneN / list.length);
          aiStatus(`Memindai foto ${doneN}/${list.length}… ketemu ${found.length}`);
        }
      };
      await Promise.all([worker(), worker()]);
      aiMatches = new Set(found.map(x => x.id));
      if (!found.length) { aiStatus(`Belum ketemu fotomu di ${list.length} foto. Coba selfie lain, atau cek lagi nanti setelah foto baru masuk.`); return; }
      aiStatus(`Ketemu ${found.length} foto!`);
      applyAiFilter();
      setTimeout(() => AI.close(), 700);
    } catch (e) {
      aiStatus(e.message || "Pencarian gagal. Coba lagi.");
    } finally {
      st.aiBusy = false;
    }
  }

  // Tampilkan hanya foto yang cocok di galeri (tanpa mengubah kode galeri)
  function applyAiFilter() {
    const fb = $("kfFilter");
    if (!aiMatches) { fb.classList.remove("on"); document.querySelectorAll("#photos .tile").forEach(t => t.style.display = ""); return; }
    fb.innerHTML = `<span>Menampilkan ${aiMatches.size} foto yang ada kamu</span><button id="kfAll">Tampilkan semua</button><button id="kfPickAi">Jadikan kolase</button>`;
    fb.classList.add("on");
    fb.querySelector("#kfAll").onclick = () => { aiMatches = null; applyAiFilter(); };
    fb.querySelector("#kfPickAi").onclick = () => {
      st.mode = "collage"; st.sel = [...aiMatches].slice(0, 9);
      const n = st.sel.length; st.tpl = n >= 9 ? "grid9" : n >= 6 ? "mosaic6" : n >= 4 ? "grid4" : n === 3 ? "hero3" : n === 2 ? "split2" : st.tpl;
      if (n === 1) st.mode = "polaroid";
      buildPicker(); syncUi(); M.open(); preview();
    };
    hideTiles();
    $("galeri").scrollIntoView({ behavior: "smooth" });
  }
  function hideTiles() {
    if (typeof tiles === "undefined" || !aiMatches) return;
    for (const [id, t] of tiles) t.style.display = aiMatches.has(id) ? "" : "none";
  }
  // Galeri menyusun ulang tiap 8 detik; jaga filter tetap berlaku
  new MutationObserver(() => { if (aiMatches) hideTiles(); }).observe($("photos"), { childList: true, subtree: true });

  AI.q("#kfCam").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) runSearch(f); };
  AI.q("#kfFile").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) runSearch(f); };
  $("kfOpenAi").onclick = () => {
    if (!gFiles().length) return alert("Belum ada foto di galeri ini.");
    AI.open();
    if (!st.aiBusy) { aiStatus(""); aiBar(0); }
    loadFaceApi(aiStatus).then(() => { if (!st.aiBusy) aiStatus("AI siap. Silakan ambil selfie."); }).catch(e => aiStatus(e.message));
  };
})();
