// Getting by somebody who stands on a path of a metre: the paths between the basin and the gardens of her court are too narrow for two.  Whoever stands there is solid,
// and he slides round them; where there is no room to slide he was held fast, or pushed them along before him.  Now: he walks on against them, gets nowhere for a third of a second, and is let by,
// shoulder to shoulder (never through them).  Solid again as soon as he is clear of them, or as soon as he has let them be and stands off.
//   const by = letsBy(nav, body);  by(dt)      every frame; body: { x, z, y, r }, moved by its owner; only its r is changed here
export const LET = { full: 0.42, narrow: 0.12, him: 0.38, after: 0.3, slow: 1.0, close: 0.15 };      // m, m, m (core/nav.js), s, m/s (he walks five), m
export function letsBy(nav, body, full = LET.full) {
  let x = NaN, z = NaN, held = 0, by = false;
  return (dt) => {
    if (!nav || !body || !(dt > 0)) return; const s = nav.state, v = Math.hypot(s.x - x, s.z - z) / dt, d = Math.hypot(s.x - body.x, s.z - body.z); x = s.x; z = s.z;
    const near = d < full + LET.him + LET.close && Math.abs((s.foot || 0) - (body.y ?? s.foot ?? 0)) < 1.6;
    held = near && s.moving && v < LET.slow && nav.mode === 'pilgrim' && !nav.carried && !nav.focused ? held + dt : 0;
    if (!by && held > LET.after) by = true; else if (by && d > full + LET.him + 0.04) by = false;
    body.r = by ? Math.max(LET.narrow, body.r - 1.5 * dt) : full;
  };
}
