// Dua tugas utama aplikasi: (1) mengubah teks struk jadi daftar pesanan, (2) membagi tagihan.
(function (root) {
  'use strict';

  // ---------- Angka ----------
  // "25.000", "25,000", "Rp 25.000,00", "25rb", "25k" -> 25000
  function parseAmount(raw) {
    let s = String(raw == null ? '' : raw).toLowerCase().replace(/rp\.?|idr/g, '').replace(/\s/g, '');
    if (!s) return 0;
    const neg = /^[-(]|-$/.test(s);
    s = s.replace(/[()\-+]/g, '');
    let mult = 1;
    const k = s.match(/(rb|ribu|k|jt|juta)$/);
    if (k) {
      mult = /j/.test(k[0]) ? 1e6 : 1e3;
      s = s.slice(0, -k[0].length);
      const v = parseFloat(s.replace(',', '.'));
      return Number.isFinite(v) ? Math.round(v * mult) * (neg ? -1 : 1) : 0;
    }
    s = s.replace(/[.,]\d{1,2}$/, '').replace(/\D/g, '');
    return s ? parseInt(s, 10) * (neg ? -1 : 1) : 0;
  }

  // Bagi "amount" (bulat) menurut bobot, dan jumlahnya selalu persis sama dengan "amount".
  function allocate(amount, weights) {
    const sum = weights.reduce((a, b) => a + b, 0);
    if (!sum || !amount) return weights.map(() => 0);
    const sign = amount < 0 ? -1 : 1, abs = Math.abs(amount);
    const exact = weights.map(w => abs * w / sum);
    const out = exact.map(x => Math.floor(x + 1e-9));
    let left = abs - out.reduce((a, b) => a + b, 0);
    const order = exact.map((x, i) => [x - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (let j = 0; left > 0; j++, left--) out[order[j % order.length][1]]++;
    return out.map(x => (x * sign) || 0);
  }

  // ---------- Pembagian ----------
  // Kolom biaya boleh berisi angka ("15.000") atau persen ("10%").
  function resolveFee(raw, base) {
    const m = String(raw == null ? '' : raw).match(/^\s*(\d+(?:[.,]\d+)?)\s*%\s*$/);
    return m ? Math.round(base * parseFloat(m[1].replace(',', '.')) / 100) : parseAmount(raw);
  }

  function computeSplit(st) {
    const people = st.people, n = people.length, idx = {};
    people.forEach((p, i) => { idx[p.id] = i; });
    const items = st.items.filter(i => i.price);
    const subtotal = items.reduce((a, i) => a + i.price, 0);
    const discount = Math.abs(resolveFee(st.discount, subtotal));
    const service = resolveFee(st.service, subtotal - discount);
    const tax = resolveFee(st.tax, subtotal - discount + service);
    const other = resolveFee(st.other, subtotal);
    const total = subtotal - discount + service + (st.taxIncluded ? 0 : tax) + other;

    // Slot terakhir = pesanan yang belum ada orangnya.
    const base = new Array(n + 1).fill(0);
    const lists = base.map(() => []);
    items.forEach(it => {
      const who = it.who.map(id => idx[id]).filter(i => i !== undefined);
      if (!who.length) { base[n] += it.price; lists[n].push({ name: it.name, amount: it.price, of: 1 }); return; }
      allocate(it.price, who.map(() => 1)).forEach((v, j) => {
        base[who[j]] += v;
        lists[who[j]].push({ name: it.name, amount: v, of: who.length });
      });
    });
    const w = base.map(b => Math.max(b, 0));
    const d = allocate(discount, w), s = allocate(service, w), t = allocate(tax, w), o = allocate(other, w);
    const rows = base.map((b, i) => ({
      id: i < n ? people[i].id : null, name: i < n ? people[i].name : null, items: lists[i],
      base: b, discount: d[i], service: s[i], tax: t[i], other: o[i],
      total: b - d[i] + s[i] + (st.taxIncluded ? 0 : t[i]) + o[i]
    }));
    return { subtotal, discount, service, tax, other, total, people: rows.slice(0, n), unassigned: rows[n] };
  }

  // ---------- Baca teks struk ----------
  const D = '[\\dOoIl]';
  const GROUPED = '\\d' + D + '{0,2}(?:\\s?[.,]\\s?' + D + '{3})+(?:[.,]\\d{2}(?!\\d))?';
  const MONEY = '(?:' + GROUPED + '|\\d{3,8}(?:[.,]\\d{2}(?!\\d))?)';
  const END = new RegExp('(^|[^\\d.,])([-(]?\\s*(?:(?:rp|idr)\\.?\\s*)?[-(]?\\s*)(' + MONEY + ')\\s*(\\)|-)?[^\\dA-Za-z%]*(?:\\s[A-Za-z]{1,2})?[^\\dA-Za-z%]*$', 'i');
  const RE = {
    skip: /\b(tanggal|tgl|date|jam|time|kasir|cashier|meja|table|telp?|phone|hp|wa|npwp|invoice|nota|struk|receipt|order|trx|transaksi|pax|guest|tamu|member|po[il]n|jl|jalan|dpp|user|server|pos|check|bill no|no)\b\s*[.:#]?|www\.|\.com|@\w+\.|\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}|\d{1,2}:\d{2}/i,
    count: /\b(total|jumlah|jml|ttl)\s*(item|qty|barang|pcs|produk|menu)/i,
    subtotal: /\bsub\W*t[o0]?t|\bsub\W*ttl|\bsub\s*jumlah/i,
    service: /\bserv[il1]|\bservis|\blayanan|\bsvc|\bsrv|\bs\.?\s?c(harge|hg|rg)?\b/i,
    tax: /\bpajak|\bp\s?[b8]\s?[1ilj|]\b|\bpb-?1|\bppn|\btax|\bvat\b|\bpbjt|\bpjk/i,
    incl: /termasuk|sudah\s+inc|\binc(l|lude|luding)?\b|inkl|setelah|after/i,
    excl: /sebelum|before|\bexc?l/i,
    discount: /\bdis[ck](o?u?nt?|on)?\b|\bdiskon|\bpotongan|\bpot\b/i,
    promo: /promo|voucher|hemat|cashback|kupon/i,
    other: /pembulatan|\brounding|\bround\b|\bongkir|\bongkos|\bdelivery|\bbiaya|\bkemasan|\bpackaging|\btake\s?away\s+charge/i,
    total: /\b(grand|g)?\W*t[o0]ta[l1i|]\b|\bttl\b|\bjumlah\b|\btagihan\b|\bamount\s+due/i,
    grand: /grand|\btagihan|\bamount\s+due/i,
    pay: /\btuna[il1]|\bcash\b|\bkembali|\bchange\b|\bdebit|\bkredit|\bcredit|\bqris|\bgopay|\bovo\b|\bdana\b|\bshopee|\bvisa\b|\bmaster\s?card|\bbca\b|\bbni\b|\bbri\b|\bmandiri|\bbayar|\bpaid|\bpayment|\bedc\b|\bcard\b/i
  };
  const letters = s => (s.match(/[a-z]/gi) || []).length;
  const money = s => parseAmount(s.replace(/\s/g, '').replace(/[Oo]/g, '0').replace(/[Il]/g, '1'));
  const cleanName = s => s.replace(/\b(rp|idr)\b\.?/gi, ' ').replace(/[|_~=*"“”«»<>{}\[\]\\]+/g, ' ')
    .replace(/^[^A-Za-z0-9(]+|[^A-Za-z0-9)%]+$/g, '').replace(/^[a-z] (?=[A-Z]{2})/, '').replace(/\s+/g, ' ').trim();

  function parseLine(line) {
    const m = line.match(END);
    if (!m) return null;
    const val = money(m[3]);
    const neg = /[-(]/.test(m[2]) || !!m[4];
    return { value: val, neg, rest: line.slice(0, m.index + m[1].length).trim(), grouped: /[.,]/.test(m[3]) };
  }

  // Satukan lagi potongan tulisan yang sebaris (nama di kiri, harga di kanan) menurut letaknya di foto.
  // Tiap potongan: { text, x0, x1, y, h }
  function joinRows(segs) {
    if (!segs.length) return '';
    const mid = a => a.slice().sort((p, q) => p - q)[a.length >> 1];
    const H0 = mid(segs.map(g => g.h));
    const group = slope => {
      const rows = [];
      segs.map(g => ({ g, y: g.y - slope * (g.x0 + g.x1) / 2 })).sort((a, b) => a.y - b.y).forEach(({ g, y }) => {
        const near = rows.filter(r => Math.abs(r.y - y) < H0 * 0.5 && r.segs.every(o => o.x1 <= g.x0 + H0 / 2 || o.x0 >= g.x1 - H0 / 2))
          .sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0];
        if (near) { near.segs.push(g); near.off += Math.abs(near.y - y); } else rows.push({ y, off: 0, segs: [g] });
      });
      return rows;
    };
    // Kemiringan foto tidak diketahui: pilih yang paling banyak menyatukan baris, lalu yang paling rapi.
    let rows = null, cost = Infinity;
    for (let k = -12; k <= 12; k++) {
      const r = group(k * 0.005), c = r.length + r.reduce((a, x) => a + x.off, 0) / (H0 * segs.length) + Math.abs(k) * 0.001;
      if (c < cost) { cost = c; rows = r; }
    }
    return rows.map(r => r.segs.sort((a, b) => a.x0 - b.x0).map(g => g.text).join('  ')).join('\n');
  }

  function parseReceipt(text) {
    const r = { items: [], subtotal: 0, discount: 0, service: 0, tax: 0, other: 0, total: 0, taxIncluded: false };
    const totals = [];
    const SECTION = /^\W*(makanan|minuman|foods?|drinks?|beverages?|desserts?|snacks?|dine\s?in|take\s?away|bungkus|notes?|catatan)\b/i;
    let pending = '', inline = false, ended = false, sawSub = false, hintIncl = false;

    String(text).split(/\r?\n/).forEach(rawLine => {
      const line = rawLine.replace(/[‘’`´]/g, "'").replace(/[—–]/g, '-').replace(/：/g, ':').replace(/，/g, ',').replace(/（/g, '(').replace(/）/g, ')')
        .replace(/[\u3000-\u9fff\uff00-\uffef]/g, ' ').replace(/^[lI|]\s+(?=[A-Za-z]{2})/, '1 ').replace(/(^|\s)[lI|]\s?([x×])(?=\s)/g, '$11$2').replace(/(\d) ?([.,]) ?(?=\d{3}(\D|$))/g, '$1$2').replace(/\s+/g, ' ').trim();
      if (!line) return;
      if (RE.tax.test(line) && RE.incl.test(line)) hintIncl = true;
      let p = parseLine(line);
      const small = !p && RE.other.test(line) && line.match(/([-(])?\s*(?:rp\.?)?\s*([-(])?(\d{1,2})\)?$/i);
      if (small) p = { value: +small[3], neg: !!(small[1] || small[2]), rest: line.slice(0, small.index).trim(), grouped: true };
      if (!p || !p.value) {
        if (/([A-Za-z=_-])\1{2,}/.test(line)) { pending = ''; return; } // garis pemisah
        pending = letters(line) >= 3 && !RE.skip.test(line) && !RE.pay.test(line) && !RE.count.test(line) && !RE.total.test(line) && !RE.tax.test(line) && !RE.subtotal.test(line) && !/^[^a-z]*(item|qty|harga|menu)\b/i.test(line) ? line : '';
        return;
      }
      const label = p.rest;
      const prev = pending;
      pending = '';
      const isTotal = RE.total.test(label);

      if (RE.count.test(label)) { if (p.grouped && r.items.length) { totals.push({ v: p.value }); ended = true; } return; }
      if (inline && prev && r.items.length && !ended && !sawSub && !SECTION.test(prev) && (isTotal || RE.subtotal.test(label))) r.items[r.items.length - 1].name += ' ' + cleanName(prev);
      if (RE.subtotal.test(label)) { r.subtotal = p.value; sawSub = true; return; }
      if (isTotal && RE.excl.test(label)) { r.subtotal = p.value; sawSub = true; return; }
      if (isTotal && RE.incl.test(label)) { totals.push({ v: p.value, grand: true }); ended = true; return; }
      if (RE.discount.test(label) || (RE.promo.test(label) && (p.neg || sawSub))) { r.discount += p.value; return; }
      if (RE.tax.test(label) && !/\bdpp\b/i.test(label)) { r.tax = r.tax && ended ? r.tax : r.tax + p.value; return; }
      if (RE.service.test(label)) { r.service += p.value; return; }
      if (RE.other.test(label)) { r.other += p.neg ? -p.value : p.value; return; }
      if (isTotal) { totals.push({ v: p.value, grand: RE.grand.test(label) }); ended = true; return; }
      if (RE.pay.test(label)) { if (r.items.length) ended = true; return; }
      if (ended || sawSub) return;
      if (p.neg && r.items.length && !RE.skip.test(line)) { r.discount += p.value; return; }
      if (p.neg || RE.skip.test(line) || (!p.grouped && p.value < 500)) return;

      // Sisa baris: nama, jumlah, dan mungkin harga satuan.
      let rest = label, qty = 1, unit = 0, m, times = false;
      if ((m = rest.match(new RegExp('(?:^|\\s|[x@*])((?:rp\\.?\\s*)?' + GROUPED + '|\\d{4,7})\\s*$', 'i'))) && (/[.,]/.test(m[1]) || p.value % +m[1].replace(/\D/g, '') === 0)) {
        unit = money(m[1].replace(/rp\.?/i, '')); rest = rest.slice(0, rest.length - m[1].length).trim();
      }
      if ((m = rest.match(/(?:^|\s)(\d{1,3})\s*(?:pcs|porsi|pc)?\s*([x×@*]*)\s*@?$/i)) && (m[2] || (unit && m[1] * unit === p.value) || !letters(rest) || /@$/.test(rest))) {
        qty = +m[1] || 1; times = !!m[2]; rest = rest.slice(0, m.index).trim();
      } else if ((m = rest.match(/(?:^|\s)[x×]\s?(\d{1,2})$/i))) {
        qty = +m[1] || 1; rest = rest.slice(0, m.index).trim();
      } else if (/@$/.test(rest)) { times = true; rest = rest.slice(0, -1).trim(); }
      if ((m = rest.match(/^\W*(\d{1,2})\s*[x×]?\s+(?=\S*[A-Za-z]{2})/i))) {
        if (qty === 1) qty = +m[1] || 1;
        rest = rest.slice(m[0].length);
      }
      let name = cleanName(rest);
      const own = letters(name) >= 2, last = r.items[r.items.length - 1];
      // Nama panjang yang terpotong ke dua baris disatukan lagi.
      if (own && prev && !SECTION.test(prev)) {
        const head = prev.match(/^\W*(\d{1,2})\s*[x×]?\s+(?=[A-Za-z])(.*)$/i);
        if (head && !/^\W*\d/.test(label)) { name = cleanName(head[2]) + ' ' + name; if (qty === 1) qty = +head[1] || 1; }
        else if (last && inline) last.name += ' ' + cleanName(prev);
      }
      inline = own;
      if (!own) {
        if (prev) name = cleanName(prev);
        else {
          // Baris rincian "2 x 25.000" di bawah pesanan yang harganya sudah terbaca.
          if (last && qty > 1 && last.price === qty * p.value) { last.qty = qty; last.alt = 0; return; }
          if (last && times) { if (last.qty === 1 && last.price > p.value && last.price % p.value === 0 && last.price / p.value < 100) last.qty = last.price / p.value; return; }
          name = 'Pesanan ' + (r.items.length + 1);
        }
        const lead = name.match(/^(\d{1,2})\s*[x×]?\s+(?=[A-Za-z])/i);
        if (lead) { if (qty === 1) qty = +lead[1] || 1; name = name.slice(lead[0].length); }
      }
      // Jumlah porsi bisa dihitung dari harga total dibagi harga satuan.
      if (unit && qty === 1 && p.value > unit && p.value % unit === 0 && p.value / unit < 100) qty = p.value / unit;
      let price = p.value, alt = 0;
      if (!unit && times && qty > 1) {
        if (own) alt = p.value * qty; else { price = p.value * qty; alt = p.value; }
      }
      r.items.push({ name, qty, price, alt });
    });

    // Total: utamakan "grand total"; kalau ada beberapa "total", yang pertama berarti subtotal.
    if (totals.length) {
      const g = totals.filter(t => t.grand);
      r.total = g.length ? g[g.length - 1].v : totals[totals.length - 1].v;
      if (!r.subtotal && totals.length > 1 && totals[0].v < r.total) r.subtotal = totals[0].v;
    }

    const extras = r.service + r.other - r.discount;
    const sum = k => r.items.reduce((a, i) => a + (k && i.alt ? i.alt : i.price), 0);
    const fits = s => (r.subtotal && s === r.subtotal) ||
      (r.total && [s + extras + r.tax, s + extras].some(v => Math.abs(v - r.total) <= 2));
    if (!fits(sum(0)) && fits(sum(1))) r.items.forEach(i => { if (i.alt) i.price = i.alt; });
    r.items.forEach(i => { delete i.alt; });

    const s = sum(0), off = v => Math.abs(v - r.total);
    if (r.tax) {
      const b = fits(s) || !r.subtotal ? s : r.subtotal;
      if (r.total && off(b + extras + r.tax) <= 2) r.taxIncluded = false;
      else if (r.total && off(b + extras) <= 2) r.taxIncluded = true;
      else r.taxIncluded = hintIncl;
    }
    // Pembulatan kecil yang tidak tercetak sebagai baris sendiri.
    r.match = r.items.length > 0 && fits(s);
    const calc = s + extras + (r.taxIncluded ? 0 : r.tax);
    const full = !!r.total && Math.abs(calc - r.total) <= 2;
    r.score = (r.match ? 100 : 0) + (full ? 100 : 0) + Math.min(r.items.length, 30) + (r.total ? 5 : 0) + (r.subtotal ? 3 : 0);
    if (full && calc !== r.total) r.other += r.total - calc;
    return r;
  }

  // ---------- Nama toko dan tanggal ----------
  const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const MON = { jan: 1, feb: 2, peb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, ags: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, nop: 11, des: 12, dec: 12 };
  const isoDate = (y, m, d) => {
    y = +y; m = +m; d = +d;
    if (y < 100) y += 2000;
    if (m > 12 && d <= 12) [m, d] = [d, m];
    const t = new Date(Date.UTC(y, m - 1, d));
    if (y < 2000 || y > 2099 || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return '';
    return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  };
  function findDate(text) {
    for (const raw of String(text).split(/\r?\n/)) {
      if (/npwp|telp|phone|\bwa\b/i.test(raw)) continue;
      const line = raw.replace(/\s*([\/-])\s*/g, '$1');
      let m, r = '';
      if ((m = line.match(/(?:^|\D)(20\d{2})[\/.-](\d{1,2})[\/.-](\d{1,2})(?!\d)/))) r = isoDate(m[1], m[2], m[3]);
      if (!r && (m = line.match(/(?:^|[^\d.\/-])(\d{1,2})([\/.-])(\d{1,2})\2(20\d{2}|\d{2})(?![\d]|[.\/-]\d)/))) r = isoDate(m[4], m[3], m[1]);
      if (!r && (m = line.match(/(?:^|\D)(\d{1,2})[\s.\/-]*([a-z]{3})[a-z]*[\s.,'\/-]*(20\d{2}|\d{2})(?!\d)/i)) && MON[m[2].toLowerCase()]) r = isoDate(m[3], MON[m[2].toLowerCase()], m[1]);
      if (!r && (m = line.match(/\b([a-z]{3})[a-z]*\.?\s*(\d{1,2}),?\s*(20\d{2})(?!\d)/i)) && MON[m[1].toLowerCase()]) r = isoDate(m[3], MON[m[1].toLowerCase()], m[2]);
      if (r) return r;
    }
    return '';
  }
  // Nama toko: baris tulisan pertama di atas struk yang bukan alamat, tanggal, atau pesanan.
  function findStore(text) {
    const lines = String(text).split(/\r?\n/).slice(0, 5);
    for (const raw of lines) {
      const line = raw.replace(/\s+/g, ' ').trim(), p = parseLine(line);
      if (findDate(line) || RE.count.test(line) || RE.total.test(line)) return '';
      if (/(.)\1{3,}/.test(line) || letters(line) < 3 || letters(line) < line.replace(/\s/g, '').length * 0.5) continue;
      if (/^\W*(selamat datang|welcome|struk|receipt|nota|invoice|bill|guest check|copy|reprint|item|qty|dine\s?in|take\s?away)\b/i.test(line)) continue;
      if (/\b(jl|jln|jalan|telp?|phone|npwp|kasir|cashier|meja|table|order|date|time|tanggal|tgl)\b/i.test(line)) return '';
      if (p && p.grouped) return '';
      return cleanName(line.replace(/[\s/|:-]*(?:\+62|0)\d[\d\s-]{6,}$/, ""));
    }
    return '';
  }
  const longDate = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? +m[3] + ' ' + MONTHS[m[2] - 1] + ' ' + m[1] : ''; };

  // ---------- Pesan untuk WhatsApp dan Salin ----------
  const rupiah = n => (n < 0 ? '-' : '') + 'Rp' + String(Math.abs(n)).replace(/\B(?=(\d{3})+$)/g, '.');
  function composeMessage(st, r) {
    const plain = s => String(s || '').replace(/[*_~`\n]+/g, ' ').replace(/\s+/g, ' ').trim();
    const bold = s => '*' + s + '*';
    const head = [];
    if (plain(st.store)) head.push(bold(plain(st.store)));
    if (longDate(st.date)) head.push(longDate(st.date));
    head.push(bold('Total bill: ' + rupiah(r.total)));
    const block = (name, b) => {
      const out = [bold(name + ': ' + rupiah(b.total))], add = (k, v) => out.push('• ' + k + ': ' + rupiah(v));
      b.items.forEach(i => add((plain(i.name) || 'Pesanan') + (i.of > 1 ? ' (dibagi ' + i.of + ')' : ''), i.amount));
      if (b.discount) add('Diskon', -b.discount);
      if (b.service) add('Servis', b.service);
      if (b.tax && !st.taxIncluded) add('Pajak', b.tax);
      if (b.other) add('Biaya lain', b.other);
      return out.join('\n');
    };
    const parts = [head.join('\n')];
    r.people.filter(b => b.items.length).forEach(b => parts.push(block(plain(b.name) || 'Tanpa nama', b)));
    if (r.unassigned.items.length) parts.push(block('Belum ada yang bayar', r.unassigned));
    return parts.join('\n\n');
  }

  const api = { parseAmount, allocate, resolveFee, computeSplit, joinRows, parseReceipt, findDate, findStore, composeMessage };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Hitung = api;
})(typeof self !== 'undefined' ? self : this);
