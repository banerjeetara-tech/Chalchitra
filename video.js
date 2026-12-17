// Chalchitra Video: grade clips with the same GPU pipeline and looks as photos, trim them, turn edited photos into a
// reel, and export 9:16 Reels, Stories and WhatsApp Status videos with text. Runs on its own WebGL context
// (window.CHAL.Engine on a canvas of its own), so the Photo editor keeps its state while you work here.
//
// A frame is made in three steps:
//   1. source: the video at the playhead (a clip), or the photos laid out with motion and transitions (a reel)
//   2. grade:  the source through the photo engine with the video's own recipe V.P (skipped when nothing is set)
//   3. frame:  the graded picture fitted into the output shape (blurred fill, crop or bars), then the text on top
// The preview draws step 3 to a screen-sized canvas; an export draws it to a full-size canvas that MediaRecorder
// records in real time, with the clip's own sound and the music mixed in Web Audio.
(function () {
'use strict';
const C = window.CHAL; if (!C) return;
const { el, icon, toast, store, sub } = C;
const $ = s => document.querySelector(s);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const even = v => Math.max(2, Math.round(v / 2) * 2);
const fmtT = t => { t = Math.max(0, t || 0); const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
const fmtX = r => (Math.round(r * 100) / 100) + '×';
const fmtS = t => (Math.round(t * 10) / 10).toFixed(1) + ' s';
const easeIO = p => p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
const easeOut = p => 1 - Math.pow(1 - p, 3);
const easeBack = p => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
const DPR = () => Math.min(window.devicePixelRatio || 1, 2);
const reduceMotion = C.reduceMotion;

// ---- the project ----------------------------------------------------------------------------------------------
const FORMATS = [['orig', 'Original'], ['9:16', '9:16'], ['4:5', '4:5'], ['1:1', '1:1'], ['16:9', '16:9']];
const RATIO = { '9:16': [9, 16], '4:5': [4, 5], '1:1': [1, 1], '16:9': [16, 9] };
const FONTS = {
  clean: { name: 'Clean', w: '600', f: 'Inter, system-ui, sans-serif', load: '600 20px Inter' },
  bold: { name: 'Bold', w: '800', f: 'Archivo, Impact, "Arial Black", sans-serif', load: '800 20px Archivo' },
  serif: { name: 'Serif', w: '700', f: '"Playfair Display", Georgia, serif', load: '700 20px "Playfair Display"' },
  italic: { name: 'Italic', w: 'italic 400', f: '"Playfair Display", Georgia, serif', load: 'italic 400 20px "Playfair Display"' },
  script: { name: 'Script', w: '500', f: 'Caveat, "Segoe Script", "Brush Script MT", cursive', load: '500 20px Caveat' },
  type: { name: 'Type', w: '400', f: '"Courier Prime", "Courier New", monospace', load: '400 20px "Courier Prime"' }
};
const SWATCHES = ['#ffffff', '#111111', '#2f6bff', '#e5484d', '#ffe14d', '#7be0a6', '#62c6ff', '#c79bff'];
const TRANS = [['none', 'Cut'], ['fade', 'Fade'], ['dip', 'Dip'], ['slide', 'Slide'], ['zoom', 'Zoom'], ['wipe', 'Wipe']];
const DEFP = JSON.stringify(C.newP());
const V = {
  kind: null,                  // 'clip' | 'reel'
  name: '',
  video: null, url: null, vw: 0, vh: 0, dur: 0, inT: 0, outT: 0, hasAudio: true,
  reel: { items: [], trans: 'fade', tr: 0.6, kb: true, sel: -1 },
  pool: new Map(),             // reel photos by id, so undo can bring a removed one back
  segs: [], freezes: [], fsel: -1, fadeIn: 0, fadeOut: 0,   // speed parts (source time), freeze frames, fades
  P: C.newP(), grainMove: true,
  fmt: 'orig', fill: 'blur', pan: 0,
  texts: [], tsel: -1, safe: store.get('v.safe', true),
  orig: 100,                   // the clip's own sound, %
  mus: { kind: 'none', style: 'Chill', vol: 80, fade: true, start: 0, name: '', buf: null },
  t: 0, playing: false, before: false, exporting: false,
  tab: store.get('v.tab', 'looks')
};
let seq = 1;
const total = () => V.kind === 'clip' ? tlMap().total : V.kind === 'reel' ? reelTimes().total : 0;

// ---- a clip's timeline: output time -> source time, through speed parts and freeze frames -------------------------
// V.segs cover the whole source [0, dur] as {a, b, speed, cut}; the trim keeps [inT, outT] of it; a part with cut is
// left out; a freeze {at, hold, style} holds the source frame at 'at' for 'hold' seconds of output.
let tlKey = '', tlMemo = null;
function tlMap() {
  const k = JSON.stringify([V.segs, V.freezes, V.inT, V.outT]); if (k === tlKey && tlMemo) return tlMemo;
  const en = []; let t = 0;
  const fr = V.freezes.slice().sort((a, b) => a.at - b.at);
  for (const sg of V.segs) {
    const a = Math.max(sg.a, V.inT), b = Math.min(sg.b, V.outT); if (sg.cut || b - a < 0.02) continue;
    let s = a; const r = sg.speed || 1;
    for (const f of fr) {
      if (f.at < a - 1e-6 || f.at >= b - 1e-6) continue;
      if (f.at - s > 0.01) { const d = (f.at - s) / r; en.push({ type: 'play', s0: s, s1: f.at, rate: r, t0: t, t1: t + d }); t += d; }
      en.push({ type: 'hold', s: f.at, t0: t, t1: t + f.hold, f }); t += f.hold; s = f.at;
    }
    if (b - s > 0.01) { const d = (b - s) / r; en.push({ type: 'play', s0: s, s1: b, rate: r, t0: t, t1: t + d }); t += d; }
  }
  // a freeze on the very last frame
  for (const f of fr) if (Math.abs(f.at - V.outT) < 0.02 && en.length) { const s = en[en.length - 1].type === 'play' ? en[en.length - 1].s1 : f.at; en.push({ type: 'hold', s, t0: t, t1: t + f.hold, f }); t += f.hold; }
  tlKey = k; tlMemo = { en, total: t }; return tlMemo;
}
function entryIx(t) { const en = tlMap().en; for (let i = 0; i < en.length; i++) if (t < en[i].t1 - 1e-6) return i; return en.length - 1; }
function srcAt(t) { const e = tlMap().en[entryIx(t)]; if (!e) return V.inT; return e.type === 'hold' ? e.s : clamp(e.s0 + (t - e.t0) * e.rate, e.s0, e.s1); }
function outAt(src) {
  const en = tlMap().en; let best = 0, bd = Infinity;
  for (const e of en) { if (e.type !== 'play') continue; if (src >= e.s0 && src <= e.s1) return e.t0 + (src - e.s0) / e.rate; const d = Math.min(Math.abs(src - e.s0), Math.abs(src - e.s1)); if (d < bd) { bd = d; best = src < e.s0 ? e.t0 : e.t1; } }
  return best;
}
function segIx(src) { for (let i = 0; i < V.segs.length; i++) if (src >= V.segs[i].a - 1e-6 && src < V.segs[i].b - 1e-6) return i; return V.segs.length - 1; }

// ---- history --------------------------------------------------------------------------------------------------
let hist = [], hi = -1;
function snap() {
  return JSON.stringify({ P: V.P, gm: V.grainMove, fmt: V.fmt, fill: V.fill, pan: V.pan, texts: V.texts.map(({ _box, ...t }) => t), inT: V.inT, outT: V.outT, orig: V.orig, segs: V.segs, freezes: V.freezes, fadeIn: V.fadeIn, fadeOut: V.fadeOut,
    reel: { ids: V.reel.items.map(i => i.id), durs: V.reel.items.map(i => i.dur), trans: V.reel.trans, tr: V.reel.tr, kb: V.reel.kb },
    mus: { kind: V.mus.kind, style: V.mus.style, vol: V.mus.vol, fade: V.mus.fade, start: V.mus.start } });
}
function commitV() { const s = snap(); if (hist[hi] === s) return; hist = hist.slice(0, hi + 1); hist.push(s); if (hist.length > 80) hist.shift(); hi = hist.length - 1; syncUndo(); }
function restore(s) {
  const o = JSON.parse(s); V.P = o.P; V.grainMove = o.gm; V.fmt = o.fmt; V.fill = o.fill; V.pan = o.pan; V.texts = o.texts; V.inT = o.inT; V.outT = o.outT; V.orig = o.orig; V.segs = o.segs; V.freezes = o.freezes; V.fadeIn = o.fadeIn; V.fadeOut = o.fadeOut; if (V.fsel >= V.freezes.length) V.fsel = V.freezes.length - 1;
  V.reel.items = o.reel.ids.map((id, i) => { const it = V.pool.get(id); if (it) it.dur = o.reel.durs[i]; return it; }).filter(Boolean);
  Object.assign(V.reel, { trans: o.reel.trans, tr: o.reel.tr, kb: o.reel.kb });
  const mk = V.mus.kind !== o.mus.kind || V.mus.style !== o.mus.style; Object.assign(V.mus, o.mus); if (mk && V.mus.kind === 'maker') V.mus.buf = null;
  if (V.tsel >= V.texts.length) V.tsel = V.texts.length - 1; V.t = clamp(V.t, 0, total());
  gradeChanged(true); syncAll(); renderTimeline(); renderTexts(); applyOrigVol(); if (V.playing) startMusic(V.t); seekTo(V.t);
}
function undo() { if (hi > 0) { hi--; restore(hist[hi]); syncUndo(); toast('Undone'); } }
function redo() { if (hi < hist.length - 1) { hi++; restore(hist[hi]); syncUndo(); toast('Redone'); } }
function syncUndo() { const u = $('#v-undo'), r = $('#v-redo'); if (u) u.disabled = hi <= 0; if (r) r.disabled = hi >= hist.length - 1; }

// ---- the engine -----------------------------------------------------------------------------------------------
let VE = null, vgl = null, pipe = null, tpipe = null, srcTex = null, thumbTex = null, gradeOn = false;
const lutCache = { k: '' }, scratch = document.createElement('canvas'), sx = scratch.getContext('2d');
function engine() {
  if (VE) return VE.ok;
  vgl = document.createElement('canvas'); vgl.width = vgl.height = 16;
  try { VE = C.Engine(vgl); } catch (e) { console.warn(e); VE = { ok: false }; }
  if (VE.ok) {
    pipe = VE.pipe(); tpipe = VE.pipe();
    VE.onlost = () => { srcTex = thumbTex = null; };
    VE.onrestored = () => { pipe = VE.pipe(); tpipe = VE.pipe(); lutCache.k = ''; schedule(); queueLooks(); };
  } else toast('This browser has no WebGL2: video plays without the grade', 4000);
  return VE.ok;
}
function gradeChanged(quiet) { gradeOn = JSON.stringify(V.P) !== DEFP; schedule(); if (!quiet) lookRefresh(); }
// the source (any drawable, sw x sh) through the grade, at gw x gh; returns the canvas holding the result
function grade(src, sw, sh, gw, gh, t, fullW, fullH) {
  if (scratch.width !== gw || scratch.height !== gh) { scratch.width = gw; scratch.height = gh; }
  sx.drawImage(src, 0, 0, gw, gh);   // a 2-D copy first: it applies the video's rotation and scales a 4K frame down cheaply
  if (!srcTex || srcTex.w !== gw || srcTex.h !== gh) { if (srcTex) VE.freeTex(srcTex.tex); srcTex = VE.sourceFrom(scratch, gw, gh); }
  else VE.updateSource(srcTex, scratch);
  const img = { w: fullW || sw, h: fullH || sh, origW: fullW || sw, id: 'video' };
  const u = C.buildUniforms(img, V.P, { full: true, scale: gw / img.w, sel: -1, noRaster: true, seed: V.grainMove ? (Math.floor(t * 24) * 7.31) % 997 : 0 });
  if (V.grainMove) u.fxSeed = V.P.fxSeed + t * 0.6;   // dust twinkles from frame to frame, a light leak drifts
  const L = C.buildLut(V.P, u._e, null, lutCache); if (L) VE.setLut(L);
  VE.render(pipe, srcTex, u, gw, gh, 0);
  if (vgl.width !== gw || vgl.height !== gh) { vgl.width = gw; vgl.height = gh; }
  VE.view(pipe, [0, 0, 1, 1], { split: 0, bg: 0, overlay: 0, clip: 0 });
  return vgl;
}

// ---- drawing a frame ----------------------------------------------------------------------------------------------
function coverDraw(x, src, sw, sh, W, H) { const k = Math.max(W / sw, H / sh); x.drawImage(src, (W - sw * k) / 2, (H - sh * k) / 2, sw * k, sh * k); }
const blurA = document.createElement('canvas'), blurB = document.createElement('canvas');
function blurBg(x, src, sw, sh, W, H) {
  const bw = 24, bh = Math.max(2, Math.round(24 * H / W));
  blurA.width = bw; blurA.height = bh; const a = blurA.getContext('2d'); a.imageSmoothingQuality = 'high'; coverDraw(a, src, sw, sh, bw, bh);
  blurB.width = bw * 6; blurB.height = bh * 6; const b = blurB.getContext('2d'); b.imageSmoothingEnabled = true; b.imageSmoothingQuality = 'high'; b.drawImage(blurA, 0, 0, blurB.width, blurB.height);
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(blurB, 0, 0, W, H); x.fillStyle = 'rgba(0,0,0,.32)'; x.fillRect(0, 0, W, H);
}
function drawFill(x, src, sw, sh, W, H, fill, pan) {
  if (fill === 'crop') {
    const k = Math.max(W / sw, H / sh), w = sw * k, h = sh * k, f = (pan + 1) / 2;
    x.drawImage(src, w > W + .5 ? (W - w) * f : (W - w) / 2, h > H + .5 ? (H - h) * f : (H - h) / 2, w, h); return;
  }
  if (fill === 'blur') blurBg(x, src, sw, sh, W, H); else { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); }
  const k = Math.min(W / sw, H / sh), w = sw * k, h = sh * k; x.drawImage(src, (W - w) / 2, (H - h) / 2, w, h);
}
// output size for a format at a quality (the short side of the shaped formats)
function outDims(fmt, q) {
  q = q || 1080;
  if (fmt === 'orig' || !RATIO[fmt]) {
    const [sw, sh] = V.kind === 'clip' ? [V.vw, V.vh] : [1080, 1920], L = q === 720 ? 1280 : 1920, k = Math.min(1, L / Math.max(sw, sh));
    return [even(sw * k), even(sh * k)];
  }
  const [a, b] = RATIO[fmt]; return a < b ? [q, even(q * b / a)] : a > b ? [even(q * a / b), q] : [q, q];
}
// one frame into x (W x H) at output time t
const reelCv = document.createElement('canvas');
function renderFrame(x, W, H, t, rc) {
  x.save(); x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  const grading = gradeOn && !V.before && VE && VE.ok;
  let hold = null;
  if (V.kind === 'clip') {
    const v = V.video, sw = V.vw, sh = V.vh, e = tlMap().en[entryIx(t)]; hold = e && e.type === 'hold' ? e : null;
    const ht = hold ? t - hold.t0 : 0, st = hold ? hold.f.style : '';
    if (hold && (st === 'zoom' || st === 'both')) { const z = 1 + 0.12 * easeOut(clamp(ht / 0.35, 0, 1)); x.translate(W / 2, H / 2); x.scale(z, z); x.translate(-W / 2, -H / 2); }
    if (grading) {
      const k = Math.min(1, V.fill === 'crop' ? Math.max(W / sw, H / sh) : Math.min(W / sw, H / sh));
      const g = grade(v, sw, sh, even(sw * k), even(sh * k), hold ? hold.t0 : t);   // a frozen frame keeps its grain still
      drawFill(x, g, g.width, g.height, W, H, V.fill, V.pan);
    } else drawFill(x, v, sw, sh, W, H, V.fill, V.pan);
    x.setTransform(1, 0, 0, 1, 0, 0);
    if (hold && (st === 'flash' || st === 'both') && ht < 0.3) { x.fillStyle = 'rgba(255,255,255,' + (0.85 * (1 - ht / 0.3)).toFixed(3) + ')'; x.fillRect(0, 0, W, H); }
  } else if (V.kind === 'reel') {
    rc = rc || reelCv; if (rc.width !== W || rc.height !== H) { rc.width = W; rc.height = H; }
    reelDraw(rc.getContext('2d'), W, H, t);
    if (grading) { const [FW, FH] = outDims(V.fmt, 1080); x.drawImage(grade(rc, W, H, W, H, t, FW, FH), 0, 0, W, H); }
    else x.drawImage(rc, 0, 0);
  }
  drawTexts(x, W, H, t);
  const T = total(), fa = Math.max(V.fadeIn ? 1 - t / V.fadeIn : 0, V.fadeOut ? 1 - (T - t) / V.fadeOut : 0);
  if (fa > 0) { x.fillStyle = 'rgba(0,0,0,' + clamp(fa, 0, 1).toFixed(3) + ')'; x.fillRect(0, 0, W, H); }
  x.restore();
}

// ---- reels: photos with motion and transitions --------------------------------------------------------------------
const trLen = () => { const it = V.reel.items; if (V.reel.trans === 'none' || it.length < 2) return 0; return Math.min(V.reel.tr, Math.min(...it.map(i => i.dur)) * 0.5); };
function reelTimes() {
  const it = V.reel.items, tr = trLen(), st = []; let s = 0;
  it.forEach((x, i) => { st.push(s); s += x.dur - (i < it.length - 1 ? tr : 0); });
  return { st, total: s };
}
function kb(i, local, dur) {   // a slow push in or out (Ken Burns), alternating, with a little drift
  if (!V.reel.kb) return { s: 1, dx: 0, dy: 0 };
  const p = clamp(local / Math.max(.1, dur), 0, 1), z = 0.09;
  return { s: i % 2 ? 1 + z * (1 - p) : 1 + z * p, dx: ((i % 3) - 1) * 0.018 * (p - 0.5), dy: (i % 2 ? -1 : 1) * 0.01 * (p - 0.5) };
}
function drawItem(x, it, i, local, W, H, extra) {
  const k = kb(i, local, it.dur); x.save();
  if (extra) extra(x);
  x.translate(W / 2 + k.dx * W, H / 2 + k.dy * H); x.scale(k.s, k.s); x.translate(-W / 2, -H / 2);
  drawFill(x, it.bmp, it.w, it.h, W, H, V.fill, it.pan || 0); x.restore();
}
function reelDraw(x, W, H, t) {
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  const it = V.reel.items; if (!it.length) return;
  const { st } = reelTimes(), tr = trLen(); let i = 0; while (i + 1 < it.length && st[i + 1] <= t) i++;
  const B = it[i], lb = t - st[i];
  if (i === 0 || tr <= 0 || lb >= tr) { drawItem(x, B, i, lb, W, H); return; }
  const A = it[i - 1], la = t - st[i - 1], p = easeIO(clamp(lb / tr, 0, 1));
  switch (V.reel.trans) {
    case 'dip': if (p < .5) { drawItem(x, A, i - 1, la, W, H); x.fillStyle = 'rgba(0,0,0,' + (p * 2) + ')'; } else { drawItem(x, B, i, lb, W, H); x.fillStyle = 'rgba(0,0,0,' + ((1 - p) * 2) + ')'; } x.fillRect(0, 0, W, H); break;
    case 'slide': drawItem(x, A, i - 1, la, W, H, c => c.translate(-p * W, 0)); drawItem(x, B, i, lb, W, H, c => c.translate((1 - p) * W, 0)); break;
    case 'zoom': drawItem(x, B, i, lb, W, H); drawItem(x, A, i - 1, la, W, H, c => { c.globalAlpha = 1 - p; c.translate(W / 2, H / 2); c.scale(1 + p * .35, 1 + p * .35); c.translate(-W / 2, -H / 2); }); break;
    case 'wipe': drawItem(x, A, i - 1, la, W, H); drawItem(x, B, i, lb, W, H, c => { c.beginPath(); c.rect(0, 0, p * W, H); c.clip(); }); break;
    default: drawItem(x, A, i - 1, la, W, H); drawItem(x, B, i, lb, W, H, c => { c.globalAlpha = p; });
  }
}

// ---- text on the video ---------------------------------------------------------------------------------------------
const lum = hex => { const n = parseInt(hex.slice(1), 16); return (0.2126 * (n >> 16 & 255) + 0.7152 * (n >> 8 & 255) + 0.0722 * (n & 255)) / 255; };
function textLayout(x, tx, W, H) {
  const F = FONTS[tx.font] || FONTS.clean, fs = Math.max(6, tx.size / 100 * Math.min(W, H));
  x.font = F.w + ' ' + fs.toFixed(1) + 'px ' + F.f;
  const maxW = W * 0.88, lines = [];
  for (const para of String(tx.t || '').split('\n')) {
    let line = ''; for (const w of para.split(/\s+/)) { const tst = line ? line + ' ' + w : w; if (line && x.measureText(tst).width > maxW) { lines.push(line); line = w; } else line = tst; }
    lines.push(line);
  }
  return { fs, lines, lh: fs * 1.22, bw: Math.max(1, ...lines.map(l => x.measureText(l).width)) };
}
function drawText(x, tx, W, H, t) {
  if (!tx.t || t < tx.start || t > tx.end) { tx._box = null; return; }
  x.save(); const L = textLayout(x, tx, W, H), fs = L.fs;
  const d = 0.35, pin = clamp((t - tx.start) / d, 0, 1), pout = clamp((tx.end - t) / d, 0, 1);
  let a = 1, dy = 0, sc = 1, chars = Infinity; const n = L.lines.join('').length;
  if (!reduceMotion || V.exporting) switch (tx.anim) {
    case 'fade': a = Math.min(pin, pout); break;
    case 'rise': a = Math.min(pin, pout); dy = (1 - easeOut(pin)) * fs * 0.9; break;
    case 'pop': a = Math.min(1, pin * 2, pout); sc = 0.55 + 0.45 * easeBack(pin); break;
    case 'type': chars = Math.floor(n * clamp((t - tx.start) / Math.max(.3, n * 0.045), 0, 1)); a = pout; break;
  }
  const cx = tx.x * W, cy = tx.y * H + dy, bh = L.lines.length * L.lh, pad = fs * 0.32;
  x.globalAlpha = a; x.translate(cx, cy); x.scale(sc, sc);
  x.textBaseline = 'middle'; x.textAlign = tx.align === 'left' ? 'left' : tx.align === 'right' ? 'right' : 'center';
  const ax = tx.align === 'left' ? -L.bw / 2 : tx.align === 'right' ? L.bw / 2 : 0, dark = lum(tx.color) > 0.55;
  let used = 0;
  L.lines.forEach((ln, i) => {
    let s = ln; if (chars !== Infinity) { s = ln.slice(0, Math.max(0, chars - used)); used += ln.length; }
    const y = -bh / 2 + L.lh * (i + 0.5), w = x.measureText(ln).width;
    if (tx.style === 'box' && ln) {
      const lx = tx.align === 'left' ? ax : tx.align === 'right' ? ax - w : -w / 2;
      x.fillStyle = dark ? 'rgba(0,0,0,.62)' : 'rgba(255,255,255,.9)'; x.beginPath();
      if (x.roundRect) x.roundRect(lx - pad, y - L.lh / 2, w + pad * 2, L.lh, fs * 0.22); else x.rect(lx - pad, y - L.lh / 2, w + pad * 2, L.lh); x.fill();
    }
    if (!s) return;
    if (tx.style === 'shadow') { x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = fs * 0.28; x.shadowOffsetY = fs * 0.05; }
    if (tx.style === 'outline') { x.lineJoin = 'round'; x.lineWidth = fs * 0.14; x.strokeStyle = dark ? '#111' : '#fff'; x.strokeText(s, ax, y); }
    x.fillStyle = tx.color; x.fillText(s, ax, y); x.shadowColor = 'transparent';
  });
  x.restore();
  const hw = (L.bw / 2 + pad) * sc, hh = (bh / 2 + pad * 0.5) * sc;
  tx._box = [(cx - hw) / W, (cy - hh) / H, hw * 2 / W, hh * 2 / H];
}
function drawTexts(x, W, H, t) { for (const tx of V.texts) drawText(x, tx, W, H, t); }
function loadFont(k) { const F = FONTS[k]; if (F && document.fonts && document.fonts.load) document.fonts.load(F.load).then(() => schedule(), () => {}); }

// ---- the preview ----------------------------------------------------------------------------------------------------
let pcv = null, pcx = null, rq = 0;
function schedule() { if (!rq) rq = requestAnimationFrame(() => { rq = 0; draw(); }); }
function previewDims() {
  const box = $('#v-view'), r = box.getBoundingClientRect(), [OW, OH] = outDims(V.fmt, 1080), m = 16;
  const k = Math.min((r.width - m * 2) / OW, (r.height - m * 2) / OH), cw = Math.max(40, OW * k), ch = Math.max(40, OH * k);
  const s = Math.min(1, cw * DPR() / OW); return { OW, OH, cw, ch, PW: even(OW * s), PH: even(OH * s) };
}
function draw() {
  if (!V.kind || !shown || V.exporting) return;
  const d = previewDims();
  if (pcv.width !== d.PW || pcv.height !== d.PH) { pcv.width = d.PW; pcv.height = d.PH; }
  pcv.style.width = d.cw + 'px'; pcv.style.height = d.ch + 'px';
  const t0 = performance.now();
  try { renderFrame(pcx, d.PW, d.PH, V.t); } catch (e) { console.warn(e); }
  V.slow = performance.now() - t0 > 45;
  // guides that are never exported: where Instagram's buttons cover a 9:16 video, and the text you are moving
  if (V.safe && d.OW / d.OH < 0.6) {
    const W = d.PW, H = d.PH; pcx.save(); pcx.fillStyle = 'rgba(91,140,255,.12)'; pcx.fillRect(0, 0, W, H * 0.12); pcx.fillRect(0, H * 0.8, W, H * 0.2); pcx.fillRect(W * 0.86, H * 0.12, W * 0.14, H * 0.68);
    pcx.setLineDash([6, 5]); pcx.strokeStyle = 'rgba(255,255,255,.45)'; pcx.lineWidth = 1; pcx.strokeRect(0.5, H * 0.12, W * 0.86, H * 0.68); pcx.restore();
  }
  const tx = V.texts[V.tsel];
  if (tx && tx._box && V.tab === 'text') { const [bx, by, bw, bh] = tx._box; pcx.save(); pcx.setLineDash([5, 4]); pcx.strokeStyle = 'rgba(255,255,255,.85)'; pcx.lineWidth = Math.max(1, d.PW / 500); pcx.strokeRect(bx * d.PW, by * d.PH, bw * d.PW, bh * d.PH); pcx.restore(); }
  updTime();
}
function updTime() {
  const T = total(); $('#v-time').textContent = fmtT(V.t) + ' / ' + fmtT(T);
  const ph = $('#v-ph'); if (ph) { if (V.kind === 'clip') ph.style.left = (srcAt(V.t) / V.dur * 100) + '%'; else ph.style.left = (T ? V.t / T * 100 : 0) + '%'; }
  const sc = $('#v-scrub'); if (sc && document.activeElement !== sc) { sc.max = T.toFixed(2); sc.value = V.t.toFixed(2); }
}

// ---- playback and sound -------------------------------------------------------------------------------------------
let AC = null, mix = null, speaker = null, musGain = null, musSrc = null, raf = 0;
function audio() {
  if (AC) return AC; const A = window.AudioContext || window.webkitAudioContext; if (!A) return null;
  try { AC = new A(); } catch (e) { return null; }
  mix = AC.createGain(); speaker = AC.createGain(); mix.connect(speaker); speaker.connect(AC.destination);
  musGain = AC.createGain(); musGain.connect(mix); return AC;
}
function hookVideo(v) { if (v._g || !audio()) return; try { v._src = AC.createMediaElementSource(v); v._g = AC.createGain(); v._src.connect(v._g); v._g.connect(mix); } catch (e) { console.warn(e); } }
function applyOrigVol() { const v = V.video; if (!v) return; if (v._g) v._g.gain.value = V.orig / 100; else v.volume = clamp(V.orig / 100, 0, 1); }
const makerCache = new Map();
async function musicBuffer() {
  const m = V.mus; if (m.kind === 'file') return m.buf;
  if (m.kind !== 'maker' || !window.ChalMusic) return null;
  const len = Math.ceil((total() + 1) / 10) * 10, key = m.style + ':' + len;
  if (!makerCache.has(key)) makerCache.set(key, window.ChalMusic.render(m.style, len).catch(e => { console.warn(e); makerCache.delete(key); return null; }));
  return makerCache.get(key);
}
function stopMusic() { if (musSrc) { try { musSrc.stop(); } catch (e) {} musSrc.disconnect(); musSrc = null; } }
function startMusic(t) {
  stopMusic(); const buf = V.mus.cur; if (!buf || !AC || V.mus.kind === 'none') return;
  const src = AC.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(musGain); musSrc = src;
  const now = AC.currentTime, vol = V.mus.vol / 100, T = total(), g = musGain.gain, fi = 1, fo = 1.5;
  g.cancelScheduledValues(now);
  if (V.mus.fade && t < fi) { g.setValueAtTime(vol * t / fi, now); g.linearRampToValueAtTime(vol, now + fi - t); } else g.setValueAtTime(vol, now);
  if (V.mus.fade && T > fo * 2) { const s = Math.max(0, T - fo - t); if (s > 0) g.setValueAtTime(vol, now + s); g.linearRampToValueAtTime(0, now + Math.max(0.01, T - t)); }
  const off = ((V.mus.kind === 'file' ? V.mus.start : 0) + t) % buf.duration;
  src.start(now, off);
}
async function prepMusic() { V.mus.cur = V.mus.kind === 'none' ? null : await musicBuffer(); }
function setPlayIcon() { const b = $('#v-play'); if (!b) return; b.innerHTML = ''; b.appendChild(icon(V.playing ? 'pause' : 'play')); b.setAttribute('aria-label', V.playing ? 'Pause' : 'Play'); }
async function play() {
  if (!V.kind || V.playing || V.exporting) return;
  const A = audio(); if (A && A.state !== 'running') A.resume().catch(() => {});
  if (V.t >= total() - 0.05) V.t = 0;
  V.playing = true; setPlayIcon(); await prepMusic(); if (!V.playing) return;
  if (V.kind === 'clip') {
    const v = V.video; hookVideo(v); applyOrigVol();
    try { await enter(entryIx(V.t), V.t); } catch (e) { console.warn(e); V.playing = false; setPlayIcon(); toast('This browser could not play the video'); return; }
    startMusic(V.t); loop();
  } else { startMusic(V.t); V.clock = performance.now() - V.t * 1000; loop(); }
}
function pause() {
  if (!V.playing) return; V.playing = false; stopMusic();
  if (V.video && !V.video.paused) V.video.pause();
  cancelAnimationFrame(raf);
  if (V.video && V.kind === 'clip') { V.video.playbackRate = 1; const e = tlMap().en[ci]; if (e && e.type === 'play') V.t = clamp(e.t0 + (V.video.currentTime - e.s0) / e.rate, e.t0, e.t1); }
  setPlayIcon(); schedule();
}
function togglePlay() { if (V.playing) pause(); else play(); }
// a clip walks its timeline: a 'play' part runs the video at that part's speed and takes the time from the video,
// so picture and sound stay together; a 'hold' (freeze frame) pauses the video and runs on the clock
let ci = 0;
async function enter(i, tIn) {
  const en = tlMap().en, e = en[i], v = V.video; ci = i; if (!e) return;
  if (e.type === 'hold') { v.pause(); if (Math.abs(v.currentTime - e.s) > 0.01) v.currentTime = e.s; V.holdT0 = performance.now() - (tIn - e.t0) * 1000; return; }
  v.playbackRate = e.rate; const s = e.s0 + (tIn - e.t0) * e.rate;
  if (Math.abs(v.currentTime - s) > 0.04) { v.currentTime = s; }
  if (v.paused) await v.play();
}
function clipTick() {
  const en = tlMap().en, e = en[ci], v = V.video; if (!e) { endReached(); return false; }
  let next = false;
  if (e.type === 'hold') { V.t = Math.min(e.t1, e.t0 + (performance.now() - V.holdT0) / 1000); next = V.t >= e.t1 - 1e-4; }
  else { if (v.seeking) return true; V.t = clamp(e.t0 + (v.currentTime - e.s0) / e.rate, e.t0, e.t1); next = v.currentTime >= e.s1 - 0.015 || v.ended; }
  if (next) {
    if (ci + 1 >= en.length) { V.t = total(); endReached(); return false; }
    const n = en[ci + 1];
    // a part that goes on from the same frame needs no seek: only the speed changes
    if (n.type === 'play' && e.type === 'play' && Math.abs(n.s0 - e.s1) < 0.02) { ci++; v.playbackRate = n.rate; }
    else enter(ci + 1, en[ci].t1).catch(e2 => console.warn(e2));
  }
  return true;
}
// one loop for clips and reels; it draws about 30 times a second (and the export records each drawing)
function loop(onFrame) {
  let last = 0;
  const step = now => {
    if (!V.playing) return;
    if (V.kind === 'clip') { if (!clipTick()) return; }
    else { V.t = (now - V.clock) / 1000; if (V.t >= total()) { V.t = total(); endReached(); return; } }
    if (now - last >= 30) { last = now; if (onFrame) onFrame(); else draw(); }
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}
let onEnd = null;
function endReached() { cancelAnimationFrame(raf); if (onEnd) { const f = onEnd; onEnd = null; f(); return; } pause(); V.t = total(); seekTo(V.t); }
function seekTo(t) {
  V.t = clamp(t, 0, total());
  if (V.kind === 'clip' && V.video) {
    if (V.playing) { enter(entryIx(V.t), V.t).catch(() => {}); }
    else { const target = srcAt(V.t); if (Math.abs(V.video.currentTime - target) > 0.001) V.video.currentTime = Math.min(target, V.dur - 0.001); else schedule(); schedule(); }
  } else schedule();
  if (V.playing) { if (V.kind === 'reel') V.clock = performance.now() - V.t * 1000; startMusic(V.t); }
  updTime();
}

// ---- opening a video ------------------------------------------------------------------------------------------------
let mediaPool = null;
function poolEl() { if (!mediaPool) { mediaPool = el('div'); mediaPool.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none;overflow:hidden;z-index:-1'; document.body.appendChild(mediaPool); } return mediaPool; }
const once = (o, ev, ms) => new Promise(res => { let tm = 0; const f = () => { clearTimeout(tm); o.removeEventListener(ev, f); res(true); }; o.addEventListener(ev, f); if (ms) tm = setTimeout(() => { o.removeEventListener(ev, f); res(false); }, ms); });
function makeVideo(url) { const v = document.createElement('video'); v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.src = url; poolEl().appendChild(v); return v; }
let openTok = 0;
// several videos picked at once: this section colours one clip, so hand them to Video (the Studio), which joins them
// in order. The shell (index.html) owns the frame and holds the files until the Studio says it is ready.
function toStudio(fs, tool) {
  if (!fs || !fs.length) return;
  toast(`Opening ${fs.length} ${fs.length === 1 ? 'video' : 'videos'} in Video to join them`, 3000);
  C.setSec('studio'); C.toFrame('studio', tool ? { type: 'chal-add', files: [...fs], tool } : { type: 'chal-add', files: [...fs] });
}
async function openVideo(f) {
  if (!f) return; if (!/^video\//.test(f.type || '') && !/\.(mp4|m4v|mov|webm|mkv|3gp|ogv)$/i.test(f.name || '')) { toast('That file is not a video'); return; }
  pause(); const tok = ++openTok; busy('Opening ' + (f.name || 'video'));
  const url = URL.createObjectURL(f), v = makeVideo(url);
  const ok = await Promise.race([once(v, 'loadeddata'), new Promise(r => { v.onerror = () => r(false); setTimeout(() => r(false), 20000); })]);
  if (tok !== openTok) { v.remove(); URL.revokeObjectURL(url); return; }
  if (!ok || !v.videoWidth) { busy(false); v.remove(); URL.revokeObjectURL(url); toast('This browser cannot play that video. Try an MP4 (H.264).', 4200); return; }
  let dur = v.duration;
  if (!isFinite(dur)) { v.currentTime = 1e7; await once(v, 'seeked', 4000); dur = isFinite(v.duration) ? v.duration : v.currentTime; v.currentTime = 0; await once(v, 'seeked', 4000); }
  closeMedia();
  Object.assign(V, { kind: 'clip', name: (f.name || 'video').replace(/\.[a-z0-9]+$/i, ''), video: v, url, vw: v.videoWidth, vh: v.videoHeight, dur, inT: 0, outT: dur, segs: [{ a: 0, b: dur, speed: 1 }], freezes: [], fsel: -1, fadeIn: 0, fadeOut: 0, t: 0, fmt: 'orig', fill: 'blur', pan: 0, texts: [], tsel: -1 });
  V.hasAudio = !(v.mozHasAudio === false || (v.audioTracks && v.audioTracks.length === 0));
  v.addEventListener('seeked', () => { if (!V.playing) schedule(); });
  v.addEventListener('ended', () => { if (V.playing) endReached(); });
  engine(); busy(false); afterOpen();
  stripThumbs(url, dur, tok);
}
function closeMedia() {
  pause();
  if (V.video) { V.video.pause(); V.video.removeAttribute('src'); V.video.load(); V.video.remove(); V.video = null; }
  if (V.url) { URL.revokeObjectURL(V.url); V.url = null; }
  stripCv = null;
}
function afterOpen() {
  hist = []; hi = -1; commitV(); setEmpty(false); syncAll(); renderTimeline(); renderTexts(); gradeChanged(true); queueLooks(); setTab(V.tab === 'looks' || V.tab === 'frame' ? V.tab : 'looks');
  requestAnimationFrame(schedule);
}

// ---- the trim strip: thumbnails of the whole clip, in and out handles, the playhead ----------------------------------
let stripCv = null;
async function stripThumbs(url, dur, tok) {
  const n = 12, tv = makeVideo(url); tv.muted = true;
  const ok = await once(tv, 'loadeddata', 15000); if (!ok) { tv.remove(); return; }
  const th = 60, tw = Math.max(20, Math.round(th * tv.videoWidth / tv.videoHeight)), c = document.createElement('canvas'); c.width = tw * n; c.height = th;
  const x = c.getContext('2d'); stripCv = c;
  for (let i = 0; i < n; i++) {
    if (tok !== openTok) break;
    tv.currentTime = Math.min(dur - 0.05, (i + 0.5) / n * dur); await once(tv, 'seeked', 3000);
    try { x.drawImage(tv, i * tw, 0, tw, th); } catch (e) {}
    paintStrip();
  }
  tv.removeAttribute('src'); tv.load(); tv.remove();
}
function paintStrip() { const s = $('#v-strip canvas'); if (!s || !stripCv) return; const x = s.getContext('2d'); s.width = stripCv.width; s.height = stripCv.height; x.drawImage(stripCv, 0, 0); }
let placeFn = null;
function renderTimeline() {
  const tl = $('#v-tl'); tl.textContent = ''; placeFn = null;
  if (V.kind === 'clip') {
    const st = el('div', 'vstrip'); st.id = 'v-strip'; const cv = el('canvas'); st.appendChild(cv);
    const shL = el('i', 'vshade l'), shR = el('i', 'vshade r'), sel = el('i', 'vsel'), hL = el('button', 'vhandle'), hR = el('button', 'vhandle'), ph = el('i', 'vph');
    hL.type = hR.type = 'button'; hL.setAttribute('aria-label', 'Start of the clip'); hR.setAttribute('aria-label', 'End of the clip'); ph.id = 'v-ph';
    const marks = el('div', 'vmarks'); st.append(marks, shL, shR, sel, hL, hR, ph); tl.appendChild(st);
    // speed parts, parts left out and freeze frames, drawn over the filmstrip
    const drawMarks = () => {
      marks.textContent = '';
      V.segs.forEach((sg, i) => {
        if (i > 0) { const m = el('i', 'vcut'); m.style.left = (sg.a / V.dur * 100) + '%'; marks.appendChild(m); }
        if (sg.cut || sg.speed !== 1) { const m = el('span', 'vseg' + (sg.cut ? ' out' : '')); m.style.left = (sg.a / V.dur * 100) + '%'; m.style.width = ((sg.b - sg.a) / V.dur * 100) + '%'; m.textContent = sg.cut ? '' : fmtX(sg.speed); marks.appendChild(m); }
      });
      V.freezes.forEach(f => { const m = el('i', 'vfrz'); m.style.left = (f.at / V.dur * 100) + '%'; m.title = 'Freeze ' + fmtS(f.hold); marks.appendChild(m); });
    };
    const meta = el('div', 'vtlmeta'), mi = el('span', 'num'), ml = el('span', 'num'), mo = el('span', 'num'); meta.append(mi, ml, mo); tl.appendChild(meta);
    const place = () => {
      const a = V.inT / V.dur * 100, b = V.outT / V.dur * 100;
      shL.style.left = '0'; shL.style.width = a + '%'; shR.style.left = b + '%'; shR.style.right = '0';
      sel.style.left = a + '%'; sel.style.width = (b - a) + '%'; hL.style.left = a + '%'; hR.style.left = b + '%';
      mi.textContent = 'Start ' + fmtT(V.inT); ml.textContent = 'Plays ' + fmtS(total()); drawMarks(); mo.textContent = 'End ' + fmtT(V.outT); updTime();
    };
    place(); paintStrip(); placeFn = place;
    const pos = e => { const r = st.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * V.dur; };
    const dragH = (h, which) => {
      h.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); h.setPointerCapture(e.pointerId); pause(); h._d = true; });
      h.addEventListener('pointermove', e => {
        if (!h._d) return; const t = pos(e);
        if (which === 'in') { V.inT = clamp(t, 0, V.outT - 0.3); V.t = 0; } else { V.outT = clamp(t, V.inT + 0.3, V.dur); V.t = total(); }
        place(); seekTo(V.t);
      });
      const up = () => { if (!h._d) return; h._d = false; clampTexts(); commitV(); syncAll(); };
      h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
      h.addEventListener('keydown', e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); const s = e.shiftKey ? 1 : 0.1;
        if (which === 'in') V.inT = clamp(V.inT + d * s, 0, V.outT - 0.3); else V.outT = clamp(V.outT + d * s, V.inT + 0.3, V.dur); place(); seekTo(which === 'in' ? 0 : total()); commitV(); });
    };
    dragH(hL, 'in'); dragH(hR, 'out');
    let sd = false;
    st.addEventListener('pointerdown', e => { if (e.target.closest('.vhandle')) return; sd = true; st.setPointerCapture(e.pointerId); const was = V.playing; pause(); V.ssel = segIx(pos(e)); seekTo(outAt(pos(e))); st._was = was; syncAll(); });
    st.addEventListener('pointermove', e => { if (sd) seekTo(outAt(pos(e))); });
    st.addEventListener('pointerup', () => { if (sd) syncAll(); sd = false; });
  } else if (V.kind === 'reel') {
    const row = el('div', 'vreel'); row.id = 'v-reel'; const T = total() || 1, { st } = reelTimes();
    V.reel.items.forEach((it, i) => {
      const b = el('button', 'vtile' + (i === V.reel.sel ? ' on' : '')); b.type = 'button'; b.setAttribute('aria-label', it.name + ', ' + fmtS(it.dur));
      b.style.width = Math.max(58, Math.min(150, it.dur * 22)) + 'px'; if (it.thumb) b.style.backgroundImage = 'url(' + it.thumb + ')';
      b.appendChild(el('span', 'num', fmtS(it.dur)));
      b.onclick = () => { V.reel.sel = i; pause(); seekTo(st[i] + 0.01); renderTimeline(); syncAll(); if (V.tab !== 'frame') setTab('frame'); };
      row.appendChild(b);
    });
    const add = el('button', 'vtile add'); add.type = 'button'; add.setAttribute('aria-label', 'Add photos'); add.appendChild(icon('plus')); add.onclick = () => pickPhotos(true); row.appendChild(add);
    tl.appendChild(row);
    const bar = el('div', 'vreelbar'), ph = el('i', 'vph'); ph.id = 'v-ph'; bar.appendChild(ph); tl.appendChild(bar);
    let sd = false; const pos = e => { const r = bar.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * T; };
    bar.addEventListener('pointerdown', e => { sd = true; bar.setPointerCapture(e.pointerId); pause(); seekTo(pos(e)); });
    bar.addEventListener('pointermove', e => { if (sd) seekTo(pos(e)); }); bar.addEventListener('pointerup', () => { sd = false; });
  }
  updTime();
}
function clampTexts() { const T = total(); for (const t of V.texts) { t.end = Math.min(t.end, T); t.start = clamp(t.start, 0, Math.max(0, t.end - 0.2)); if (t.end - t.start < 0.2) { t.start = 0; t.end = T; } } renderTexts(); }

// ---- reels from photos ------------------------------------------------------------------------------------------------
let pickBusy = false;
async function photoItem(name, canvasOrBmp) {
  let bmp = canvasOrBmp; try { if (!(bmp instanceof ImageBitmap) && window.createImageBitmap) bmp = await createImageBitmap(canvasOrBmp); } catch (e) {}
  const w = bmp.width, h = bmp.height, tc = document.createElement('canvas'), k = 120 / Math.max(w, h); tc.width = Math.round(w * k); tc.height = Math.round(h * k);
  tc.getContext('2d').drawImage(bmp, 0, 0, tc.width, tc.height);
  const it = { id: seq++, name, bmp, w, h, dur: V.reel.items.length ? V.reel.items[V.reel.items.length - 1].dur : 3, pan: 0, thumb: tc.toDataURL('image/jpeg', 0.7) };
  V.pool.set(it.id, it); return it;
}
async function reelFrom(list, append) {
  if (pickBusy || !list || !list.length) return; pickBusy = true; pause();
  const items = [], max = 40; let stop = false;
  try {
    for (let i = 0; i < Math.min(list.length, max) && !stop; i++) {
      const src = list[i]; busy('Preparing photo ' + (i + 1) + ' of ' + Math.min(list.length, max), (i + 0.5) / Math.min(list.length, max), () => { stop = true; });
      await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
      try {
        if (src instanceof Blob) { const b = await createImageBitmap(src); const k = Math.min(1, 1920 / Math.max(b.width, b.height)); const c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close && b.close(); items.push(await photoItem((src.name || 'Photo').replace(/\.[a-z0-9]+$/i, ''), c)); }
        else { const c = await C.renderPhoto(src, 1920); if (c) items.push(await photoItem(src.name || 'Photo', c)); }
      } catch (e) { console.warn(e); toast('Could not prepare ' + (src.name || 'a photo')); }
    }
    if (list.length > max) toast('A reel takes up to ' + max + ' photos: used the first ' + max, 3600);
  } finally { busy(false); pickBusy = false; }
  if (!items.length) return;
  if (!append || V.kind !== 'reel') {
    closeMedia(); const port = items.filter(i => i.h > i.w).length >= items.length / 2;
    Object.assign(V, { kind: 'reel', name: 'reel', t: 0, segs: [], freezes: [], fsel: -1, fadeIn: 0, fadeOut: 0, fmt: '9:16', fill: port ? 'crop' : 'blur', pan: 0, texts: [], tsel: -1 });
    V.reel.items = items; V.reel.sel = -1; engine(); afterOpen();
  } else { V.reel.items.push(...items); clampTexts(); renderTimeline(); commitV(); schedule(); }
  toast(items.length + (items.length === 1 ? ' photo' : ' photos') + (append ? ' added' : ' in the reel') + '. Press play.');
}
// the picker: photos open in Photo and in the Library, edits as they are; or files from this device (unedited)
function pickPhotos(append) {
  const all = C.reelPhotos(), chosen = [];
  const b = el('div'), grid = el('div', 'vpick'), msg = el('span', 'msg');
  b.appendChild(el('p', 'note', all.length ? 'Tap photos in the order you want them. Each comes with its edits from Photo.' : 'No photos yet. Open some in Photo first, or pick files from this device.'));
  const go = el('button', 'btn pri', 'Make video'); go.type = 'button'; go.disabled = true; go.id = 'v-pick-go';
  const sync = () => { grid.querySelectorAll('.vpk').forEach(t => { const i = chosen.indexOf(t._img); t.classList.toggle('on', i >= 0); t.querySelector('em').textContent = i >= 0 ? i + 1 : ''; }); go.disabled = !chosen.length; go.textContent = chosen.length ? (append ? 'Add ' : 'Make video from ') + chosen.length : 'Make video'; };
  all.forEach(img => {
    const t = el('button', 'vpk'); t.type = 'button'; t._img = img; t.title = img.name; const fr = el('span', 'vpkf'); t.append(fr, el('em'), el('span', 'vpkn', img.name));
    const u = C.photoThumbUrl(img); if (u) { const im = el('img'); im.alt = ''; im.src = u; fr.appendChild(im); }
    else C.reelThumb(img, 200).then(c => { if (c) fr.appendChild(c); });
    t.onclick = () => { const i = chosen.indexOf(img); if (i >= 0) chosen.splice(i, 1); else chosen.push(img); sync(); };
    grid.appendChild(t);
  });
  b.appendChild(grid);
  const fi = el('input'); fi.type = 'file'; fi.accept = 'image/*'; fi.multiple = true; fi.hidden = true;
  fi.onchange = () => { const fs = [...fi.files]; fi.value = ''; if (fs.length) { C.closeDialog(); reelFrom(fs, append); } };
  const dev = el('button', 'btn ln', 'From this device'); dev.type = 'button'; dev.onclick = () => fi.click();
  const all2 = el('button', 'btn ln', 'Select all'); all2.type = 'button'; all2.onclick = () => { chosen.length = 0; chosen.push(...all); sync(); }; if (!all.length) all2.hidden = true;
  const ft = el('div', 'ft'); ft.append(msg, dev, all2, go, fi);
  go.onclick = () => { const l = chosen.slice(); C.closeDialog(); reelFrom(l, append); };
  const d = C.openDialog(append ? 'Add photos' : 'Photos to video', b, ft); d.querySelector('.box').classList.add('vpickbox');
}

// ---- busy overlay -------------------------------------------------------------------------------------------------------
function busy(label, frac, cancel) {
  const b = $('#v-busy'); if (!b) return;
  if (label === false) { b.hidden = true; return; }
  b.hidden = false; b.querySelector('span').textContent = label; b.querySelector('b').style.width = Math.round((frac || 0) * 100) + '%';
  const x = b.querySelector('button'); x.hidden = !cancel; x.onclick = cancel || null;
}
function setEmpty(on) { $('#v-empty').hidden = !on; $('#v-cv').hidden = on; $('#v-trans').classList.toggle('off', on); $('#v-tl').hidden = on; $('#vsec').classList.toggle('empty', on); }

// ---- panels -------------------------------------------------------------------------------------------------------------
const syncers = [() => placeFn && placeFn()]; const syncAll = () => { for (const f of syncers) try { f(); } catch (e) { console.warn(e); } };
function seg(items, get, set, cls) {
  const s = el('div', 'seg' + (cls ? ' ' + cls : '')); const bs = items.map(([v, l]) => { const b = el('button', null, l); b.type = 'button'; b.onclick = () => { set(v); sync(); }; s.appendChild(b); return [v, b]; });
  const sync = () => bs.forEach(([v, b]) => { b.classList.toggle('on', v === get()); b.setAttribute('aria-pressed', String(v === get())); }); if (!transient) syncers.push(sync); sync(); return s;
}
function frow(label, c) { const r = el('div', 'frow sm'); r.append(el('span', null, label), c); return r; }
function chip(label, fn, id) { const b = el('button', 'chip', label); b.type = 'button'; if (id) b.id = id; b.onclick = fn; return b; }
function sec(host, title, reset) {
  const s = el('section', 'sec'), h = el('h3'), b = el('div', 'body'); const ch = icon('chev'); ch.classList.add('chev');
  h.append(ch, el('span', null, title)); if (reset) { const hx = el('span', 'hx'), r = C.ibtn('reset', 'Reset ' + title.toLowerCase(), reset); hx.appendChild(r); h.appendChild(hx); }
  h.onclick = () => s.classList.toggle('shut'); s.append(h, b); host.appendChild(s); return b;
}
// a slider on the video's recipe (same ranges and names as Photo)
function vs(key, extra) {
  const r = C.rangeOf(key);
  const s = C.slider(Object.assign({ id: 'v-' + key, label: C.NAMES[key], min: r[0], max: r[1], step: r[2], dec: r[3], def: C.DEF[key],
    get: () => V.P[key], set: v => { V.P[key] = v; gradeChanged(); }, commit: () => commitV() }, extra || {}));
  syncers.push(s.sync); return s;
}
// controls built for one selected item (a text) are rebuilt with it, so they sync once and are not kept in syncers
let transient = false;
function ns(o) { const s = C.slider(Object.assign({ commit: () => commitV(), noSync: transient }, o)); if (!transient) syncers.push(s.sync); s.sync(); return s; }
function resetKeys(keys) { keys.forEach(k => { V.P[k] = JSON.parse(JSON.stringify(C.DEF[k])); }); gradeChanged(); syncAll(); commitV(); }
const TABS = [['looks', 'Filters'], ['adjust', 'Adjust'], ['fx', 'Effects'], ['frame', 'Frame'], ['speed', 'Speed'], ['text', 'Text'], ['music', 'Music']];

// ---- speed parts and freeze frames ----------------------------------------------------------------------------------------
function timelineChanged(t) { tlKey = ''; clampTexts(); renderTimeline(); seekTo(t == null ? V.t : t); syncAll(); schedule(); }
function splitAt(src) {
  const i = segIx(src), sg = V.segs[i]; if (!sg || src - sg.a < 0.08 || sg.b - src < 0.08) return false;
  V.segs.splice(i, 1, { a: sg.a, b: src, speed: sg.speed, cut: sg.cut }, { a: src, b: sg.b, speed: sg.speed, cut: sg.cut }); return true;
}
function normSegs() { const o = []; for (const sg of V.segs) { const l = o[o.length - 1]; if (l && l.speed === sg.speed && !!l.cut === !!sg.cut) l.b = sg.b; else o.push(Object.assign({}, sg)); } V.segs = o; }
function speedRange(a, b, r) {
  a = clamp(a, V.inT, V.outT); b = clamp(b, V.inT, V.outT); if (b - a < 0.1) return false;
  splitAt(a); splitAt(b); for (const sg of V.segs) if (sg.a >= a - 1e-6 && sg.b <= b + 1e-6) sg.speed = r; return true;
}
const curSeg = () => { const i = V.ssel != null && V.segs[V.ssel] && V.segs[V.ssel].cut ? V.ssel : segIx(srcAt(V.t)); return i; };
function addFreeze(at, hold, style) {
  if (V.kind !== 'clip') return; pause();
  const ex = V.freezes.findIndex(f => Math.abs(f.at - at) < 0.05);
  if (ex >= 0) { V.fsel = ex; if (style) Object.assign(V.freezes[ex], { hold, style }); }
  else { V.freezes.push({ id: seq++, at, hold, style: style || 'plain' }); V.fsel = V.freezes.length - 1; }
  tlKey = ''; const t = outAt(at); timelineChanged(Math.max(0, t - 1)); commitV(); toast('Freeze frame: ' + fmtS(hold)); setTimeout(play, 60);
}
function moment(kind) {
  if (V.kind !== 'clip') return; const s0 = srcAt(V.t); pause();
  if (kind === 'freeze') { addFreeze(s0, 1.5, 'both'); return; }
  let ok = true, back = 1;
  if (kind === 'slow') ok = speedRange(s0 - 0.6, s0 + 0.6, 0.35);
  else if (kind === 'ramp') { ok = speedRange(s0 - 2.4, s0 - 0.6, 2) | speedRange(s0 - 0.6, s0 + 0.6, 0.35) | speedRange(s0 + 0.6, s0 + 2.4, 2); back = 1.5; }
  else if (kind === 'fast') { V.segs.forEach(sg => { sg.speed = 2; }); normSegs(); }
  if (!ok) { toast('Move the playhead away from the ends of the clip'); return; }
  tlKey = ''; timelineChanged(Math.max(0, outAt(s0) - back)); commitV(); setTimeout(play, 60);
}
const panes = {};
function setTab(t) {
  V.tab = t; store.set('v.tab', t);
  document.querySelectorAll('#v-tabs .tab').forEach(b => { b.classList.toggle('on', b.dataset.t === t); b.setAttribute('aria-selected', String(b.dataset.t === t)); });
  for (const k in panes) panes[k].hidden = k !== t;
  if (t === 'looks') queueLooks(); schedule();
}
function buildPanels() {
  const tabs = $('#v-tabs'), host = $('#v-panel');
  TABS.forEach(([k, l]) => { const b = el('button', 'tab', l); b.type = 'button'; b.dataset.t = k; b.setAttribute('role', 'tab'); b.onclick = () => setTab(k); tabs.appendChild(b); panes[k] = el('div', 'vpane'); panes[k].id = 'v-pane-' + k; host.appendChild(panes[k]); });

  // Looks
  { const p = panes.looks;
    let b = sec(p, 'Looks');
    b.appendChild(el('p', 'note', 'The same film looks as Photo, on this video. Tap one, then set its strength and mood.'));
    const g = el('div', 'looks'); g.id = 'v-looks'; b.appendChild(g); buildLookTiles(g);
    b.appendChild(vs('lookAmt', { label: 'Strength', name: 'Look strength' }));
    const mood = vs('lookMood', { label: 'Mood', name: 'Look mood' }); b.appendChild(mood);
    const ml = el('p', 'note'); b.appendChild(ml);
    syncers.push(() => { const L = C.lookById(V.P.look), M = C.MOODS[L.fam] || C.MOODS.Mine; ml.textContent = V.P.look === 'none' ? 'Pick a look to steer its mood.' : 'Mood: right is ' + M.up.toLowerCase() + ', left is ' + M.down.toLowerCase() + '.'; });
    b = sec(p, 'From Photo');
    b.appendChild(el('p', 'note', 'Use the grade of the photo open in Photo (tone, colour, curves, colour mixer, grading wheels, look and effects) on this video.'));
    const r = el('div', 'row'); r.style.flexWrap = 'wrap';
    r.append(chip('Use the photo\'s grade', usePhotoGrade, 'v-usephoto'), chip('Reset the grade', () => { V.P = C.newP(); gradeChanged(); syncAll(); commitV(); toast('Grade reset'); }, 'v-resetgrade'));
    b.appendChild(r);
  }
  // Adjust
  { const p = panes.adjust; const LK = ['exposure', 'contrast', 'highlights', 'shadows', 'whites', 'blacks'], CK = ['temp', 'tint', 'vibrance', 'saturation'], DK = ['texture', 'clarity', 'dehaze'];
    let b = sec(p, 'Light', () => resetKeys(LK)); LK.forEach(k => b.appendChild(vs(k)));
    b = sec(p, 'Colour', () => resetKeys(CK));
    b.appendChild(vs('temp', { grad: 'linear-gradient(90deg,#3c66b0,#8a8a8a 50%,#c79a3a)' })); b.appendChild(vs('tint', { grad: 'linear-gradient(90deg,#3f9a4c,#8a8a8a 50%,#b44aa6)' }));
    b.appendChild(vs('vibrance')); b.appendChild(vs('saturation'));
    b = sec(p, 'Detail', () => resetKeys(DK)); DK.forEach(k => b.appendChild(vs(k)));
    b.appendChild(el('p', 'note', 'Curves, the colour mixer and the grading wheels are in Photo: set them on a still, then use "Use the photo\'s grade" under Looks.'));
  }
  // Effects
  { const p = panes.fx; const VK = ['vignette', 'vigMid', 'vigRound', 'vigFeather'], GK = ['grain', 'grainSize', 'grainRough'], OK = ['halation', 'bloom', 'diffuse', 'glow'], FK = ['dust', 'scratches', 'leak', 'leakType', 'leakRot', 'leakMode'];
    let b = sec(p, 'Vignette', () => resetKeys(VK)); VK.forEach(k => b.appendChild(vs(k, k === 'vignette' ? { label: 'Amount' } : {})));
    b = sec(p, 'Grain', () => resetKeys(GK)); GK.forEach(k => b.appendChild(vs(k, k === 'grain' ? { label: 'Amount', name: 'Grain' } : {})));
    b.appendChild(frow('On video', seg([[true, 'Moving'], [false, 'Still']], () => V.grainMove, v => { V.grainMove = v; schedule(); commitV(); })));
    b = sec(p, 'Glow and halation', () => resetKeys(OK)); OK.forEach(k => b.appendChild(vs(k)));
    b = sec(p, 'Film', () => resetKeys(FK)); ['dust', 'scratches'].forEach(k => b.appendChild(vs(k)));
    b.appendChild(vs('leak', { label: 'Light leak', name: 'Light leak' }));
    b.appendChild(frow('Shape', seg(C.LEAK_NAMES.map((n, i) => [i, n.split(' ')[0]]), () => V.P.leakType, v => { V.P.leakType = v; if (!V.P.leak) V.P.leak = 60; gradeChanged(); syncAll(); commitV(); }, 'wrap')));
    b.appendChild(vs('leakRot'));
    b.appendChild(frow('Blend', seg([[0, 'Screen'], [1, 'Add'], [2, 'Soft']], () => V.P.leakMode, v => { V.P.leakMode = v; gradeChanged(); commitV(); })));
    const vr = el('div', 'row'); vr.appendChild(chip('Vary the dust, leaks and grain', () => { V.P.fxSeed = 1 + Math.floor(Math.random() * 997); gradeChanged(); commitV(); })); b.appendChild(vr);
  }
  // Frame
  { const p = panes.frame;
    let b = sec(p, 'Shape');
    const fs = el('div'); b.appendChild(fs);
    const drawFs = () => { fs.textContent = ''; const items = V.kind === 'reel' ? FORMATS.filter(f => f[0] !== 'orig') : FORMATS; fs.appendChild(frow('Format', seg(items, () => V.fmt, v => { V.fmt = v; schedule(); commitV(); }, 'wrap'))); };
    drawFs(); syncers.push(() => { if (fs._k !== V.kind) { fs._k = V.kind; drawFs(); } });
    b.appendChild(el('p', 'note', '9:16 is the shape of Instagram Reels and Stories and WhatsApp Status.'));
    b.appendChild(frow('Fill', seg([['blur', 'Blur'], ['crop', 'Crop'], ['bars', 'Bars']], () => V.fill, v => { V.fill = v; schedule(); commitV(); })));
    const pan = ns({ id: 'v-pan', label: 'Position', min: -100, max: 100, step: 1, def: 0, get: () => Math.round((V.kind === 'reel' && V.reel.sel >= 0 && V.reel.items[V.reel.sel] ? V.reel.items[V.reel.sel].pan : V.pan) * 100),
      set: v => { if (V.kind === 'reel' && V.reel.sel >= 0 && V.reel.items[V.reel.sel]) V.reel.items[V.reel.sel].pan = v / 100; else V.pan = v / 100; schedule(); } });
    b.appendChild(pan);
    const pn = el('p', 'note'); b.appendChild(pn); syncers.push(() => { pan.hidden = V.fill !== 'crop'; pn.textContent = V.fill !== 'crop' ? '' : V.kind === 'reel' ? (V.reel.sel >= 0 ? 'Moves the selected photo inside the frame.' : 'Select a photo below to move it inside the frame.') : 'Moves the picture inside the frame.'; });
    const sz = el('div', 'row'); sz.style.marginTop = '6px'; const sb = chip('', () => { V.safe = !V.safe; store.set('v.safe', V.safe); syncAll(); schedule(); }, 'v-safe'); sz.appendChild(sb); b.appendChild(sz);
    syncers.push(() => { sb.textContent = 'Safe-area guide for 9:16'; sb.classList.toggle('on', V.safe); });

    // trim (clips)
    const tb = sec(p, 'Trim'); const tw = el('div'); tb.appendChild(tw);
    tw.appendChild(el('p', 'note', 'Drag the coral handles under the video, or set the start and end at the playhead.'));
    const tr = el('div', 'row'); tr.style.flexWrap = 'wrap';
    tr.append(chip('Start here', () => { const a = srcAt(V.t); if (a < V.outT - 0.3) { V.inT = a; V.t = 0; clampTexts(); renderTimeline(); seekTo(0); commitV(); syncAll(); } }, 'v-in'),
      chip('End here', () => { const a = srcAt(V.t); if (a > V.inT + 0.3) { V.outT = a; clampTexts(); renderTimeline(); seekTo(total()); commitV(); syncAll(); } }, 'v-out'),
      chip('Whole clip', () => { V.inT = 0; V.outT = V.dur; renderTimeline(); seekTo(0); commitV(); syncAll(); }, 'v-whole'));
    tw.appendChild(tr);
    const ti = el('p', 'note num'); tw.appendChild(ti); syncers.push(() => { tb.parentNode.hidden = V.kind !== 'clip'; ti.textContent = V.kind === 'clip' ? fmtT(V.inT) + ' to ' + fmtT(V.outT) + ' · ' + fmtS(V.outT - V.inT) + ' of ' + fmtS(V.dur) : ''; });

    // reel timing
    const rb = sec(p, 'Photos and transitions');
    rb.appendChild(frow('Transition', seg(TRANS, () => V.reel.trans, v => { V.reel.trans = v; clampTexts(); renderTimeline(); schedule(); commitV(); }, 'wrap')));
    rb.appendChild(ns({ id: 'v-tr', label: 'Transition', name: 'Transition length', min: 0.2, max: 1.5, step: 0.1, dec: 1, def: 0.6, get: () => V.reel.tr, set: v => { V.reel.tr = v; renderTimeline(); schedule(); } }));
    rb.appendChild(frow('Motion', seg([[true, 'Slow zoom'], [false, 'Still']], () => V.reel.kb, v => { V.reel.kb = v; schedule(); commitV(); })));
    rb.appendChild(ns({ id: 'v-durall', label: 'Every photo', name: 'Duration of every photo', min: 0.5, max: 10, step: 0.1, dec: 1, def: 3,
      get: () => V.reel.items.length ? V.reel.items[0].dur : 3, set: v => { V.reel.items.forEach(i => { i.dur = v; }); clampTexts(); renderTimeline(); schedule(); } }));
    const one = el('div'); rb.appendChild(one);
    one.appendChild(sub('Selected photo'));
    one.appendChild(ns({ id: 'v-dur', label: 'Duration', name: 'Photo duration', min: 0.5, max: 10, step: 0.1, dec: 1, def: 3, get: () => { const it = V.reel.items[V.reel.sel]; return it ? it.dur : 3; }, set: v => { const it = V.reel.items[V.reel.sel]; if (it) { it.dur = v; renderTimeline(); schedule(); } } }));
    const mv = el('div', 'row'); mv.style.flexWrap = 'wrap';
    const move = d => { const i = V.reel.sel, j = i + d, it = V.reel.items; if (i < 0 || j < 0 || j >= it.length) return; [it[i], it[j]] = [it[j], it[i]]; V.reel.sel = j; renderTimeline(); seekTo(reelTimes().st[j] + 0.01); commitV(); };
    mv.append(chip('Earlier', () => move(-1), 'v-earlier'), chip('Later', () => move(1), 'v-later'),
      chip('Remove', () => { const i = V.reel.sel; if (i < 0) return; if (V.reel.items.length < 2) { toast('A reel needs at least one photo'); return; } V.reel.items.splice(i, 1); V.reel.sel = Math.min(i, V.reel.items.length - 1); clampTexts(); renderTimeline(); seekTo(Math.min(V.t, total())); commitV(); syncAll(); }, 'v-remove'),
      chip('Add photos', () => pickPhotos(true), 'v-addph'));
    one.appendChild(mv);
    const on = el('p', 'note'); rb.appendChild(on);
    syncers.push(() => { rb.parentNode.hidden = V.kind !== 'reel'; one.hidden = V.reel.sel < 0 || !V.reel.items[V.reel.sel]; on.textContent = V.reel.sel < 0 ? 'Tap a photo under the preview to change its duration or order.' : ''; });
  }
  // Speed
  { const p = panes.speed;
    const rn = el('p', 'note'); rn.style.margin = '12px var(--gutr) 0 var(--gut)'; p.appendChild(rn);
    const host = el('div'); p.appendChild(host);
    syncers.push(() => { rn.hidden = V.kind === 'clip'; rn.textContent = 'Speed and freeze frames are for video clips. In a reel, set how long each photo stays under Frame.'; host.hidden = V.kind !== 'clip'; });
    let b = sec(host, 'Moments');
    b.appendChild(el('p', 'note', 'Put the playhead where it should happen, then tap. Each plays right away.'));
    const mg = el('div', 'vmom');
    [['freeze', 'Motion · Stop · Motion', 'Freezes the frame 1.5 s with a flash and a push in, then moves on'], ['slow', 'Slow-mo moment', 'About a second around the playhead at 0.35×'],
      ['ramp', 'Speed ramp', 'Fast, slow at the playhead, fast again'], ['fast', 'Fast forward', 'The whole clip at 2×']].forEach(([k, n, d]) => {
      const m = el('button', 'vmo'); m.type = 'button'; m.id = 'v-mo-' + k; m.append(el('b', null, n), el('span', null, d)); m.onclick = () => moment(k); mg.appendChild(m); });
    b.appendChild(mg);

    b = sec(host, 'Speed', () => { V.segs = [{ a: 0, b: V.dur, speed: 1 }]; V.ssel = null; timelineChanged(0); commitV(); });
    const si = el('p', 'note num'); b.appendChild(si);
    const cur = () => V.segs[curSeg()];
    const setSp = r => { const sg = cur(); if (!sg) return; const s0 = srcAt(V.t); sg.speed = r; sg.cut = false; tlKey = ''; timelineChanged(outAt(s0)); };
    b.appendChild(seg([[0.25, '¼×'], [0.5, '½×'], [1, '1×'], [1.5, '1.5×'], [2, '2×'], [4, '4×']], () => { const sg = cur(); return sg ? sg.speed : 1; }, v => { setSp(v); commitV(); }, 'wrap'));
    b.appendChild(ns({ id: 'v-speed', label: 'Speed', min: 0.25, max: 4, step: 0.05, dec: 2, def: 1, get: () => { const sg = cur(); return sg ? sg.speed : 1; }, set: v => setSp(v) }));
    const sr = el('div', 'row'); sr.style.flexWrap = 'wrap';
    const cutB = chip('Leave this part out', () => {
      const i = curSeg(), sg = V.segs[i]; if (!sg) return;
      if (!sg.cut && V.segs.filter(x => !x.cut && x.b > V.inT && x.a < V.outT).length < 2) { toast('Split the clip first: tap Split at playhead'); return; }
      sg.cut = !sg.cut; V.ssel = sg.cut ? i : null; timelineChanged(outAt(sg.a)); commitV();
    }, 'v-cutpart');
    sr.append(chip('Split at playhead', () => { pause(); if (splitAt(srcAt(V.t))) { tlKey = ''; timelineChanged(); commitV(); toast('Split: each part has its own speed'); } else toast('Too close to a split already'); }, 'v-split'),
      cutB, chip('Same speed for all', () => { const sg = cur(); if (!sg) return; V.segs.forEach(x => { x.speed = sg.speed; }); normSegs(); timelineChanged(); commitV(); }, 'v-sameall'));
    b.appendChild(sr);
    b.appendChild(el('p', 'note', 'Sound keeps its pitch at other speeds. Between ¼× and 4× it plays; outside that the browser may mute it.'));
    syncers.push(() => {
      if (V.kind !== 'clip') return; const i = curSeg(), sg = V.segs[i]; if (!sg) return; const n = V.segs.length;
      si.textContent = (n > 1 ? 'Part ' + (i + 1) + ' of ' + n + ' · ' : 'Whole clip · ') + fmtT(sg.a) + '–' + fmtT(sg.b) + (sg.cut ? ' · left out' : ' · ' + fmtX(sg.speed));
      cutB.textContent = sg.cut ? 'Put this part back' : 'Leave this part out'; cutB.disabled = n < 2;
    });

    b = sec(host, 'Freeze frames');
    const fr = el('div', 'row'); fr.style.flexWrap = 'wrap';
    fr.append(chip('Freeze at playhead', () => addFreeze(srcAt(V.t), 1.5, 'plain'), 'v-freeze'));
    b.appendChild(fr);
    const fl = el('div', 'list'); b.appendChild(fl); const fe = el('div'); b.appendChild(fe);
    const fhold = ns({ id: 'v-fhold', label: 'Hold', name: 'Freeze length', min: 0.3, max: 6, step: 0.1, dec: 1, def: 1.5, get: () => { const f = V.freezes[V.fsel]; return f ? f.hold : 1.5; }, set: v => { const f = V.freezes[V.fsel]; if (f) { f.hold = v; tlKey = ''; updTime(); schedule(); } }, commit: () => { timelineChanged(); commitV(); } });
    fe.appendChild(fhold);
    fe.appendChild(frow('Style', seg([['plain', 'Still'], ['flash', 'Flash'], ['zoom', 'Push in'], ['both', 'Flash + push']], () => { const f = V.freezes[V.fsel]; return f ? f.style : 'plain'; }, v => { const f = V.freezes[V.fsel]; if (f) { f.style = v; commitV(); seekTo(outAt(f.at) + 0.02); } }, 'wrap')));
    const drawFr = () => {
      fl.textContent = ''; fe.hidden = !V.freezes[V.fsel];
      if (!V.freezes.length) fl.appendChild(el('p', 'note', 'None yet. The video stops on the frame at the playhead, then plays on.'));
      V.freezes.forEach((f, i) => {
        const li = el('div', 'li' + (i === V.fsel ? ' on' : '')); li.tabIndex = 0;
        li.append(el('span', 'nm', 'Freeze at ' + fmtT(f.at)), el('span', 'tm num', fmtS(f.hold)));
        li.appendChild(C.ibtn('trash', 'Delete this freeze', () => { V.freezes.splice(i, 1); V.fsel = Math.min(V.fsel, V.freezes.length - 1); tlKey = ''; timelineChanged(); commitV(); }));
        li.onclick = () => { V.fsel = i; pause(); seekTo(outAt(f.at) + 0.02); syncAll(); };
        li.onkeydown = e => { if (e.key === 'Enter') li.onclick(); };
        fl.appendChild(li);
      });
    };
    syncers.push(() => { const k = JSON.stringify([V.freezes, V.fsel]); if (fl._k !== k) { fl._k = k; drawFr(); } });

    b = sec(p, 'Fade');
    const fades = [[0, 'None'], [0.5, 'Quick'], [1.2, 'Slow']];
    b.appendChild(frow('From black', seg(fades, () => V.fadeIn, v => { V.fadeIn = v; commitV(); seekTo(0); })));
    b.appendChild(frow('To black', seg(fades, () => V.fadeOut, v => { V.fadeOut = v; commitV(); seekTo(Math.max(0, total() - v - 0.3)); })));
  }
  // Text
  { const p = panes.text; const b = sec(p, 'Text on the video');
    const r = el('div', 'row'); r.style.flexWrap = 'wrap';
    const add = el('button', 'btn pri', 'Add text'); add.type = 'button'; add.id = 'v-addtext'; add.onclick = () => addText();
    r.append(add, chip('Title', () => addText({ t: 'Your title', font: 'bold', size: 11, y: 0.3, anim: 'pop', style: 'shadow' })), chip('Caption', () => addText({ t: 'A caption', font: 'clean', size: 5.5, y: 0.74, style: 'box', anim: 'rise' })));
    b.appendChild(r);
    const list = el('div', 'list'); list.id = 'v-tlist'; b.appendChild(list);
    const ed = el('div', 'vted'); ed.id = 'v-ted'; b.appendChild(ed);
  }
  // Music
  { const p = panes.music;
    const ob = sec(p, 'Sound of the clip');
    ob.appendChild(ns({ id: 'v-orig', label: 'Volume', name: 'Clip volume', min: 0, max: 150, step: 1, def: 100, get: () => V.orig, set: v => { V.orig = v; applyOrigVol(); } }));
    syncers.push(() => { ob.parentNode.hidden = V.kind !== 'clip'; });
    const b = sec(p, 'Music');
    b.appendChild(frow('Music', seg([['none', 'None'], ['maker', 'Built-in'], ['file', 'Your song']], () => V.mus.kind, v => { V.mus.kind = v; if (v === 'file' && !V.mus.buf) $('#v-audin').click(); musicChanged(); })));
    const mk = el('div'); b.appendChild(mk);
    mk.appendChild(el('p', 'note', 'Original tracks made on this phone, the length of the video.'));
    const sty = el('div', 'lchips'); mk.appendChild(sty);
    (window.ChalMusic ? window.ChalMusic.styles : []).forEach(s => { const c = el('button', 'lchip', s); c.type = 'button'; c.onclick = () => { V.mus.kind = 'maker'; V.mus.style = s; musicChanged(); }; sty.appendChild(c); syncers.push(() => c.classList.toggle('on', V.mus.style === s)); });
    const fl = el('div'); b.appendChild(fl);
    const fn = el('p', 'note'); fl.appendChild(fn);
    const ch = chip('Choose a song', () => $('#v-audin').click(), 'v-song'); fl.appendChild(ch);
    fl.appendChild(ns({ id: 'v-mstart', label: 'Start at', name: 'Song start', min: 0, max: 600, step: 0.5, dec: 1, def: 0, get: () => V.mus.start, set: v => { V.mus.start = Math.min(v, V.mus.buf ? Math.max(0, V.mus.buf.duration - 1) : 0); if (V.playing) startMusic(V.t); } }));
    b.appendChild(ns({ id: 'v-mvol', label: 'Volume', name: 'Music volume', min: 0, max: 100, step: 1, def: 80, get: () => V.mus.vol, set: v => { V.mus.vol = v; if (musGain && AC) musGain.gain.setValueAtTime(v / 100, AC.currentTime); } }));
    b.appendChild(frow('Ends', seg([[true, 'Fade in and out'], [false, 'Hard']], () => V.mus.fade, v => { V.mus.fade = v; if (V.playing) startMusic(V.t); commitV(); })));
    syncers.push(() => { mk.hidden = V.mus.kind !== 'maker'; fl.hidden = V.mus.kind !== 'file'; fn.textContent = V.mus.name ? V.mus.name + ' · ' + fmtS(V.mus.buf.duration) : 'No song chosen yet.'; });
  }
  setTab(V.tab);
}
function musicChanged() { syncAll(); commitV(); V.mus.cur = null; if (V.playing) prepMusic().then(() => { if (V.playing) startMusic(V.t); }); }
async function openSong(f) {
  if (!f) return; const A = audio(); if (!A) { toast('This browser cannot mix sound'); return; }
  busy('Reading ' + (f.name || 'the song'));
  try { const buf = await new Promise((res, rej) => { f.arrayBuffer().then(ab => A.decodeAudioData(ab, res, rej), rej); }); Object.assign(V.mus, { kind: 'file', buf, name: (f.name || 'Song').replace(/\.[a-z0-9]+$/i, ''), start: 0 }); musicChanged(); toast('Music: ' + V.mus.name); }
  catch (e) { console.warn(e); toast('Could not read that audio file'); }
  busy(false);
}
function usePhotoGrade() {
  const q = C.photoRecipe(); if (!q) { toast('Open a photo in Photo first'); return; }
  const P = C.newP(); for (const k in P) if (!['geo', 'masks', 'spots', 'frame', 'text'].includes(k) && k in q) P[k] = JSON.parse(JSON.stringify(q[k]));
  V.P = P; gradeChanged(); syncAll(); commitV(); toast('Using the grade of ' + (C.photoName() || 'the photo'));
}

// ---- look tiles, rendered from the frame on screen -------------------------------------------------------------------
let lookTiles = [], lookQ = [], lookRaf = 0, lookT = 0;
function buildLookTiles(g) {
  const looks = C.LOOKS.filter(l => !l.legacy && (l.id === 'none' || C.FAMS.includes(l.fam)));
  looks.sort((a, b) => (a.id === 'none' ? -1 : b.id === 'none' ? 1 : C.FAMS.indexOf(a.fam) - C.FAMS.indexOf(b.fam)));
  lookTiles = looks.map(L => {
    const b = el('button', 'look'); b.type = 'button'; b.dataset.look = L.id; const c = el('canvas'); c.width = 150; c.height = 100;
    const s = el('span', null, L.name); s.appendChild(el('em', null, L.id === 'none' ? '' : L.fam.toLowerCase() + (L.tag ? ' · ' + L.tag : '')));
    b.append(c, s); b.onclick = () => { V.P.look = L.id; if (L.id !== 'none' && !V.P.lookAmt) V.P.lookAmt = 70; gradeChanged(true); syncAll(); commitV(); };
    g.appendChild(b); return { L, b, c };
  });
  syncers.push(() => lookTiles.forEach(t => t.b.classList.toggle('on', t.L.id === V.P.look)));
}
function lookRefresh() { clearTimeout(lookT); lookT = setTimeout(queueLooks, 700); }
function queueLooks() {
  if (!V.kind || !shown || V.tab !== 'looks' || !VE || !VE.ok) return;
  lookQ = lookTiles.slice(); if (!lookRaf) lookRaf = requestAnimationFrame(lookStep);
}
const tsc = document.createElement('canvas');
function lookStep() {
  lookRaf = 0; if (!lookQ.length || V.exporting) return;
  // the frame on screen, cropped to the tile's 3:2
  if (!lookQ.fresh) {
    tsc.width = 150; tsc.height = 100; const x = tsc.getContext('2d');
    try { if (V.kind === 'clip') coverDraw(x, V.video, V.vw, V.vh, 150, 100); else { const rc = document.createElement('canvas'); rc.width = 216; rc.height = 384; reelDraw(rc.getContext('2d'), 216, 384, V.t); coverDraw(x, rc, 216, 384, 150, 100); } } catch (e) { return; }
    if (!thumbTex) thumbTex = VE.sourceFrom(tsc, 150, 100); else VE.updateSource(thumbTex, tsc);
    lookQ.fresh = true;
  }
  const t0 = performance.now();
  while (lookQ.length && performance.now() - t0 < 12) {
    const T = lookQ.shift(), P = JSON.parse(JSON.stringify(V.P)); P.look = T.L.id; if (T.L.id !== 'none' && V.P.look === 'none') P.lookAmt = 70;
    const u = C.buildUniforms({ w: 150, h: 100, id: 'vt' }, P, { full: true, scale: 1, sel: -1, noRaster: true });
    const L = C.buildLut(P, u._e, null, lutCache); if (L) VE.setLut(L);
    VE.render(tpipe, thumbTex, u, 150, 100, 0);
    const px = VE.readFinal(tpipe); for (let i = 3; i < px.length; i += 4) px[i] = 255;
    T.c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer), 150, 100), 0, 0);
  }
  if (lookQ.length) lookRaf = requestAnimationFrame(lookStep); else { lookQ.fresh = false; schedule(); }
}

