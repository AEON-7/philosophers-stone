// v0.4.4 face-kit engine: a port from an earlier project of the same maker, the realtime
// analyser-driven photo-morph lip-sync. Same MORPH_KEYS,
// morphWeightsFromSpectrum, sparsifyOpenWeights, band smoothing, minRmsToOpen gate, per-key
// smoothing rates and primary/secondary alpha rules. Not ported: MediaPipe eye/blink, emotion
// stills, head nod (heavy on iPad; the temple avatar has its own motion). Pure: no DOM here.
export const MORPH_KEYS = ['sil', 'rest_smile', 'smile_soft', 'smile_half', 'smile_open', 'open_1', 'slight_open', 'open_mid', 'eh',
  'open_3', 'aa', 'wide', 'slight_U', 'half_O', 'O', 'U', 'WQ', 'E', 'I', 'PP', 'M', 'S', 'FV', 'TH', 'L'];
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const empty = () => { const w = {}; for (const k of MORPH_KEYS) w[k] = 0; return w; };
const CONS = { PP: 1, M: 1, S: 1, FV: 1, TH: 1, L: 1 };

export function sparsifyOpenWeights(weights, maxOpen = 2) {
  const entries = [];
  for (const k in weights) { if (k === 'sil' || k === 'rest_smile') continue; const v = weights[k] || 0; if (v > 0.025) entries.push({ k, v }); }
  entries.sort((a, b) => b.v - a.v);
  for (const k in weights) if (k !== 'sil' && k !== 'rest_smile') weights[k] = 0;
  let used = 0; const hardCap = { wide: 0.55, aa: 0.7, open_3: 0.75, O: 0.7 };
  for (let i = 0; i < entries.length && i < maxOpen; i++) {
    let v = entries[i].v; const cap = hardCap[entries[i].k]; if (cap != null) v = Math.min(v, cap);
    v = i === 0 ? Math.min(0.82, v) : Math.min(0.38, v);
    weights[entries[i].k] = v; used += v;
  }
  weights.sil = Math.max(0.12, 1 - used); weights.rest_smile = 0;
  return weights;
}

export function morphWeightsFromSpectrum(rms, bands) {
  const out = empty();
  const loud = clamp((rms - 0.014) / 0.1, 0, 1);
  let jaw = Math.pow(loud, 0.85) * 0.62;
  if (loud < 0.08) { out.sil = 0.7; out.rest_smile = 0.2; out.open_1 = 0.1; return out; }
  const tot = bands.low + bands.f1 + bands.f2 + bands.f3 + bands.hi + 1e-6;
  const nLow = bands.low / tot, n1 = bands.f1 / tot, n2 = bands.f2 / tot, n3 = bands.f3 / tot, nHi = bands.hi / tot, zc = bands.zc;
  const fric = clamp(nHi * 2.4 + n3 * 0.9 + zc * 5.5 - 0.4, 0, 1);
  const openVowel = clamp(n1 * 2.2 + nLow * 0.4 - n2 * 0.35 - nHi * 1.4 - fric * 1.1, 0, 1);
  const spread = clamp(n2 * 2.0 + n3 * 0.7 - nLow * 0.9 - n1 * 0.25, 0, 1);
  const round = clamp(n1 * 1.3 + nLow * 1.6 - n2 * 1.2 - nHi * 1.0, 0, 1);
  const closed = clamp(loud * (1.1 - openVowel) * (1 - fric) * (0.4 + (1 - nHi) * 0.6), 0, 1);
  const peakOpen = openVowel * loud * loud;
  if (peakOpen > 0.35) jaw = Math.max(jaw, 0.45 + peakOpen * 0.35);
  if (peakOpen > 0.72 && loud > 0.75) jaw = Math.min(0.92, jaw + 0.15);
  jaw *= 1 - fric * 0.55; jaw *= 1 - closed * 0.35; jaw = clamp(jaw, 0, 0.92);
  const jawCurve = Math.pow(jaw, 1.15);
  const ladder = ['open_1', 'slight_open', 'open_mid', 'eh', 'open_3', 'aa', 'wide'];
  const stepBias = [1.15, 1.2, 1.25, 1.3, 0.95, 0.55, 0.28];
  const L = {}; for (const k of ladder) L[k] = 0;
  const steps = ladder.length - 1, pos = clamp(jawCurve, 0, 0.999) * steps;
  const i0 = Math.min(steps - 1, Math.floor(pos)), ft = pos - i0;
  const amp = clamp(0.25 + loud * 0.7, 0.25, 0.9) * (1 - fric * 0.4);
  L[ladder[i0]] = (1 - ft) * amp * stepBias[i0]; L[ladder[i0 + 1]] = ft * amp * stepBias[i0 + 1];
  if (i0 > 0) L[ladder[i0 - 1]] += (1 - ft) * amp * 0.12;
  if (i0 + 2 <= steps) L[ladder[i0 + 2]] += ft * amp * 0.1;
  if (peakOpen < 0.55) L.wide *= 0.15;
  if (peakOpen < 0.4) L.aa *= 0.45;
  const rAmp = loud * round * (1 - fric * 0.7) * 0.85;
  const sAmp = loud * spread * 0.8;
  if (fric > 0.45) for (const k in L) L[k] *= 0.35;
  let PP = closed * 0.7; const M = closed * 0.45 * (1 - jaw);
  if (loud > 0.2 && jaw < 0.35 && fric < 0.25 && zc < 0.07 && openVowel < 0.3) PP = Math.max(PP, loud * 0.5);
  const open = Object.assign({}, L, {
    slight_U: rAmp * (1 - jaw) * 0.55, half_O: rAmp * 0.5 * (0.4 + jaw * 0.5), O: rAmp * jaw * 0.65,
    U: rAmp * (1 - jaw * 0.5) * 0.7, WQ: rAmp * (1 - jaw) * 0.45,
    E: sAmp * (0.45 + fric * 0.4), I: sAmp * (0.35 + (1 - jaw) * 0.3),
    smile_soft: loud * 0.08 * (1 - jaw) * (1 - fric), smile_open: loud * jaw * 0.1 * openVowel * (1 - fric),
    S: loud * fric * (0.55 + nHi * 0.5), FV: loud * fric * (0.3 + n3 * 0.4) * (1 - zc * 1.5),
    TH: loud * clamp(n3 * 1.0 + zc * 1.2 - fric * 0.3, 0, 1) * 0.4, L: loud * clamp(n2 * 0.8 + n1 * 0.3 - nHi, 0, 1) * 0.35,
    PP, M,
  });
  let sum = 0; for (const k in open) sum += open[k] || 0;
  if (sum < 1e-5) { out.sil = 0.65; out.open_1 = 0.25; out.rest_smile = 0.1; return out; }
  const scale = clamp(0.22 + loud * 0.55, 0.22, 0.78) / sum; let used = 0;
  for (const k in open) { out[k] = Math.max(0, open[k] || 0) * scale; used += out[k]; }
  out.sil = Math.max(0.18, 1 - used); out.rest_smile = 0;
  return sparsifyOpenWeights(out, 2);
}

