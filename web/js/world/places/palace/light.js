// THE HOUR OF CELINA'S PALACE, in one table: sun, moon, sky, fog and the strength of every lamp.  Today it is always the preview's hour, blue
// hour going into night.  The world's clock can drive it later: every number here is read once by court.js and room.js, and `lamps` (colour,
// strength) end in uniforms that each half hands out as `tune`, so that they may change on view without a shader being compiled.
export const HOUR = {
  name: 'blue hour into night',
  court: {
    colors: { zenith: 0x070c30, mid: 0x1c2468, horizon: 0x8a5a78, fog: 0x1c2250 }, sunEl: -3, sunAz: 100, moon: [-0.62, 0.62, 0.30], key: 1.15, keyColor: 0x9ab4ff, rim: 0, hemi: 0.46, hemiSky: 0x33459c, hemiGround: 0x140d12, env: 0.28,
    fog: [0.0022, 0.03], fogColor: 0x1a2050, haze: 0.0004, lobe: 0.1,
    dusk: { toward: [0.25, -1], line: 0xd8743a, mid: 0x7a3a58, high: 0x2a2c72, base: 0x060a28, heights: [2.2, 7, 17], away: 0.25, cloud: 0.45, k: 0.62 },
    pour: { color: 0xffb75e, strength: 1.05 },
    lamps: { uHall: [0xffb060, 30], uLant: [0xffa050, 7.5], uSpill: [0xffa24c, 34], uFire: [0xff8a3a, 9], uCand: [0xff8c34, 0.55], uGate: [0xffa050, 7.0] },
  },
  room: {
    colors: { zenith: 0x060a24, mid: 0x121a4a, horizon: 0x3a50a0, fog: 0x1a2450 }, sunEl: -4, sunAz: 200, moon: [0.262, 0.250, -0.940], key: 3.4, keyColor: 0xa8c0ff, rim: 0, hemi: 0.05, hemiSky: 0x3a4a9a, hemiGround: 0x1a0e08,
    fog: [0.0006, 0.004], fogColor: 0x0c1030, haze: 0.0004, lobe: 0.05,
    pour: { color: 0xffb75e, strength: 0.42 }, air: { color: 0x86a6ff, k: 0.30, density: 0.022 },
    lamps: { uPour: [0xffb866, 10], uBounce: [0xffa85a, 5.0], uLant: [0xffa458, 3.8], uCove: [0xffa860, 0.30], uSea: [0x6a88ff, 1.0], uPass: [0xffa458, 5.0] },
  },
};

/** The house's night for a half that has none of its own yet: createStage's words.  A finished half takes it as a start and says what is different; the hour stays the same everywhere: blue hour gone into night, the last violet in the west, the moon over the sea. */
export const NIGHT = { colors: HOUR.court.colors, sunEl: -3, sunAz: 100, moon: [-0.62, 0.62, 0.30], key: 1.15, keyColor: 0x9ab4ff, rim: 0, hemi: 0.8, hemiSky: 0x33459c, hemiGround: 0x1a1218, env: 0.4, fog: [0.0016, 0.02], fogColor: 0x1a2050, haze: 0.0004, lobe: 0.1, shadow: { half: 60, near: 1, far: 260, at: [0, 4, 0] } };