// ---- the text panel ------------------------------------------------------------------------------------------------------
function addText(o) {
  const T = total(), st = V.kind ? clamp(V.t, 0, Math.max(0, T - 0.5)) : 0;
  const tx = Object.assign({ id: seq++, t: 'Your text', font: 'clean', size: 7, color: '#ffffff', style: 'shadow', align: 'center', x: 0.5, y: 0.5, start: st, end: Math.min(T, st + Math.max(2, Math.min(4, T - st))), anim: 'fade' }, o || {});
  if (!V.kind) { toast('Open a video or make one from photos first'); return; }
  if (tx.end - tx.start < 0.3) { tx.start = 0; tx.end = T; }
  V.texts.push(tx); V.tsel = V.texts.length - 1; loadFont(tx.font); renderTexts(); commitV(); schedule();
  setTimeout(() => { const i = $('#v-ttext'); if (i && !C.isPhone()) { i.focus(); i.select(); } }, 30);
}
function renderTexts() { transient = true; try { renderTexts0(); } finally { transient = false; } }
function renderTexts0() {
  const list = $('#v-tlist'), ed = $('#v-ted'); if (!list) return; list.textContent = ''; ed.textContent = '';
  if (!V.texts.length) list.appendChild(el('p', 'note', 'Add a title or a caption. Drag it on the video to place it.'));
  V.texts.forEach((tx, i) => {
    const li = el('div', 'li' + (i === V.tsel ? ' on' : '')); li.tabIndex = 0;
    li.append(el('span', 'nm', tx.t.replace(/\n/g, ' ') || '(empty)'), el('span', 'tm num', fmtT(tx.start) + '–' + fmtT(tx.end)));
    const x = C.ibtn('trash', 'Delete this text', () => { V.texts.splice(i, 1); V.tsel = Math.min(V.tsel, V.texts.length - 1); renderTexts(); commitV(); schedule(); }); li.appendChild(x);
    li.onclick = () => { V.tsel = i; renderTexts(); pause(); seekTo(Math.max(tx.start + 0.01, Math.min(V.t, tx.end - 0.01))); };
    li.onkeydown = e => { if (e.key === 'Enter') li.onclick(); };
    list.appendChild(li);
  });
  const tx = V.texts[V.tsel]; if (!tx) return;
  const ta = el('textarea', 'vtin'); ta.id = 'v-ttext'; ta.rows = 2; ta.maxLength = 300; ta.value = tx.t; ta.setAttribute('aria-label', 'Text');
  ta.oninput = () => { tx.t = ta.value; list.children[V.tsel] && (list.children[V.tsel].firstChild.textContent = tx.t.replace(/\n/g, ' ') || '(empty)'); schedule(); };
  ta.onchange = () => commitV(); ed.appendChild(ta);
  const fonts = el('div', 'lchips'); for (const k in FONTS) { const c = el('button', 'lchip' + (tx.font === k ? ' on' : ''), FONTS[k].name); c.type = 'button'; c.style.fontFamily = FONTS[k].f; c.style.fontWeight = FONTS[k].w.replace('italic ', ''); if (/italic/.test(FONTS[k].w)) c.style.fontStyle = 'italic'; c.onclick = () => { tx.font = k; loadFont(k); renderTexts(); commitV(); schedule(); }; fonts.appendChild(c); }
  ed.appendChild(frow('Font', fonts));
  ed.appendChild(ns({ id: 'v-tsize', label: 'Size', name: 'Text size', min: 2, max: 30, step: 0.5, dec: 1, def: 7, get: () => tx.size, set: v => { tx.size = v; schedule(); } }));
  const cr = el('div', 'vsw'); SWATCHES.forEach(c => { const s = el('button', 'vswb' + (tx.color.toLowerCase() === c ? ' on' : '')); s.type = 'button'; s.style.background = c; s.setAttribute('aria-label', 'Colour ' + c); s.onclick = () => { tx.color = c; renderTexts(); commitV(); schedule(); }; cr.appendChild(s); });
  const pk = el('input'); pk.type = 'color'; pk.value = tx.color; pk.className = 'tcol'; pk.setAttribute('aria-label', 'Any colour'); pk.oninput = () => { tx.color = pk.value; schedule(); }; pk.onchange = () => { renderTexts(); commitV(); }; cr.appendChild(pk);
  ed.appendChild(frow('Colour', cr));
  ed.appendChild(frow('Style', seg([['plain', 'Plain'], ['shadow', 'Shadow'], ['box', 'Box'], ['outline', 'Outline']], () => tx.style, v => { tx.style = v; commitV(); schedule(); }, 'wrap')));
  ed.appendChild(frow('Align', seg([['left', 'Left'], ['center', 'Centre'], ['right', 'Right']], () => tx.align, v => { tx.align = v; commitV(); schedule(); })));
  ed.appendChild(frow('Place', seg([[0.16, 'Top'], [0.5, 'Middle'], [0.78, 'Bottom']], () => [0.16, 0.5, 0.78].find(y => Math.abs(tx.y - y) < 0.01), v => { tx.y = v; tx.x = 0.5; commitV(); schedule(); })));
  ed.appendChild(el('p', 'note', 'Or drag the text on the video.'));
  const T = Math.max(0.2, total());
  ed.appendChild(ns({ id: 'v-tstart', label: 'Appears', name: 'Text appears', min: 0, max: +T.toFixed(1), step: 0.1, dec: 1, def: 0, get: () => tx.start, set: v => { tx.start = Math.min(v, tx.end - 0.2); seekTo(tx.start + 0.01); } }));
  ed.appendChild(ns({ id: 'v-tend', label: 'Disappears', name: 'Text disappears', min: 0, max: +T.toFixed(1), step: 0.1, dec: 1, def: +T.toFixed(1), get: () => tx.end, set: v => { tx.end = Math.max(v, tx.start + 0.2); seekTo(tx.end - 0.01); } }));
  const pr = el('div', 'row'); pr.style.flexWrap = 'wrap';
  pr.append(chip('Appear at playhead', () => { tx.start = clamp(V.t, 0, tx.end - 0.2); renderTexts(); commitV(); }), chip('Disappear at playhead', () => { tx.end = clamp(V.t, tx.start + 0.2, total()); renderTexts(); commitV(); }), chip('Whole video', () => { tx.start = 0; tx.end = total(); renderTexts(); commitV(); }));
  ed.appendChild(pr);
  ed.appendChild(frow('Animation', seg([['none', 'None'], ['fade', 'Fade'], ['rise', 'Rise'], ['pop', 'Pop'], ['type', 'Type']], () => tx.anim, v => { tx.anim = v; commitV(); seekTo(tx.start + 0.01); play(); }, 'wrap')));
  const dr = el('div', 'row'); dr.appendChild(chip('Duplicate', () => { const c = Object.assign({}, tx, { id: seq++, y: clamp(tx.y + 0.08, 0.05, 0.95) }); delete c._box; V.texts.push(c); V.tsel = V.texts.length - 1; renderTexts(); commitV(); schedule(); })); ed.appendChild(dr);
}

