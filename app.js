(function () {
  'use strict';
  const H = window.Hitung, $ = id => document.getElementById(id);
  const KEY = 'split-bill-v1', FEES = ['discount', 'service', 'tax', 'other', 'total'];
  const rp = n => (n < 0 ? '-' : '') + 'Rp' + Math.abs(n).toLocaleString('id-ID');
  const plain = n => n ? n.toLocaleString('id-ID') : '';
  const blank = people => ({ people: people || [], items: [], discount: '', service: '', tax: '', other: '', total: '', taxIncluded: false, seq: 1 });
  let st = blank();
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.people) && Array.isArray(s.items)) st = Object.assign(blank(), s); } catch (e) { /* data lama rusak: mulai kosong */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* mode privat */ } };
  const id = () => 'i' + Date.now().toString(36) + (st.seq++);
  const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

  // ---------- Tampilan ----------
  function renderPeople() {
    $('people').replaceChildren(...st.people.map(p => {
      const name = el('input', { type: 'text', value: p.name, maxLength: 30 });
      name.setAttribute('aria-label', 'Ubah nama ' + p.name);
      name.oninput = () => { p.name = name.value; results(); };
      name.onchange = () => { p.name = name.value.trim() || 'Tanpa nama'; name.value = p.name; renderItems(); results(); };
      const x = el('button', { type: 'button', className: 'x', textContent: '×' });
      x.setAttribute('aria-label', 'Hapus ' + p.name);
      x.onclick = () => {
        st.people = st.people.filter(q => q !== p);
        st.items.forEach(i => { i.who = i.who.filter(w => w !== p.id); });
        render();
      };
      return el('li', {}, name, x);
    }));
  }

  function renderItems() {
    $('hint').textContent = !st.items.length ? 'Belum ada pesanan. Foto struknya, atau tambah sendiri.'
      : !st.people.length ? 'Tambahkan nama dulu, nanti namanya muncul di tiap pesanan.'
      : 'Ketuk nama yang memesan. Pilih lebih dari satu kalau dimakan bareng.';
    $('even').hidden = !st.items.length || !st.people.length;
    $('items').replaceChildren(...st.items.map((it, n) => {
      const name = el('input', { type: 'text', value: it.name, placeholder: 'Nama pesanan' });
      name.setAttribute('aria-label', 'Nama pesanan ' + (n + 1));
      name.oninput = () => { it.name = name.value; results(); };
      const price = el('input', { type: 'text', className: 'num', value: plain(it.price), placeholder: 'Harga', autocomplete: 'off' });
      price.setAttribute('aria-label', 'Harga total pesanan ' + (n + 1));
      price.oninput = () => { it.price = H.parseAmount(price.value); results(); };
      price.onblur = () => { price.value = plain(it.price); };
      const x = el('button', { type: 'button', className: 'x', textContent: '×' });
      x.setAttribute('aria-label', 'Hapus pesanan ' + (it.name || n + 1));
      x.onclick = () => { st.items.splice(n, 1); renderItems(); results(); };
      const chips = el('div', { className: 'chips' }, ...st.people.map(p => {
        const c = el('button', { type: 'button', className: 'chip', textContent: p.name });
        c.setAttribute('aria-pressed', it.who.includes(p.id));
        c.onclick = () => {
          it.who = it.who.includes(p.id) ? it.who.filter(w => w !== p.id) : it.who.concat(p.id);
          c.setAttribute('aria-pressed', it.who.includes(p.id));
          results();
        };
        return c;
      }));
      if (it.qty > 1) {
        const s = el('button', { type: 'button', className: 'txt', textContent: 'Pisah jadi ' + it.qty + ' porsi' });
        s.onclick = () => {
          const parts = H.allocate(it.price, new Array(it.qty).fill(1));
          st.items.splice(n, 1, ...parts.map(v => ({ id: id(), name: it.name, qty: 1, price: v, who: it.who.slice() })));
          renderItems(); results();
        };
        chips.append(s);
      }
      return el('div', { className: 'item' }, el('div', { className: 'top' }, name, price, x), chips);
    }));
  }

  function breakdown(b) {
    const dl = el('dl');
    const add = (k, v) => dl.append(el('dt', { textContent: k }), el('dd', { textContent: rp(v) }));
    b.items.forEach(i => add((i.name || 'Pesanan') + (i.of > 1 ? ' (dibagi ' + i.of + ')' : ''), i.amount));
    if (b.discount) add('Diskon', -b.discount);
    if (b.service) add('Servis', b.service);
    if (b.tax) add(st.taxIncluded ? 'Pajak (sudah termasuk)' : 'Pajak', b.tax);
    if (b.other) add('Biaya lain', b.other);
    return dl;
  }

  function results() {
    const r = H.computeSplit(st);
    $('o-sub').textContent = rp(r.subtotal);
    $('o-total').textContent = rp(r.total);
    const rows = r.people.map(b => el('div', { className: 'bill' }, el('h3', {}, el('span', { textContent: b.name }), el('b', { textContent: rp(b.total) })), breakdown(b)));
    if (r.unassigned.items.length) rows.push(el('div', { className: 'bill' }, el('h3', { style: 'color:var(--warn)' }, el('span', { textContent: 'Belum ada yang bayar' }), el('b', { textContent: rp(r.unassigned.total) })), breakdown(r.unassigned)));
    if (!rows.length) rows.push(el('p', { className: 'soft', textContent: 'Isi nama dan pesanan, hasilnya muncul di sini.' }));
    $('bills').replaceChildren(...rows);
    const want = H.parseAmount(st.total), diff = r.total - want;
    $('check').hidden = !want || !diff;
    if (want && diff) $('check').textContent = 'Hitungan ' + rp(r.total) + ', tapi total di struk ' + rp(want) + ' (' + (diff > 0 ? 'lebih ' : 'kurang ') + rp(Math.abs(diff)) + '). Cek lagi harga, pajak, atau pesanan yang salah terbaca.';
    const can = r.total > 0 && st.people.length > 0;
    $('copy').disabled = !can; $('wa').hidden = !can;
    $('wa').href = 'https://wa.me/?text=' + encodeURIComponent(summary(r));
    save();
  }

  function summary(r) {
    const out = ['Split bill, total ' + rp(r.total), ''];
    r.people.forEach(b => {
      out.push('*' + b.name + ': ' + rp(b.total) + '*');
      if (b.items.length) out.push(b.items.map(i => (i.name || 'Pesanan') + (i.of > 1 ? ' (dibagi ' + i.of + ')' : '')).join(', '));
    });
    if (r.unassigned.items.length) out.push('Belum ada yang bayar: ' + rp(r.unassigned.total));
    const ex = [];
    if (r.discount) ex.push('diskon'); if (r.service) ex.push('servis'); if (r.tax) ex.push('pajak'); if (r.other) ex.push('biaya lain');
    if (ex.length) out.push('', 'Sudah termasuk ' + ex.join(', ') + ', dibagi proporsional.');
    return out.join('\n');
  }

  function renderFees() { FEES.forEach(f => { $('f-' + f).value = st[f]; }); $('f-incl').checked = st.taxIncluded; }
  function render() { renderPeople(); renderItems(); renderFees(); results(); }

  FEES.forEach(f => {
    const i = $('f-' + f);
    i.oninput = () => { st[f] = i.value; results(); };
    i.onblur = () => { if (!/%/.test(i.value)) { st[f] = i.value = plain(H.parseAmount(i.value)); results(); } };
  });
  $('f-incl').onchange = e => { st.taxIncluded = e.target.checked; results(); };
  $('addp').onsubmit = e => {
    e.preventDefault();
    const names = $('pname').value.split(',').map(s => s.trim()).filter(Boolean);
    names.forEach(name => st.people.push({ id: id(), name }));
    $('pname').value = ''; $('pname').focus();
    if (names.length) render();
  };
  $('addi').onclick = () => {
    st.items.push({ id: id(), name: '', qty: 1, price: 0, who: [] });
    renderItems(); results();
    $('items').lastElementChild.querySelector('input').focus();
  };
  $('even').onclick = () => { st.items.forEach(i => { i.who = st.people.map(p => p.id); }); renderItems(); results(); };
  let armed = 0;
  $('reset').onclick = () => {
    if (!armed) { $('reset').textContent = 'Ketuk lagi untuk menghapus semua'; armed = setTimeout(() => { armed = 0; $('reset').textContent = 'Mulai baru'; }, 4000); return; }
    clearTimeout(armed); armed = 0; $('reset').textContent = 'Mulai baru';
    st = blank(); photo = null; job++; closeCam();
    ['prev', 'after', 'msg', 'busy'].forEach(k => { $(k).hidden = true; });
    render(); scrollTo(0, 0);
  };
  $('copy').onclick = async () => {
    const t = summary(H.computeSplit(st));
    let ok = true;
    try { await navigator.clipboard.writeText(t); } catch (e) {
      const a = el('textarea', { value: t }); document.body.append(a); a.select();
      ok = document.execCommand('copy'); a.remove();
    }
    $('copy').textContent = ok ? 'Tersalin' : 'Gagal menyalin';
    setTimeout(() => { $('copy').textContent = 'Salin hasil'; }, 2000);
  };

  // ---------- Kamera ----------
  let stream = null, photo = null, job = 0;
  const say = t => { $('msg').textContent = t; $('msg').hidden = !t; };
  function closeCam() {
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null; $('video').srcObject = null; $('cam').hidden = true; $('pickers').hidden = false;
  }
  $('open').onclick = async () => {
    say('');
    if (!navigator.mediaDevices) return say('Kamera tidak bisa dibuka di browser ini. Pakai "Pilih gambar struk".');
    $('open').disabled = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } } });
      $('video').srcObject = stream; $('cam').hidden = false; $('pickers').hidden = true;
      await $('video').play();
    } catch (e) {
      closeCam();
      say(e.name === 'NotAllowedError' ? 'Izin kamera ditolak. Izinkan kamera untuk situs ini di pengaturan browser, atau pakai "Pilih gambar struk".'
        : e.name === 'NotFoundError' ? 'Tidak ada kamera di perangkat ini. Pakai "Pilih gambar struk".'
        : 'Kamera gagal dibuka. Mungkin sedang dipakai aplikasi lain. Tutup dulu aplikasinya, atau pakai "Pilih gambar struk".');
    }
    $('open').disabled = false;
  };
  $('close').onclick = closeCam;
  addEventListener('pagehide', closeCam);
  $('snap').onclick = () => {
    const v = $('video');
    if (!v.videoWidth) return;
    const c = toCanvas(v, v.videoWidth, v.videoHeight);
    closeCam(); usePhoto(c);
  };
  $('file').onchange = async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    say('');
    const url = URL.createObjectURL(f);
    try {
      const img = new Image(); img.src = url; await img.decode();
      usePhoto(toCanvas(img, img.naturalWidth, img.naturalHeight));
    } catch (err) { say('Gambar ini tidak bisa dibuka. Coba format JPG atau PNG.'); }
    URL.revokeObjectURL(url);
  };
  $('turn').onclick = () => {
    if (!photo) return;
    const c = el('canvas', { width: photo.height, height: photo.width }), x = c.getContext('2d');
    x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(photo, 0, 0);
    usePhoto(c);
  };
  function toCanvas(src, w, h) {
    const k = Math.min(1, 2600 / Math.max(w, h));
    const c = el('canvas', { width: Math.round(w * k), height: Math.round(h * k) });
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return c;
  }

  // ---------- Baca struk (OCR) ----------
  // Ratakan pencahayaan: tiap titik dibandingkan dengan kecerahan rata-rata di sekitarnya.
  function clean(src) {
    const k = Math.min(2.5, Math.max(1, 1500 / src.width), 3400 / src.height);
    const w = Math.round(src.width * k), h = Math.round(src.height * k);
    const c = el('canvas', { width: w, height: h }), x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, w, h);
    const im = x.getImageData(0, 0, w, h), d = im.data, g = new Uint8Array(w * h);
    for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
    const I = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) { let s = 0; for (let q = 0; q < w; q++) { s += g[y * w + q]; I[(y + 1) * (w + 1) + q + 1] = I[y * (w + 1) + q + 1] + s; } }
    const R = Math.round(w / 28), mean = new Uint8Array(w * h), hist = new Array(256).fill(0);
    for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) {
      const a = Math.max(0, q - R), b = Math.min(w, q + R + 1), t = Math.max(0, y - R), u = Math.min(h, y + R + 1);
      const m = (I[u * (w + 1) + b] - I[t * (w + 1) + b] - I[u * (w + 1) + a] + I[t * (w + 1) + a]) / ((b - a) * (u - t));
      mean[y * w + q] = m; hist[m | 0]++;
    }
    // Latar yang jauh lebih gelap dari kertas (meja) dijadikan putih.
    let acc = 0, paper = 255;
    for (; paper > 0; paper--) { acc += hist[paper]; if (acc > w * h * 0.15) break; }
    const cut = paper * 0.62;
    for (let i = 0; i < g.length; i++) {
      const v = mean[i] < cut ? 255 : Math.max(0, Math.min(255, (g[i] / Math.max(mean[i], 1) - 0.45) * 520));
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    return c;
  }

  let engine = null, onProgress = () => {};
  function getEngine() {
    if (!engine) {
      engine = (async () => {
        if (!window.Tesseract) await new Promise((ok, no) => document.head.append(el('script', { src: 'vendor/tesseract.min.js', onload: ok, onerror: no })));
        const base = new URL('vendor/', document.baseURI).href;
        return Tesseract.createWorker(['eng', 'ind'], 1, {
          workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base + 'lang', workerBlobURL: false,
          logger: m => onProgress(m)
        });
      })();
      engine.catch(() => { engine = null; });
    }
    return engine;
  }

  function segments(data) {
    const out = [];
    (data.blocks || []).forEach(b => b.paragraphs.forEach(p => p.lines.forEach(l => {
      const text = l.words.filter(w => w.confidence > 20).map(w => w.text).join(' ').trim();
      if (/[A-Za-z0-9]/.test(text)) out.push({ text, x0: l.bbox.x0, x1: l.bbox.x1, y: (l.bbox.y0 + l.bbox.y1) / 2, h: l.bbox.y1 - l.bbox.y0 });
    })));
    return out;
  }

  async function readReceipt(canvas, alive) {
    const w = await getEngine();
    const img = clean(canvas);
    let best = null;
    // Coba beberapa cara baca; berhenti begitu jumlah pesanan cocok dengan total di struk.
    for (const [psm, rotateAuto] of [['6', true], ['11', true], ['11', false], ['4', true]]) {
      if (!alive()) return null;
      await w.setParameters({ tessedit_pageseg_mode: psm, preserve_interword_spaces: '1', user_defined_dpi: '200' });
      const { data } = await w.recognize(img, { rotateAuto }, { text: true, blocks: true });
      const r = H.parseReceipt(psm === '11' ? H.joinRows(segments(data)) : data.text);
      if (!best || r.score > best.score) best = r;
      if (best.score >= 200) break;
    }
    return best;
  }

  async function usePhoto(c) {
    photo = c;
    const mine = ++job, alive = () => mine === job;
    const p = $('prev'); p.width = c.width; p.height = c.height; p.getContext('2d').drawImage(c, 0, 0);
    p.hidden = false; $('after').hidden = true; $('busy').hidden = false; say('');
    $('stat').textContent = 'Menyiapkan pembaca struk. Pertama kali agak lama karena mengunduh sekitar 8 MB.';
    $('bar').value = 0;
    onProgress = m => {
      if (!alive() || m.status !== 'recognizing text') return;
      $('stat').textContent = 'Membaca struk…'; $('bar').value = m.progress;
    };
    try {
      const r = await readReceipt(c, alive);
      if (!alive() || !r) return;
      if (!r.items.length) say('Tidak ada pesanan yang terbaca. Coba foto lebih dekat dan terang, putar gambarnya, atau tambah pesanan sendiri di bawah.');
      else {
        const keep = st.people;
        st = Object.assign(blank(keep), { seq: st.seq });
        st.items = r.items.map(i => ({ id: id(), name: i.name, qty: i.qty, price: i.price, who: [] }));
        FEES.forEach(f => { st[f] = plain(r[f]); });
        st.taxIncluded = r.taxIncluded;
        render();
        if (r.score < 200) say(r.items.length + ' pesanan terbaca, tapi jumlahnya belum cocok dengan struk. Cek nama dan harganya di bawah, atau putar fotonya kalau tulisannya rebah.');
      }
    } catch (e) {
      console.error(e);
      if (alive()) say('Pembaca struk gagal dimuat. Cek koneksi internet, lalu coba lagi.');
    } finally {
      if (alive()) { $('busy').hidden = true; $('after').hidden = false; }
    }
  }

  render();
})();
