// Steady-clock helpers shared by the engine and the avatar (v0.4.3 flicker fix). Pure; unit-tested in node.

// Frame pacer: phase-locked to the display instead of "now - last >= minDt". With a 30 fps cap on a 60 Hz display,
// rAF stamps jitter around 33.33 ms, so the old test skipped every other eligible vsync at random and the cadence
// alternated 33/50 ms (judder that reads as flicker on glowing, pulsing materials).
export function createPacer() {
  let last = -Infinity;
  return {
    // true when a frame should render at `now` for a `fps` cap (fps <= 0: never by the clock)
    due(now, fps) {
      if (!(fps > 0)) return false;
      const minDt = 1000 / fps, el = now - last;
      if (el < minDt - Math.min(4, minDt * 0.25)) return false;   // tolerance absorbs vsync jitter
      last = el > minDt * 1.25 ? now : last + minDt;               // keep the phase on time; resync (no catch-up burst) when late
      return true;
    },
    reset() { last = -Infinity; },
  };
}

// Frame-rate independent exponential ease toward a target (rate = 1/seconds).
export const easeToward = (cur, target, dt, rate = 3) => cur + (target - cur) * (1 - Math.exp(-Math.max(0, dt) * rate));

// Phase accumulator: integrate frequency over time instead of sin(t * f(t)). With f changing (speaking ramp), the
// old `sin(t * (1.2 + speaking * 5))` swept its phase by t * Δf per frame — at t = 600 s that is hundreds of radians
// per frame: random brightness every frame (strobing aura/sigil/face + bloom popping) during each ramp.
export function createPhase(p0 = 0) {
  let p = p0;
  return { step(dt, freq) { p = (p + Math.max(0, dt) * freq) % (Math.PI * 2000); return p; }, get value() { return p; } };
}
