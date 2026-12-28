// THE LIGHT OF THE LIBRARY IN ONE TABLE, so that a clock can drive it one day: the sun, the sky, the fog and every lamp, at the hour the place is
// drawn for.  Colours are sRGB hex; lamp strengths multiply them.  `hall` is under the dome, `quay` is the harbour outside.
export const HOURS = {
  dusk: {
    hall: {
      stage: { colors: { zenith: 0x080b24, mid: 0x1b1a48, horizon: 0x8a2a12, fog: 0x1d1a38 }, sunEl: 0.5, sunAz: 180, moon: [0.6, 0.5, 0.6], key: 0, rim: 0.03, hemi: 0.03, hemiSky: 0x3a4a8a, shadow: false, fog: [0.0013, 0.004], fogColor: 0x17142a, haze: 0.0004, lobe: 0.10 },
      dusk: { toward: [-1, 0.05], line: 0xff8a30, mid: 0xb65a22, high: 0x24264e, base: 0x04071c, heights: [1.1, 2.6, 9], away: 0.10, cloud: 0.7, k: 0.85 },
      environment: 0.30,
      pour: { color: 0xffb457, strength: 0.56 },
      lamps: { pour: [0xffbe6c, 4.2], pool: [0xffbf80, 1500], glow: [0xffb56a, 9], alcove: [0xff9a45, 38], desk: [0xffa04c, 9], cool: [0x5a6cc8, 0.035] },
      outside: { sun: [-0.797, 0.052, -0.601], key: [0xff9a68, 0.95], sky: [0x4a5aa8, 0.42], lamps: [0xff9440, 60], door: [0xffa040, 1.5] },
    },
    quay: {
      stage: { colors: { zenith: 0x10174a, mid: 0x393b74, horizon: 0x5a2a30, fog: 0x1c1b38 }, sunEl: 3, sunAz: 143, moon: [0.8, 0.4, 0.5], key: 0.8, keyColor: 0xff7a48, rim: 0.16, hemi: 0.5, hemiSky: 0x3a4a92, hemiGround: 0x120d14, env: 0.55, fog: [0.0011, 0.02], fogColor: 0x1a1a38, haze: 0.00035, lobe: 0.25 },
      dusk: { toward: [-0.72, -0.69], line: 0xff7a26, mid: 0xb0481e, high: 0x3a3068, base: 0x090e30, heights: [1.6, 4.2, 14], away: 0.10, cloud: 0.75, k: 1.0 },
      pour: { color: 0xffb045, strength: 1.05 }, thread: { color: 0xffb95e, strength: 0.24 }, halo: { color: 0xff9a48, strength: 0.15 },
      lamps: { door: [0xffa040, 2.6], row: [0xff9440, 34], lighthouse: [0xffa040, 260], bow: [0xffa04c, 3.6], hall: [0xff9a3c, 1] },
    },
  },
};