// ---- pointer on the preview: move text, tap to play ---------------------------------------------------------------------
function wirePreview() {
  let d = null;
  pcv.addEventListener('pointerdown', e => {
    if (!V.kind) return; const r = pcv.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
    let hit = -1; for (let i = V.texts.length - 1; i >= 0; i--) { const b = V.texts[i]._box; if (b && u >= b[0] && u <= b[0] + b[2] && v >= b[1] && v <= b[1] + b[3]) { hit = i; break; } }
    d = { x: e.clientX, y: e.clientY, u, v, hit, moved: false, ox: hit >= 0 ? V.texts[hit].x : 0, oy: hit >= 0 ? V.texts[hit].y : 0, r };
    if (hit >= 0) { e.preventDefault(); pcv.setPointerCapture(e.pointerId); if (V.tsel !== hit) { V.tsel = hit; renderTexts(); } if (V.tab !== 'text') setTab('text'); }
  });
  pcv.addEventListener('pointermove', e => {
    if (!d) return; if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) d.moved = true;
    if (d.hit >= 0 && d.moved) { const tx = V.texts[d.hit]; tx.x = clamp(d.ox + (e.clientX - d.x) / d.r.width, 0.02, 0.98); tx.y = clamp(d.oy + (e.clientY - d.y) / d.r.height, 0.02, 0.98); schedule(); }
  });
  const up = () => { if (!d) return; const was = d; d = null; if (was.hit >= 0 && was.moved) { commitV(); syncAll(); } else if (!was.moved && was.hit < 0) togglePlay(); };
  pcv.addEventListener('pointerup', up); pcv.addEventListener('pointercancel', () => { d = null; });
}

