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
      const qty = el('span', { className: 'qty soft', textContent: it.qty > 1 ? it.qty + ' porsi' : '' });
      return el('div', { className: 'item' }, el('div', { className: 'top' }, name, qty, price, x), chips);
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
    $('check').hidden = !want || !r.subtotal;
    $('check').classList.toggle('good', !diff);
    if (!diff) $('check').textContent = 'Cocok dengan total di struk.';
    else $('check').textContent = 'Hitungan ' + rp(r.total) + ', tapi total di struk ' + rp(want) + ' (' + (diff > 0 ? 'lebih ' : 'kurang ') + rp(Math.abs(diff)) + '). Cek lagi harga, pajak, atau pesanan yang salah terbaca.';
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
  const phone = matchMedia('(pointer: coarse)').matches;
  const say = (t, good) => { $('msg').textContent = t; $('msg').hidden = !t; $('msg').classList.toggle('good', !!good); };
  function stopStream() { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; $('video').srcObject = null; }
  function closeCam() { stopStream(); $('cam').hidden = true; $('pickers').hidden = false; }
  async function startCam(deviceId) {
    stopStream();
    const video = { width: { ideal: 3840 }, height: { ideal: 2160 } };
    if (deviceId) video.deviceId = { exact: deviceId }; else video.facingMode = { ideal: 'environment' };
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video });
    $('video').srcObject = stream; $('cam').hidden = false; $('pickers').hidden = true;
    await $('video').play();
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
    const now = stream.getVideoTracks()[0].getSettings().deviceId;
    $('cams').replaceChildren(...cams.map((d, i) => el('option', { value: d.deviceId, textContent: d.label || 'Kamera ' + (i + 1), selected: d.deviceId === now })));
    $('cams').hidden = cams.length < 2;
  }
  function camError(e) {
    closeCam();
    say(e.name === 'NotAllowedError' ? 'Izin kamera ditolak. Izinkan kamera untuk situs ini di pengaturan browser, atau pakai "Pilih gambar struk".'
      : e.name === 'NotFoundError' ? 'Tidak ada kamera di perangkat ini. Pakai "Pilih gambar struk".'
      : 'Kamera gagal dibuka. Mungkin sedang dipakai aplikasi lain. Tutup dulu aplikasinya, atau pakai "Pilih gambar struk".');
  }
  $('open').onclick = async () => {
    say('');
    getEngine().catch(() => {}); // unduh pembaca sambil struk diarahkan
    // Di HP, aplikasi kamera bawaan jauh lebih tajam daripada video di halaman web.
    if (phone) return $('shot').click();
    if (!navigator.mediaDevices) return say('Kamera tidak bisa dibuka di browser ini. Pakai "Pilih gambar struk".');
    $('open').disabled = true;
    try { await startCam(); } catch (e) { camError(e); }
    $('open').disabled = false;
  };
  $('cams').onchange = async e => { try { await startCam(e.target.value); } catch (err) { camError(err); } };
  $('close').onclick = closeCam;
  addEventListener('pagehide', closeCam);

  // Ambil beberapa gambar berturut-turut, lalu pakai yang paling tajam.
  function sharpness(c) {
    const w = 480, h = Math.round(c.height * w / c.width), t = el('canvas', { width: w, height: h }), x = t.getContext('2d', { willReadFrequently: true });
    x.drawImage(c, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data;
    let s = 0;
    for (let y = 1; y < h - 1; y++) for (let q = 1; q < w - 1; q++) {
      const i = (y * w + q) * 4 + 1, v = 4 * d[i] - d[i - 4] - d[i + 4] - d[i - w * 4] - d[i + w * 4];
      s += v * v;
    }
    return s;
  }
  $('snap').onclick = async () => {
    const v = $('video');
    if (!v.videoWidth) return;
    $('snap').disabled = true;
    let best = null, top = -1;
    for (let i = 0; i < 5 && stream; i++) {
      const c = toCanvas(v, v.videoWidth, v.videoHeight), s = sharpness(c);
      if (s > top) { top = s; best = c; }
      await new Promise(r => setTimeout(r, 90));
    }
    $('snap').disabled = false;
    if (!stream || !best) return;
    closeCam(); usePhoto(best);
  };
  $('file').onchange = $('shot').onchange = async e => {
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
  $('turn').onclick = () => { if (photo) usePhoto(rotate(photo, 90)); };
  function toCanvas(src, w, h) {
    const k = Math.min(1, 2600 / Math.max(w, h));
    const c = el('canvas', { width: Math.round(w * k), height: Math.round(h * k) });
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return c;
  }
  function rotate(src, deg) {
    const a = deg * Math.PI / 180, s = Math.abs(Math.sin(a)), k = Math.abs(Math.cos(a));
    const c = el('canvas', { width: Math.round(src.width * k + src.height * s), height: Math.round(src.width * s + src.height * k) }), x = c.getContext('2d');
    x.fillStyle = '#777'; x.fillRect(0, 0, c.width, c.height);
    x.translate(c.width / 2, c.height / 2); x.rotate(a); x.drawImage(src, -src.width / 2, -src.height / 2);
    return c;
  }

  // ---------- Baca struk (PP-OCRv6) ----------
  // Cari kemiringan tulisan: pada sudut yang pas, baris tulisan dan sela kosongnya paling jelas terpisah.
  function survey(src, size) {
    const k = size / Math.max(src.width, src.height), w = Math.round(src.width * k), h = Math.round(src.height * k);
    const c = el('canvas', { width: w, height: h }), x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, w, h);
    const im = x.getImageData(0, 0, w, h), d = im.data, g = new Uint8Array(w * h), I = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) { let s = 0; for (let q = 0; q < w; q++) { const i = y * w + q; g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8; s += g[i]; I[(y + 1) * (w + 1) + q + 1] = I[y * (w + 1) + q + 1] + s; } }
    const R = Math.round(size / 62), mean = new Float32Array(w * h), hist = new Array(256).fill(0);
    for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) {
      const a = Math.max(0, q - R), b = Math.min(w, q + R + 1), t = Math.max(0, y - R), u = Math.min(h, y + R + 1);
      const m = (I[u * (w + 1) + b] - I[t * (w + 1) + b] - I[u * (w + 1) + a] + I[t * (w + 1) + a]) / ((b - a) * (u - t));
      mean[y * w + q] = m; hist[m | 0]++;
    }
    let acc = 0, paper = 255;
    for (; paper > 0; paper--) { acc += hist[paper]; if (acc > w * h * 0.04) break; }
    return { c, x, im, g, mean, paper, w, h, k };
  }
  // Daerah kertas di foto, sebagai satu kotak.
  function paperBox(src) {
    const { mean, paper, w, h, k } = survey(src, 560), col = new Array(w).fill(0), row = new Array(h).fill(0);
    for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) if (mean[y * w + q] > paper * 0.75) { col[q]++; row[y]++; }
    const span = (a, min) => { let i = 0, j = a.length - 1; while (i < j && a[i] < min) i++; while (j > i && a[j] < min) j--; return [i, j + 1]; };
    const [x0, x1] = span(col, Math.max(...col) * 0.3), [y0, y1] = span(row, Math.max(...row) * 0.3);
    return { x: x0 / k, y: y0 / k, w: (x1 - x0) / k, h: (y1 - y0) / k };
  }
  // Pertegas tinta terhadap kertas, supaya letak tulisan buram tetap ketemu.
  function boost(src) {
    const { c, x, im, g, mean, paper } = survey(src, Math.max(src.width, src.height));
    for (let i = 0; i < g.length; i++) im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = mean[i] < paper * 0.6 ? 255 : Math.max(0, Math.min(255, 255 - (1 - g[i] / Math.max(mean[i], 1)) * 900));
    x.putImageData(im, 0, 0);
    return c;
  }
  function findTilt(src) {
    const { g, mean, paper, w, h } = survey(src, 560);
    const xs = [], ys = [];
    for (let y = 2; y < h - 2; y++) for (let q = 2; q < w - 2; q++) { const i = y * w + q; if (mean[i] > paper * 0.68 && g[i] < mean[i] * 0.88) { xs.push(q); ys.push(y); } }
    if (xs.length < 150) return 0;
    const score = deg => {
      const t = Math.tan(deg * Math.PI / 180), bins = new Float64Array(h + 2 * w);
      for (let i = 0; i < xs.length; i++) bins[Math.round(ys[i] - xs[i] * t) + w]++;
      let s = 0; for (let i = 1; i < bins.length; i++) s += (bins[i] - bins[i - 1]) ** 2;
      return s;
    };
    let best = 0, top = score(0) * 1.03;
    for (let a = -20; a <= 20; a += 0.5) { const s = score(a); if (s > top) { top = s; best = a; } }
    return best;
  }

  const BASE = new URL('vendor/', document.baseURI).href, STORE = 'split-bill-ocr-2';
  const FILES = [['wasm', 'ort-wasm-simd-threaded.wasm', 14848852], ['det', 'model/det.onnx', 4984213], ['quick', 'model/rec-small.onnx', 10636750], ['rec', 'model/rec-medium.onnx', 38338302], ['dict', 'model/dict.txt', 74948]];
  let engine = null, loaded = 0, onLoad = () => {}, onRead = () => {};
  if (window.caches) caches.delete('split-bill-ocr-1').catch(() => {}); // model versi lama
  async function getFile(path) {
    let store = null;
    try { store = await caches.open(STORE); const hit = await store.match(BASE + path); if (hit) return hit.arrayBuffer(); } catch (e) { store = null; }
    const res = await fetch(BASE + path + '?v=3');
    if (!res.ok) throw new Error(path + ' ' + res.status);
    const parts = [], rd = res.body.getReader();
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); loaded += value.length; onLoad(); }
    const blob = new Blob(parts);
    if (store) store.put(BASE + path, new Response(blob)).catch(() => {});
    return blob.arrayBuffer();
  }
  function makeWorker() {
    const w = new Worker(BASE + 'ocr-worker.js?v=3', { type: 'module' });
    let n = 0, job = null;
    w.onerror = e => { if (job) job.no(new Error(e.message || 'Pembaca struk berhenti')); job = null; };
    w.onmessage = ({ data }) => {
      if (!job) return;
      if (data.progress) return job.step && job.step();
      const j = job; job = null;
      data.error ? j.no(new Error(data.error)) : j.ok(data);
    };
    return { stop: () => w.terminate(), call: (m, move, step) => new Promise((ok, no) => { m.id = ++n; job = { ok, no, step }; w.postMessage(m, move); }) };
  }
  function getEngine() {
    if (!engine) {
      loaded = 0;
      engine = (async () => {
        const files = {};
        await Promise.all(FILES.map(async ([k, p]) => { files[k] = await getFile(p); }));
        // Komputer dengan banyak inti membaca beberapa potongan sekaligus.
        const cores = navigator.hardwareConcurrency || 2, count = phone ? 1 : Math.max(1, Math.min(3, cores >> 1));
        const team = [];
        for (let i = 0; i < count; i++) team.push(makeWorker());
        const quit = () => { team.forEach(w => w.stop()); engine = null; };
        try {
          await Promise.all(team.map((w, i) => {
            const own = {};
            for (const k in files) own[k] = i < count - 1 ? files[k].slice(0) : files[k];
            return w.call({ type: 'init', base: BASE, files: own }, Object.values(own));
          }));
        } catch (e) { quit(); throw e; }
        const find = async c => { const image = await createImageBitmap(c); return (await team[0].call({ type: 'find', image }, [image])).boxes; };
        return async (canvas, hard) => {
          try {
            let boxes = hard ? [] : await find(canvas);
            if (hard || boxes.length < 5) {
              // Terlalu buram untuk ditemukan sekaligus: tegaskan tintanya, cari di dua ukuran, lalu gabungkan.
              const paper = paperBox(canvas), big = zoom(canvas, [paper], 2.5), small = zoom(canvas, [paper], 1.6), k = big.width / small.width;
              const again = await find(boost(big));
              const inside = (b, o) => { const x = b.x + b.w / 2, y = b.y + b.h / 2; return x > o.x && x < o.x + o.w && y > o.y + o.h * 0.25 && y < o.y + o.h * 0.75; };
              (await find(boost(small))).forEach(b => {
                const v = { x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k };
                if (!again.some(o => inside(v, o) || inside(o, v))) again.push(v);
              });
              if (again.length > boxes.length) { boxes = again; canvas = big; }
            }
            const mid = () => boxes.map(b => b.h).sort((a, b) => a - b)[boxes.length >> 1] || 0;
            // Tulisan kecil: potong ke bagian tulisannya dan perbesar, supaya baris yang rapat tidak menyatu.
            if (!hard && boxes.length > 3 && mid() < 40) {
              const big = zoom(canvas, boxes, Math.min(2.5, 56 / mid()));
              const again = await find(big);
              if (again.length >= boxes.length * 0.8) { boxes = again; canvas = big; }
            }
            // Kotak yang memuat dua baris dibelah.
            const h = mid();
            boxes = boxes.flatMap(b => b.h > h * 1.6 && b.h < h * 2.6 && b.w > b.h * 1.5
              ? [{ ...b, h: b.h * 0.54 }, { ...b, y: b.y + b.h * 0.46, h: b.h * 0.54 }] : [b]);
            let done = 0;
            const step = () => onRead(++done / boxes.length);
            const parts = await Promise.all(team.map(async (w, i) => {
              const mine = boxes.filter((b, j) => j % count === i);
              if (!mine.length) return [];
              const image = await createImageBitmap(canvas);
              return (await w.call({ type: 'read', image, boxes: mine }, [image], step)).boxes;
            }));
            return { boxes: parts.flat(), img: canvas };
          } catch (e) { quit(); throw e; }
        };
      })();
      engine.catch(() => { engine = null; });
    }
    return engine;
  }

  // Potong foto ke daerah kotak-kotak tulisan, lalu perbesar.
  function zoom(src, boxes, k) {
    const pad = 30, x0 = Math.max(0, Math.min(...boxes.map(q => q.x)) - pad), y0 = Math.max(0, Math.min(...boxes.map(q => q.y)) - pad);
    const w = Math.min(src.width, Math.max(...boxes.map(q => q.x + q.w)) + pad) - x0, h = Math.min(src.height, Math.max(...boxes.map(q => q.y + q.h)) + pad) - y0;
    k = Math.min(k, 2000 / Math.max(w, h));
    const c = el('canvas', { width: Math.round(w * k), height: Math.round(h * k) }), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(src, x0, y0, w, h, 0, 0, c.width, c.height);
    return c;
  }

  async function readReceipt(canvas, alive) {
    const read = await getEngine();
    let best = null;
    const attempt = async (img, hard) => {
      const got = await read(img, hard), boxes = got.boxes;
      img = got.img;
      const flat = boxes.filter(b => b.w > b.h * 0.8 || b.text.length < 3);
      const r = H.parseReceipt(H.joinRows(flat.map(b => ({ text: b.text, x0: b.x, x1: b.x + b.w, y: b.y + b.h / 2, h: b.h * 0.6 }))));
      r.boxes = boxes; r.img = img;
      r.fits = r.score >= 200;
      r.score -= Math.min(20, r.items.filter(i => /^Pesanan \d+$/.test(i.name)).length * 5); // nama yang belum terbaca
      r.sure = boxes.reduce((a, b) => a + b.conf * b.text.length, 0) / (boxes.reduce((a, b) => a + b.text.length, 0) || 1);
      if (!best || r.score > best.score) best = r;
      return r;
    };
    const straight = c => { const t = findTilt(c); return Math.abs(t) >= 0.5 ? rotate(c, -t) : c; };
    // Buang meja atau latar di sekitar kertas, supaya pembacaan lebih cepat dan tidak terkecoh.
    const paperOnly = c => { const b = paperBox(c), part = b.w * b.h / (c.width * c.height); return part > 0.08 && part < 0.8 ? zoom(c, [b], 1) : null; };
    const flat = straight(canvas), cut = paperOnly(flat), first = await attempt(cut || flat);
    if (best.score >= 200 || !alive()) return best;

    // Foto rebah atau terbalik: coba arah lain.
    const long = first.boxes.filter(b => b.text.length > 3), tall = long.filter(b => b.h > b.w * 1.5).length > long.length / 2;
    if (long.length > 2 && (tall || first.sure < 0.88)) {
      for (const deg of tall ? [90, 270] : [180]) { const turned = rotate(canvas, deg); (await attempt(straight(turned))).sideways = turned; if (best.score >= 200 || !alive()) return best; }
    }
    // Masih belum cocok: potong ke kertasnya saja, pertegas tintanya, lalu cari lagi.
    await attempt(straight(best.sideways || canvas), true);
    if (cut && best.score < 100 && alive()) await attempt(flat);
    return best;
  }

  async function usePhoto(c) {
    photo = c;
    const mine = ++job, alive = () => mine === job;
    const p = $('prev'); p.width = c.width; p.height = c.height; p.getContext('2d').drawImage(c, 0, 0);
    p.hidden = false; $('after').hidden = true; $('busy').hidden = false; say('');
    const size = FILES.reduce((a, f) => a + f[2], 0), mb = n => Math.round(n / 1048576);
    let ready = false;
    onLoad = () => {
      if (!alive() || ready) return;
      $('stat').textContent = 'Mengunduh pembaca struk, sekali saja: ' + mb(loaded) + ' dari ' + mb(size) + ' MB';
      $('bar').value = loaded / size;
    };
    $('stat').textContent = 'Menyiapkan pembaca struk…'; $('bar').value = 0;
    if (loaded && loaded < size) onLoad();
    try {
      await getEngine();
      ready = true;
      if (!alive()) return;
      $('stat').textContent = 'Membaca struk…'; $('bar').removeAttribute('value');
      onRead = v => { if (alive()) $('bar').value = v; };
      const r = await readReceipt(c, alive);
      if (!alive() || !r) return;
      if (r.img) { p.width = r.img.width; p.height = r.img.height; p.getContext('2d').drawImage(r.img, 0, 0); }
      if (!r.items.length) say('Tidak ada pesanan yang terbaca. Foto lebih dekat di tempat terang, atau tambah pesanan sendiri di bawah.');
      else {
        const keep = st.people;
        st = Object.assign(blank(keep), { seq: st.seq });
        st.items = r.items.map(i => ({ id: id(), name: i.name, qty: i.qty, price: i.price, who: [] }));
        FEES.forEach(f => { st[f] = plain(r[f]); });
        st.taxIncluded = r.taxIncluded;
        render();
        if (r.fits && r.score < 200) say('Jumlahnya cocok dengan total di struk, tapi ada nama pesanan yang tidak terbaca. Isi namanya di bawah.');
        else if (r.fits) say(r.items.length + ' pesanan terbaca dan jumlahnya cocok dengan total di struk.', true);
        else say(r.items.length + ' pesanan terbaca, tapi jumlahnya belum cocok dengan struk. Cek nama dan harganya di bawah, atau foto ulang lebih dekat.');
      }
    } catch (e) {
      console.error(e);
      if (alive()) say('Pembaca struk gagal dimuat. Cek koneksi internet, lalu coba lagi. Kamu juga bisa menambah pesanan sendiri di bawah.');
    } finally {
      if (alive()) { $('busy').hidden = true; $('after').hidden = false; }
    }
  }

  render();
})();