// The live mouth: feed (dt, rms, raw analyser bands) each frame -> smoothed sparse weights.
export function createMouth({ minRmsToOpen = 0.024 } = {}) {
  const bs = { low: 0, f1: 0, f2: 0, f3: 0, hi: 0, zc: 0 };
  let weights = empty(), heard = 0, live = false, mouth = 0;
  weights.sil = 1;
  return {
    get weights() { return weights; }, get live() { return live; }, get mouth() { return mouth; },
    reset() { weights = empty(); weights.sil = 1; heard = 0; live = false; mouth = 0; for (const k in bs) bs[k] = 0; },
    update(dt, rms, raw) {
      dt = Math.min(0.1, Math.max(0.008, dt || 0.016));
      const k = 1 - Math.exp(-14 * dt), kz = 1 - Math.exp(-22 * dt);
      for (const b of ['low', 'f1', 'f2', 'f3', 'hi']) bs[b] = lerp(bs[b], raw[b] || 0, k);
      bs.zc = lerp(bs.zc, raw.zc || 0, kz);
      if (rms >= minRmsToOpen) { if (++heard >= 2) live = true; } else heard = 0;   // ~2 frames of energy before the first open
      const active = live && rms >= minRmsToOpen * 0.8;
      const target = active ? morphWeightsFromSpectrum(rms, bs) : (() => { const e = empty(); return e; })();
      const kv = 1 - Math.exp(-12 * dt), kc = 1 - Math.exp(-16 * dt), ks = 1 - Math.exp(-13 * dt);
      let openAmt = 0;
      for (const key of MORPH_KEYS) {
        const kw = CONS[key] ? kc : key === 'sil' || key === 'rest_smile' ? ks : kv;
        weights[key] = lerp(weights[key] || 0, target[key] || 0, kw);
        if (key !== 'sil' && weights[key] < 0.02) weights[key] = 0;
        const w = weights[key];
        if (key === 'wide') openAmt += w * 0.7;
        else if (key === 'aa' || key === 'open_3') openAmt += w * 0.85;
        else if (key === 'eh' || key === 'open_mid' || key === 'slight_open' || key === 'open_1') openAmt += w * 0.95;
        else if (key === 'O' || key === 'U' || key === 'half_O') openAmt += w * 0.7;
        else if (key === 'E' || key === 'I') openAmt += w * 0.5;
        else if (CONS[key]) openAmt += w * 0.22;
      }
      sparsifyOpenWeights(weights, 2);
      mouth = clamp(openAmt, 0, 1);
      return weights;
    },
  };
}

// lipsync.js drawMorphs alpha rules -> which (at most two) morphs to lay over sil, and how strongly.
export function compositePlan(weights, has = () => true) {
  const opens = [];
  for (const key of MORPH_KEYS) {
    if (key === 'sil' || key === 'rest_smile') continue;
    const wt = weights[key] || 0; if (wt >= 0.05 && has(key)) opens.push({ key, wt });
  }
  opens.sort((a, b) => b.wt - a.wt);
  if (!opens.length || opens[0].wt < 0.06) return [];
  const p = opens[0], s = opens.length > 1 && opens[1].wt >= 0.08 ? opens[1] : null;
  let pb = 0.48 + p.wt * 0.42;
  if (p.key === 'wide') pb *= 0.72; else if (p.key === 'aa') pb *= 0.85;
  else if (p.key === 'eh' || p.key === 'open_mid' || p.key === 'slight_open' || p.key === 'open_1') pb *= 1.05;
  const plan = [{ key: p.key, alpha: clamp(pb, 0.4, 0.88) }];
  if (s) { let sb = 0.12 + s.wt * 0.38; if (s.key === 'wide') sb *= 0.6; plan.push({ key: s.key, alpha: clamp(sb, 0.12, 0.4) }); }
  return plan;
}