// ---- export ----------------------------------------------------------------------------------------------------------------
function pickMime() {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return null;
  const c = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.4d0028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4',
    'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  for (const m of c) { try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) {} }
  return '';
}
const DESTS = [
  { id: 'reel', name: 'Reel', sub: 'Instagram', cls: 'r916', fmt: '9:16', note: 'Instagram Reels play up to 3 minutes.', max: 180 },
  { id: 'story', name: 'Story', sub: 'Instagram', cls: 'r916', fmt: '9:16', note: 'Stories longer than 60 s are split into parts.', max: 60 },
  { id: 'wa', name: 'WhatsApp', sub: 'Status', cls: 'r916', fmt: '9:16', note: 'WhatsApp Status plays up to 60 s; a longer video is cut there.', max: 60 },
  { id: 'as', name: 'As framed', sub: '', cls: 'rfull', fmt: null, note: '', max: 0 }
];
let expCancel = null;
function openExport() {
  if (!V.kind) { toast('Open a video or make one from photos first'); return; }
  pause();
  const mime = pickMime(); const o = { dest: store.get('v.dest', 'reel'), q: store.get('v.q', 1080) };
  const b = el('div'), msg = el('span', 'msg');
  if (mime === null) { b.appendChild(el('p', null, 'This browser cannot record video. Use Chrome, Edge, Firefox or Safari.')); C.openDialog('Save video', b); return; }
  const tg = el('div', 'etargets'); b.appendChild(tg);
  DESTS.forEach(d => { const t = el('button', 'etg ' + d.cls); t.type = 'button'; t.id = 'v-dest-' + d.id; t.append(el('i', 'shape'), el('b', null, d.name), el('span', 'num', d.sub || (FORMATS.find(f => f[0] === V.fmt) || [0, ''])[1])); t.onclick = () => { o.dest = d.id; store.set('v.dest', d.id); upd(); }; tg.appendChild(t); });
  b.appendChild(frow('Quality', seg([[1080, '1080p'], [720, '720p · smaller file']], () => o.q, v => { o.q = v; store.set('v.q', v); upd(); })));
  const sum = el('div', 'esum'), dims = el('span', 'edims num'); sum.appendChild(dims); b.appendChild(sum);
  const note = el('p', 'note'); b.appendChild(note);
  const out = el('div', 'vout'); b.appendChild(out);
  const prog = el('div', 'eprog'), pb = el('b'); prog.appendChild(pb); prog.hidden = true; b.appendChild(prog);
  const isMp4 = /mp4/.test(mime || ''), fmtName = /avc1/.test(mime || '') ? 'MP4 (H.264)' : isMp4 ? 'MP4' : mime ? 'WebM' : 'video';
  function upd() {
    tg.querySelectorAll('.etg').forEach(t => t.classList.toggle('on', t.id === 'v-dest-' + o.dest));
    const d = DESTS.find(x => x.id === o.dest) || DESTS[0], [W, H] = outDims(d.fmt || V.fmt, o.q), T = total();
    dims.textContent = W + ' × ' + H + ' · ' + fmtS(T) + ' · ' + fmtName + (V.mus.kind !== 'none' || V.kind === 'clip' ? ' with sound' : '');
    const n = [];
    if (d.fmt && V.fmt !== d.fmt) n.push('Made 9:16 with the ' + (V.fill === 'crop' ? 'crop' : V.fill === 'bars' ? 'bars' : 'blurred fill') + ' from Frame.');
    if (d.max && T > d.max) n.push(d.note); else if (d.note && d.id !== 'reel') n.push(d.note);
    if (!isMp4) n.push('This browser records WebM. Instagram and WhatsApp want MP4: for those, export in Chrome or Safari.');
    n.push('Recording plays the video once in real time (' + fmtS(T) + '). Keep this screen open until it finishes.');
    note.textContent = n.join(' ');
  }
  upd();
  const ft = el('div', 'ft'), cancel = el('button', 'btn ln', 'Cancel'), go = el('button', 'btn pri big', 'Save'); cancel.type = go.type = 'button'; go.id = 'v-export-go'; cancel.hidden = true;
  ft.append(msg, cancel, go);
  go.onclick = async () => {
    go.disabled = true; cancel.hidden = false; prog.hidden = false; out.textContent = ''; msg.textContent = 'Recording…';
    tg.style.pointerEvents = 'none';
    const d = DESTS.find(x => x.id === o.dest) || DESTS[0];
    let res = null;
    try { res = await recordVideo(d.fmt || V.fmt, o.q, mime, f => { pb.style.width = Math.round(f * 100) + '%'; msg.textContent = 'Recording ' + Math.round(f * 100) + '%'; }); }
    catch (e) { console.warn(e); msg.textContent = 'The recording failed: ' + (e && e.message || e); }
    tg.style.pointerEvents = ''; go.disabled = false; cancel.hidden = true; prog.hidden = true;
    if (!res) { if (!msg.textContent.startsWith('The recording failed')) msg.textContent = 'Cancelled.'; return; }
    const ext = /mp4/.test(res.type) ? 'mp4' : 'webm', base = (V.name || 'video').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'video';
    const name = C.APP_SLUG + '-' + base + '-' + (d.id === 'as' ? V.fmt.replace(':', 'x').replace('orig', 'original') : d.id) + '.' + ext;
    const url = URL.createObjectURL(res); const vid = el('video'); vid.src = url; vid.controls = true; vid.playsInline = true; vid.setAttribute('playsinline', ''); vid.className = 'vres'; out.appendChild(vid);
    const acts = el('div', 'row'); acts.style.flexWrap = 'wrap'; acts.style.marginTop = '8px'; out.appendChild(acts);
    const file = new File([res], name, { type: res.type });
    if (navigator.canShare && (() => { try { return navigator.canShare({ files: [file] }); } catch (e) { return false; } })()) {
      const sh = el('button', 'btn pri', 'Share to Instagram, WhatsApp…'); sh.type = 'button'; sh.onclick = () => navigator.share({ files: [file], title: V.name || C.APP_NAME }).catch(e => { if (e && e.name !== 'AbortError') toast('Sharing did not work here: use Save'); }); acts.appendChild(sh);
    }
    const sv = el('button', 'btn ln', 'Save ' + ext.toUpperCase()); sv.type = 'button'; sv.id = 'v-save'; sv.onclick = async () => { sv.disabled = true; msg.textContent = await C.deliver(res, name, acts); sv.disabled = false; }; acts.appendChild(sv);
    msg.textContent = 'Done: ' + name + ', ' + C.fmtBytes(res.size);
    window.__vlast = { name, type: res.type, size: res.size, w: res.w, h: res.h, dur: res.dur };
  };
  cancel.onclick = () => { if (expCancel) expCancel(); };
  const dl = C.openDialog('Save video', b, ft); dl.querySelector('.box').classList.add('expbox');
  const x = dl.querySelector('h2 .ib'); if (x) { const f = x.onclick; x.onclick = e => { if (expCancel) expCancel(); f && f(e); }; }
}
// play the project once in real time into a full-size canvas and record it with its sound
async function recordVideo(fmt, q, mime, onProg) {
  const [W, H] = outDims(fmt, q), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  const T = total(), A = audio(); if (A && A.state !== 'running') await A.resume().catch(() => {});
  await prepMusic();
  let stream = cv.captureStream(0), track = stream.getVideoTracks()[0];
  const manual = track && typeof track.requestFrame === 'function'; if (!manual) { stream = cv.captureStream(30); track = stream.getVideoTracks()[0]; }
  let rd = null; if (A) { rd = A.createMediaStreamDestination(); mix.connect(rd); speaker.gain.value = 0; rd.stream.getAudioTracks().forEach(t => stream.addTrack(t)); }
  if (V.kind === 'clip') { hookVideo(V.video); applyOrigVol(); }
  const opts = { videoBitsPerSecond: W * H >= 1.9e6 ? 8e6 : 5e6, audioBitsPerSecond: 160000 }; if (mime) opts.mimeType = mime;
  const rec = new MediaRecorder(stream, opts), chunks = [];
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  const stopped = new Promise(r => { rec.onstop = r; });
  let wake = null; try { wake = navigator.wakeLock && await navigator.wakeLock.request('screen'); } catch (e) {}
  let cancelled = false, rc = document.createElement('canvas');
  V.exporting = true; const keepT = V.t;
  const frame = () => { renderFrame(x, W, H, V.t, rc); if (manual) track.requestFrame(); onProg && onProg(T ? clamp(V.t / T, 0, 1) : 1); };
  const vis = () => { if (document.hidden && rec.state === 'recording') { rec.pause(); cancelAnimationFrame(raf); if (V.video && V.kind === 'clip') V.video.pause(); stopMusic(); V.held = true; }
    else if (!document.hidden && V.held) { V.held = false; rec.resume(); if (V.kind === 'clip') { enter(entryIx(V.t), V.t).catch(() => {}); } else V.clock = performance.now() - V.t * 1000; startMusic(V.t); loop(frame); } };
  document.addEventListener('visibilitychange', vis);
  try {
    // the first frame before the recorder starts, so the file does not open on black
    V.t = 0;
    if (V.kind === 'clip') { V.video.pause(); const s0 = srcAt(0); if (Math.abs(V.video.currentTime - s0) > 0.001) { V.video.currentTime = s0; await once(V.video, 'seeked', 4000); } }
    frame(); rec.start(1000);
    const done = new Promise(res => { onEnd = res; expCancel = () => { cancelled = true; const f = onEnd; onEnd = null; f && f(); }; });
    V.playing = true; startMusic(0);
    if (V.kind === 'clip') { await enter(0, 0); loop(frame); } else { V.clock = performance.now(); loop(frame); }
    await done;
    if (!cancelled) { V.t = T; frame(); await new Promise(r => setTimeout(r, 120)); }
  } finally {
    V.playing = false; stopMusic(); if (V.video) { V.video.pause(); V.video.playbackRate = 1; } cancelAnimationFrame(raf);
    if (rec.state !== 'inactive') rec.stop(); await stopped;
    document.removeEventListener('visibilitychange', vis);
    if (rd) { try { mix.disconnect(rd); } catch (e) {} } if (speaker) speaker.gain.value = 1;
    if (wake) wake.release().catch(() => {}); expCancel = null; onEnd = null; V.exporting = false; setPlayIcon(); seekTo(keepT);
  }
  if (cancelled) return null;
  const blob = new Blob(chunks, { type: (rec.mimeType || mime || 'video/webm').split(';')[0] }); blob.w = W; blob.h = H; blob.dur = T;
  return blob;
}

