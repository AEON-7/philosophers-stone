// whole.js: the cloth of the newer outfits (gown.js, FORMAT), solved whole.  figure/sheets.js is the solver her approved gown was judged with, and stays as
// it is: what these outfits need beyond it is laid round it here.
//   const sheets = whole(createSheets(desc, { ..., budget: 0 }), { ms })
// Without a budget the solver saves nothing.  Every one of its savings makes a step longer, and in a longer step her knee goes through the skirt and stays
// outside it: on a climb already at half rate.  Two things are added.
//   A frame longer than three steps gets up to six times the file's steps, not three: fifteen pictures a second and she still walks inside her skirt.
//   sheets.budget.dear counts the judgements in a row that found this cloth over `ms` a frame.  gown.js then wears the outfit's light file, a quarter of the
//   points, near by too.
// And one is left out: on a flight of steps the solver tells a train how the floor lies up to 64 cm behind her.  Of a ball gown's train twice as long all the
// rest was drawn together there into a lump; such a train lies on the steps by its own weight.
import { SHEET_TUNING as T } from '../sheets.js';
export const TOLD = 0.64, SLOW = 6;
const LEFT = [Infinity, 1];

export function whole(api, { ms = 0, clock = () => performance.now() } = {}) {
  const solve = api.update, file = api.sheets.map(S => ({ ...S.substeps })), B = api.budget; let n = 0, sum = 0, steps = 1; B.dear = 0;
  const long = api.sheets.some(S => { for (let i = 2; i < S.nP * 3; i += 3) if (S.base[i] < -TOLD) return true; return false; });
  api.update = (dt, floorY) => {
    const want = Math.max(1, Math.min(SLOW, Math.min(dt, T.maxFrame) * 60 / T.stepSpan) / 3);          // (the solver itself makes at most three times of what stands there)
    if (want !== steps) { steps = want; api.sheets.forEach((S, i) => { for (const t in file[i]) S.substeps[t] = Math.ceil(file[i][t] * want - 1e-6); }); }
    const hang = T.followHang, began = clock(); if (long) T.followHang = LEFT;
    try { return solve(dt, floorY); } finally {
      T.followHang = hang;
      if (ms > 0 && dt > 0) { sum += clock() - began; if (++n >= T.budgetWindow) { B.mean = sum / n; B.dear = B.mean > ms ? B.dear + 1 : 0; n = sum = 0; } }
    }
  };
  return api;
}
