// mesh.js: small things the cloth modules share.
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
/** the neighbours of every point of a cloth, worked out once */
export function ringOf(S) {
  if (S.gownRing) return S.gownRing; const N = Array.from({ length: S.nP }, () => new Set()), T = S.tri;
  for (let t = 0; t < T.length; t += 3) for (let a = 0; a < 3; a++) { const i = T[t + a]; N[i].add(T[t + (a + 1) % 3]); N[i].add(T[t + (a + 2) % 3]); }
  return S.gownRing = N.map(n => Int32Array.from(n));
}