// ---- the section ---------------------------------------------------------------------------------------------------------
const CSS = `
#vsec{color:var(--t1)}
.vmain{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) 324px}
.vstage{display:flex;flex-direction:column;min-width:0;min-height:0}
.vview{flex:1;min-height:0;position:relative;display:flex;align-items:center;justify-content:center;background:var(--bench,#111);overflow:hidden}
#v-cv{display:block;background:#000;box-shadow:0 10px 40px rgba(0,0,0,.5);touch-action:none;cursor:pointer}
.vtrans{flex:none;height:52px;display:flex;align-items:center;gap:10px;padding:0 var(--gutr) 0 var(--gut);background:var(--bg1);border-top:1px solid var(--ln)}
.vtrans.off{visibility:hidden}
#v-play{width:40px;height:40px;border-radius:50%;background:var(--ac);color:#fff;box-shadow:0 4px 12px rgba(47,107,255,.3)}
#v-play:hover{background:var(--ach,var(--ac))}
#v-play svg.i{width:14px;height:14px}
#v-scrub{flex:1;min-width:60px;accent-color:var(--ac)}
#v-time{color:var(--t2);min-width:96px;text-align:right}
.vtl{flex:none;background:var(--bg1);border-top:1px solid var(--ln);padding:10px var(--gutr) 10px var(--gut)}
.vstrip{position:relative;height:50px;border-radius:10px;background:#000;cursor:pointer;touch-action:none;margin:0 7px}
.vstrip canvas{position:absolute;inset:0;width:100%;height:100%;border-radius:10px;object-fit:cover}
.vshade{position:absolute;top:0;bottom:0;background:rgba(0,0,0,.66);pointer-events:none}
.vshade.l{border-radius:10px 0 0 10px}.vshade.r{border-radius:0 10px 10px 0}
.vsel{position:absolute;top:-2px;bottom:-2px;border-top:2px solid var(--ac);border-bottom:2px solid var(--ac);pointer-events:none}
.vhandle{position:absolute;top:-2px;bottom:-2px;width:14px;margin-left:-7px;background:var(--ac);border-radius:4px;cursor:ew-resize;touch-action:none;z-index:2}
.vhandle::before{content:"";position:absolute;left:5px;top:35%;bottom:35%;width:4px;border-left:1px solid rgba(0,0,0,.45);border-right:1px solid rgba(0,0,0,.45)}
.vhandle::after{content:"";position:absolute;inset:-6px -10px}
.vph{position:absolute;top:-5px;bottom:-5px;width:2px;margin-left:-1px;background:#fff;pointer-events:none;box-shadow:0 0 0 1px rgba(0,0,0,.5);z-index:3;border-radius:1px}
.vmarks{position:absolute;inset:0;pointer-events:none;z-index:1}
.vcut{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:#fff;opacity:.85}
.vseg{position:absolute;top:0;bottom:0;display:flex;align-items:flex-start;justify-content:center;font:600 10px var(--f);color:#fff;background:rgba(91,140,255,.24);border-top:2px solid var(--ac2,#5b8cff);padding-top:1px;text-shadow:0 1px 2px #000;overflow:hidden}
.vseg.out{background:repeating-linear-gradient(135deg,rgba(0,0,0,.75) 0 6px,rgba(229,72,77,.45) 6px 9px);border-top-color:var(--dng,#e5484d)}
.vfrz{position:absolute;bottom:-5px;width:10px;height:10px;margin-left:-5px;background:#62c6ff;transform:rotate(45deg);border:1.5px solid #000;border-radius:2px}
.vmom{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.vmo{display:flex;flex-direction:column;gap:3px;text-align:left;padding:12px;border-radius:14px;border:1px solid var(--ln);background:var(--bg1);box-shadow:var(--sh1);color:var(--t3);font-size:11px;line-height:1.35}
.vmo b{color:var(--t1);font-size:12.5px;font-weight:600}
.vmo:hover{border-color:var(--t3)}.vmo:active{transform:scale(.98)}
.vtlmeta{display:flex;justify-content:space-between;gap:8px;margin:7px 7px 0;color:var(--t3);font-size:11px}
.vreel{display:flex;gap:6px;overflow-x:auto;height:58px;align-items:stretch;scrollbar-width:none;padding:2px}
.vreel::-webkit-scrollbar{display:none}
.vtile{flex:none;position:relative;border-radius:6px;background:#222 center/cover;border:2px solid transparent;outline:none}
.vtile.on{border-color:var(--ac)}
.vtile:focus-visible{border-color:var(--t1)}
.vtile span{position:absolute;left:4px;bottom:3px;font-size:10px;background:rgba(0,0,0,.66);color:#fff;padding:0 5px;border-radius:5px}
.vtile.add{width:58px;border:1.5px dashed var(--ln3);background:none;display:grid;place-items:center;color:var(--t3)}
.vtile.add:hover{color:var(--t1);border-color:var(--t2)}
.vreelbar{position:relative;height:16px;margin-top:6px;border-radius:3px;background:var(--bg3);cursor:pointer;touch-action:none}
.vreelbar .vph{top:-3px;bottom:-3px}
.vside{background:var(--bg1);border-left:1px solid var(--ln);display:flex;flex-direction:column;min-height:0;min-width:0}
.vside .tabs{overflow-x:auto;scrollbar-width:none}
.vside .tab{flex:1 1 auto;padding:0 6px;font-size:12px}.vside .tabs::-webkit-scrollbar{display:none}
.vpane[hidden]{display:none}
.vempty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:20px var(--gutr) 20px var(--gut);overflow:auto}
.vempty .vin{max-width:640px;width:100%}
.vempty{background:var(--bg0)}
.vempty .vkick{display:inline-flex;align-items:center;height:26px;padding:0 10px;border-radius:999px;background:var(--acs);color:var(--ac);font-size:12px;font-weight:600;margin-bottom:10px}
.vempty h2{margin:0 0 6px;font-size:24px;font-weight:700;letter-spacing:-.02em;line-height:1.2;color:var(--t1)}
.vempty>div>p{margin:0 0 18px;color:var(--t2);font-size:14.5px;line-height:1.5}
.vtip{display:flex;align-items:center;gap:12px;width:100%;margin-top:14px;padding:12px 14px;min-height:52px;border-radius:14px;background:var(--acs);color:var(--t1);text-align:left;font-size:13.5px;line-height:1.35}
.vtip svg.hi{color:var(--ac);flex:none}.vtip b{color:var(--ac);font-weight:600}
.vopts{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.vopt{display:flex;flex-direction:column;gap:6px;align-items:flex-start;text-align:left;padding:18px;border-radius:16px;border:1px solid var(--ln);background:var(--bg1);color:var(--t2);min-height:150px;line-height:1.45;font-size:13.5px;box-shadow:var(--sh1),var(--sh2);transition:box-shadow .15s,transform .12s}
.vopt:active{transform:scale(.99)}
.vopt b{font-size:16px;color:var(--t1);font-weight:600}
.vopt .vic{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;background:var(--acs);color:var(--ac);margin-bottom:4px}
.vopt .go{margin-top:auto;padding-top:4px;color:var(--ac);font-weight:600;display:flex;align-items:center;gap:2px}.vopt .go svg{width:18px;height:18px}
.vbusy{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:5;background:rgba(15,17,21,.88);border:1px solid rgba(255,255,255,.1);padding:14px 16px;border-radius:16px;display:flex;flex-direction:column;gap:8px;min-width:220px;color:#eee}
.vbusy i{display:block;height:3px;background:#333;border-radius:2px;overflow:hidden}.vbusy i b{display:block;height:100%;width:0;background:var(--ac)}
.vbusy button{align-self:flex-end}
.vtin{width:100%;background:var(--bg1);border:1px solid var(--ln2);border-radius:12px;padding:8px;color:var(--t1);font-size:14px;resize:vertical;margin:6px 0 4px;user-select:text;-webkit-user-select:text}
.vtin:focus{border-color:var(--ac);outline:none}
.vted .frow{margin:4px 0}
.vsw{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.vswb{width:24px;height:24px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25);flex:none}
.vswb.on{box-shadow:0 0 0 2px var(--bg1),0 0 0 3.5px var(--t1)}
.lchip{font:inherit}
.vpick{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;margin-top:8px}
.vpk{position:relative;display:flex;flex-direction:column;gap:4px;padding:0;color:var(--t2);text-align:left;font-size:11px}
.vpkf{aspect-ratio:1;border-radius:8px;background:var(--bg2);display:flex;align-items:center;justify-content:center;overflow:hidden;outline:2px solid transparent;outline-offset:-2px}
.vpkf img,.vpkf canvas{max-width:92%;max-height:92%;display:block}
.vpk.on .vpkf{outline-color:var(--ac)}
.vpk em{position:absolute;top:6px;left:6px;min-width:22px;height:22px;border-radius:11px;background:var(--ac);color:#fff;font:600 12px var(--f);font-style:normal;display:none;align-items:center;justify-content:center;padding:0 5px}
.vpk.on em{display:flex}
.vpkn{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dlg .box.vpickbox{width:min(720px,100%)}
.vres{display:block;width:100%;max-height:300px;background:#000;border-radius:6px;margin-top:8px}
#vsec .seg.wrap{flex-wrap:wrap}#vsec .seg.wrap button{flex:1 0 28%}
@media (max-width:820px), (pointer:coarse) and (max-height:500px){
  .vmain{display:flex;flex-direction:column}
  .vstage{flex:1 1 0;min-height:180px}
  .vside{flex:0 0 40%;border-left:0;border-top:1px solid var(--ln)}
  #app[data-vdrawer="max"] .vside{flex-basis:62%}
  .vside .tabs{height:48px}.vside .tab{font-size:13.5px;font-weight:600;padding:0 14px;flex:none}
  .vtrans{height:52px;gap:8px}
  #v-time{min-width:0;font-size:11px}
  .vtl{padding:8px var(--gutr) 8px var(--gut)}
  .vstrip{height:44px}
  .vtlmeta{font-size:10.5px}
  .vreel{height:52px}
  .vopts{grid-template-columns:1fr}
  .vopt{min-height:0;padding:14px}
  .vpick{grid-template-columns:repeat(3,minmax(0,1fr))}
  .vswb{width:30px;height:30px}
  #vsec.empty .vside{display:none}
}
`;
let built = false, shown = false;
function build() {
  if (built) return; built = true;
  const st = document.createElement('style'); st.id = 'v-css'; st.textContent = CSS; document.head.appendChild(st);
  // the section's own buttons in the top bar
  const top = $('#top'), spot = top.querySelector('.sp');
  const mk = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
  const btns = [
    mk('<div class="grp r vtop"><button class="ib" id="v-undo" data-tip="Undo  Ctrl Z" aria-label="Undo"><svg class="i"><use href="#i-undo"/></svg></button><button class="ib" id="v-redo" data-tip="Redo  Ctrl Shift Z" aria-label="Redo"><svg class="i"><use href="#i-redo"/></svg></button></div>'),
    mk('<button class="btn ln vtop" id="v-open" aria-label="Open a video"><svg class="i"><use href="#i-open"/></svg><span class="only-d">Open video</span></button>'),
    mk('<button class="btn ln vtop" id="v-photos" aria-label="Photos to video"><svg class="i"><use href="#i-grid"/></svg><span class="only-d">Photos to video</span></button>'),
    mk('<button class="btn pri vtop" id="v-export" aria-label="Save video"><svg class="i"><use href="#i-export"/></svg><span class="only-d">Save</span></button>')
  ];
  btns.forEach(b => top.insertBefore(b, spot ? spot.nextSibling : null)); btns.slice().reverse();
  // keep their order: undo/redo, open, photos, export, all after the spacer
  let at = spot; btns.forEach(b => { top.insertBefore(b, at ? at.nextSibling : null); at = b; });
  const root = $('#vsec');
  root.innerHTML = `
<div class="vmain">
  <div class="vstage">
    <div class="vview" id="v-view">
      <canvas id="v-cv" aria-label="Video preview. Tap to play or pause; drag text to move it."></canvas>
      <div class="vempty" id="v-empty"><div class="vin">
        <span class="vkick">Pro · Film looks</span>
        <h2>Give one clip a film look</h2>
        <p>The same filters and film effects as the pro photo editor, on a video. Trim it, then save it as a Reel, Story or WhatsApp Status. Nothing is uploaded.</p>
        <div class="vopts">
          <button class="vopt" type="button" id="v-e-open"><span class="vic"><svg class="hi"><use href="#h-film"/></svg></span><b>Colour a video</b><span>Open one clip. Pick a filter, change light and colour, and see it live.</span><span class="go">Open a video <svg class="hi"><use href="#h-chevr"/></svg></span></button>
          <button class="vopt" type="button" id="v-e-photos"><span class="vic"><svg class="hi"><use href="#h-slides"/></svg></span><b>Photos to video</b><span>Turn your edited photos into a short video with music and text.</span><span class="go">Choose photos <svg class="hi"><use href="#h-chevr"/></svg></span></button>
        </div>
        <button class="vtip" type="button" id="v-e-join"><svg class="hi"><use href="#h-join"/></svg><span>Want to join clips, add music or captions? <b>Open Video</b></span></button>
      </div></div>
      <div class="vbusy" id="v-busy" hidden><span></span><i><b></b></i><button class="btn ln" type="button" hidden>Cancel</button></div>
    </div>
    <div class="vtrans" id="v-trans">
      <button class="ib" id="v-play" type="button" aria-label="Play"></button>
      <input type="range" id="v-scrub" min="0" max="1" step="0.01" value="0" aria-label="Playhead">
      <span class="num" id="v-time">0:00.0 / 0:00.0</span>
      <button class="ib" id="v-before" type="button" aria-label="Hold to see it without the grade" data-tip="Hold: without the grade"><svg class="i"><use href="#i-before"/></svg></button>
    </div>
    <div class="vtl" id="v-tl"></div>
  </div>
  <aside class="vside">
    <div class="tabs" id="v-tabs" role="tablist"></div>
    <div class="scroll" id="v-panel"></div>
  </aside>
</div>
<input type="file" id="v-file" accept="video/*,.mp4,.mov,.m4v,.webm,.mkv,.3gp" multiple hidden>
<input type="file" id="v-audin" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac" hidden>`;
  pcv = $('#v-cv'); pcx = pcv.getContext('2d');
  buildPanels(); wirePreview(); setPlayIcon();
  const fi = $('#v-file'); fi.onchange = () => { const fs = [...fi.files]; fi.value = ''; if (fs.length > 1) toStudio(fs); else if (fs[0]) openVideo(fs[0]); };
  const ai = $('#v-audin'); ai.onchange = () => { const f = ai.files[0]; ai.value = ''; if (f) openSong(f); else if (!V.mus.buf) { V.mus.kind = 'none'; syncAll(); } };
  $('#v-open').onclick = $('#v-e-open').onclick = () => fi.click();
  $('#v-photos').onclick = $('#v-e-photos').onclick = () => pickPhotos(false);
  $('#v-e-join').onclick = () => C.setSec('studio');
  $('#v-export').onclick = openExport;
  $('#v-undo').onclick = undo; $('#v-redo').onclick = redo; syncUndo();
  $('#v-play').onclick = togglePlay;
  const sc = $('#v-scrub'); sc.oninput = () => { pause(); seekTo(+sc.value); };
  const bf = $('#v-before');
  bf.addEventListener('pointerdown', e => { e.preventDefault(); bf.setPointerCapture(e.pointerId); V.before = true; schedule(); });
  const bu = () => { if (V.before) { V.before = false; schedule(); } }; bf.addEventListener('pointerup', bu); bf.addEventListener('pointercancel', bu);
  new ResizeObserver(() => { if (shown) schedule(); }).observe($('#v-view'));
  // keys and drops, only while Video is showing (the Photo editor's own stand down then)
  window.addEventListener('keydown', e => {
    if (!shown) return; const t = e.target, typing = t && (t.tagName === 'INPUT' && t.type !== 'range' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    if (document.querySelector('.dlg')) { if (e.key === 'Escape') { if (expCancel) expCancel(); C.closeDialog(); } return; }
    if (typing) return;
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && k === 'y') { e.preventDefault(); redo(); return; }
    if (mod || e.altKey) return;
    if (e.key === ' ' || k === 'k') { e.preventDefault(); togglePlay(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { if (t && t.closest && t.closest('.sl,.vhandle')) return; e.preventDefault(); pause(); seekTo(V.t + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 1 : 1 / 30)); }
    else if (k === 'i' && V.kind === 'clip') $('#v-in').click();
    else if (k === 'o' && V.kind === 'clip') $('#v-out').click();
    else if (k === 't') addText();
    else if (k === 'f' && V.kind === 'clip') addFreeze(srcAt(V.t), 1.5, 'plain');
    else if (k === 's' && V.kind === 'clip') $('#v-split').click();
    else if ((e.key === 'Delete' || e.key === 'Backspace') && V.tab === 'text' && V.texts[V.tsel]) { V.texts.splice(V.tsel, 1); V.tsel = Math.min(V.tsel, V.texts.length - 1); renderTexts(); commitV(); schedule(); }
    else if (k === 'e') openExport();
  });
  window.addEventListener('dragover', e => { if (shown && e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
  window.addEventListener('drop', e => {
    if (!shown) return; e.preventDefault(); const fs = [...(e.dataTransfer && e.dataTransfer.files || [])];
    const v = fs.find(f => /^video\//.test(f.type)), im = fs.filter(f => /^image\//.test(f.type)), au = fs.find(f => /^audio\//.test(f.type));
    if (v) openVideo(v); else if (im.length) reelFrom(im, V.kind === 'reel'); else if (au) openSong(au);
  });
  setEmpty(true);
}
function show() { build(); shown = true; if (V.kind) { setEmpty(false); schedule(); queueLooks(); } else setEmpty(true); syncUndo(); }
function hide() { shown = false; pause(); }
window.ChalVideo = { show, hide, reelFrom: list => { build(); shown = true; reelFrom(list); }, openVideo, V, total, outDims, pickMime, recordVideo, seekTo, play, pause, addText, undo, redo, setTab, draw: () => draw() };
})();
