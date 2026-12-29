// Ubah keluaran model (peluang tiap huruf di tiap kolom gambar) menjadi teks, dibantu kamus.
(function (root) {
  'use strict';
  // Kolom 0 = kosong, 1..95 = ASCII 32..126
  const CH = 96, code = c => c.charCodeAt(0) - 31, NEG = -1e9;
  const add = (a, b) => a < b ? add(b, a) : (b < a - 30 ? a : a + Math.log1p(Math.exp(b - a)));

  // log peluang bahwa kolom t0..t1 berbunyi "word" (CTC)
  function score(lp, t0, t1, word) {
    const L = word.length, n = 2 * L + 1;
    let a = new Float64Array(n).fill(NEG), b = new Float64Array(n);
    const sym = i => i & 1 ? code(word[i >> 1]) : 0;
    a[0] = lp[t0 * CH]; a[1] = lp[t0 * CH + sym(1)];
    for (let t = t0 + 1; t < t1; t++) {
      for (let i = 0; i < n; i++) {
        let v = a[i];
        if (i > 0) v = add(v, a[i - 1]);
        if (i > 1 && (i & 1) && sym(i) !== sym(i - 2)) v = add(v, a[i - 2]);
        b[i] = v + lp[t * CH + sym(i)];
      }
      const c = a; a = b; b = c;
    }
    return add(a[n - 1], a[n - 2]);
  }

  function dist(a, b, max) {
    let p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const c = [i]; let m = i;
      for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); if (c[j] < m) m = c[j]; }
      if (m > max) return max + 1;
      p = c;
    }
    return p[b.length];
  }
  // Pecah jadi kata-kata kamus (minimal 3 huruf per kata), sesedikit mungkin. Hasilnya panjang tiap kata.
  function split(s, dict) {
    const best = [[]];
    for (let e = 3; e <= s.length; e++) for (let b = 0; b <= e - 3; b++) {
      if (best[b] && (!best[e] || best[b].length + 1 < best[e].length) && dict.has(s.slice(b, e))) best[e] = best[b].concat(e - b);
    }
    return best[s.length];
  }
  const dress = (w, like) => like === like.toUpperCase() ? w.toUpperCase() : /^[A-Z]/.test(like) ? w[0].toUpperCase() + w.slice(1) : w;

  // lp: Float32Array T x 96 berisi log peluang
  function decode(lp, T, words, opt) {
    const o = Object.assign({ bonus: 3, sure: 0.9, far: 0.45 }, opt), dict = o.set || new Set(words);
    const out = [];
    let prev = 0;
    for (let t = 0; t < T; t++) {
      let k = 0;
      for (let c = 1; c < CH; c++) if (lp[t * CH + c] > lp[t * CH + k]) k = c;
      if (k && k !== prev) out.push({ c: String.fromCharCode(k + 31), t, p: Math.exp(lp[t * CH + k]) });
      prev = k;
    }
    const conf = out.length ? out.reduce((a, x) => a + x.p, 0) / out.length : 0;
    const groups = [];
    let g = null;
    out.forEach(x => { if (x.c === ' ') { g = null; return; } if (!g) groups.push(g = []); g.push(x); });
    const text = groups.map((w, i) => {
      const raw = w.map(x => x.c).join('');
      const m = raw.match(/^([^A-Za-z0-9]*)(.*?)([^A-Za-z0-9]*)$/), core = m[2];
      const alpha = (core.match(/[A-Za-z]/g) || []).length;
      if (core.length < 3 || alpha < core.length * 0.6 || !words.length) return raw;
      const low = core.toLowerCase();
      if (dict.has(low)) return raw;
      const mine = w.slice(m[1].length, w.length - m[3].length);
      const weak = Math.min(...mine.map(x => x.p));
      if (weak < o.sure) {
        // Batas kolom kata ini: tengah-tengah antara huruf tetangga.
        const L = m[1].length ? w[m[1].length - 1].t : i ? groups[i - 1][groups[i - 1].length - 1].t : -1;
        const R = m[3].length ? w[w.length - m[3].length].t : i + 1 < groups.length ? groups[i + 1][0].t : T;
        const t0 = L < 0 ? 0 : (L + mine[0].t + 1) >> 1, t1 = R >= T ? T : Math.max(mine[mine.length - 1].t + 1, (R + mine[mine.length - 1].t + 1) >> 1);
        const max = Math.max(1, Math.floor(core.length * o.far));
        let best = core, top = score(lp, t0, t1, core);
        words.forEach(v => {
          if (v.length < 3 || Math.abs(v.length - low.length) > max || dist(low, v, max) > max) return;
          const q = dress(v, core), s = score(lp, t0, t1, q) + o.bonus;
          if (s > top) { top = s; best = q; }
        });
        if (best !== core) return m[1] + best + m[3];
      }
      // Kata-kata yang menempel: "BLACKPEPPERMEATBALL"
      const cut = split(low, dict);
      if (cut) { let k = 0; return m[1] + cut.map(n => core.slice(k, k += n)).join(' ') + m[3]; }
      return raw;
    }).join(' ');
    return { text, conf };
  }
  const api = { decode, score };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Baca = api;
})(typeof self !== 'undefined' ? self : this);
