// Root-motion guard, after route planning but before feet and clothing.
// The planner knows where somebody was when a path was chosen, not where
// they will be when two paths cross. Treat each upright body as a column.
export const CLEARANCE = 0.82;
const SIDE = 1.55, EPS = 1e-6;

export function makeSpace(s, others, planner, dt) {
  if (!others?.length || dt <= 0 || s.sit || s.flight) return;
  const free = (x, z) => !planner || planner.free([s.lx, s.lz, s.y], [x, z, s.y]);
  const dx = s.x - s.lx, dz = s.z - s.lz, step = Math.hypot(dx, dz);
  if (step > 0.55) return; // explicit placement, not a stride
  for (const other of others) {
    const p = other.state;
    if (p === s || Math.abs(s.y - p.y) > 1.25) continue;
    const x = p.x - s.lx, z = p.z - s.lz, d = Math.hypot(x, z);
    if (d > SIDE || (step < EPS && d >= CLEARANCE)) continue;
    const nx = d > EPS ? x / d : 1, nz = d > EPS ? z / d : 0;
    const toward = dx * nx + dz * nz;
    if (toward > EPS && !s.work && !s.holds) {
      // Prefer the nearer passing side. On a head-on approach both choose
      // their own right, so the pair separate rather than mirroring steps.
      const lateral = dx * nz - dz * nx;
      const side = Math.abs(lateral) > step * 0.12 ? Math.sign(lateral) : -1;
      const shift = side * Math.min(0.55 * dt, toward * 1.15) * Math.min(1, (SIDE - d) / 0.5);
      const sx = nz * shift, sz = -nx * shift;
      if (free(s.x + sx, s.z + sz)) { s.x += sx; s.z += sz; }
      else if (free(s.x - sx, s.z - sz)) { s.x -= sx; s.z -= sz; }
      if (d < 1.3 && p.mode === 'idle' && !p.work && !p.errand && !p.sit && !p.holds && !p.watch) {
        const yieldX = -nz * side * 0.32, yieldZ = nx * side * 0.32;
        other.sidestep?.(yieldX, yieldZ, 0.85);
      }
    }
    if (Math.hypot(p.x - s.x, p.z - s.z) < CLEARANCE && toward > EPS && !s.work && !s.watch && !(s.bumpUntil > s.timer)) {
      s.bumpUntil = s.timer + 1.6;
      s.bump = { x: p.x, y: p.y + 1.5, z: p.z, until: s.timer + 0.52 };
      if (!p.work && !p.watch && !p.errand && !p.sit) other.lookAt?.([s.x, s.y + 1.5, s.z], 0.55);
    }
  }

  // Project the attempted step onto the contact plane, keeping its sliding
  // component. A wall wins over a correction; never push through scenery.
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const { state: p } of others) {
      if (p === s || Math.abs(s.y - p.y) > 1.25) continue;
      const dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz);
      if (d >= CLEARANCE - EPS) continue;
      const old = Math.hypot(s.lx - p.x, s.lz - p.z);
      const radius = Math.min(CLEARANCE, old + dt * 0.55);
      if (d >= radius || (s.work && old < CLEARANCE && d >= old)) continue;
      const x = p.x + (d > EPS ? dx / d : 1) * radius, z = p.z + (d > EPS ? dz / d : 0) * radius;
      if (free(x, z)) { s.x = x; s.z = z; }
      else { s.x = s.lx; s.z = s.lz; }
      changed = true;
    }
    if (!changed) break;
  }
}
