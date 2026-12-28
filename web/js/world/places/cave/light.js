// THE LIGHT OF BOTH HALVES IN ONE TABLE: sun, sky, fog, fire, ray, lamps.  The world's clock can drive these numbers later; changing a strength or a
// colour is free, adding or hiding a light is not.
export const FIRELIGHT = {                                  // the hall: no hour of the day reaches it, only the fire and one cold ray
  hemi: [0x4a64c8, 0x1a1626, 0.95], fog: [0x140b08, 0.0035, 0.04], fogFire: [0xff7a30, 0.012],
  fire: [0xffa258, 310], wide: [0xff8a44, 70], hearth: [0xff6a20, 24], cold: [0x8fb6ff, 14], edge: [0x7a9cff, 1.5], chill: [0x7fa8ff, 22], high: [0x6f9cff, 34],
  dustFire: [0xff8a3c, 0.55], dustCold: [0x86b0ff, 3.4], flicker: 0.07, given: 215,
  // [place, colour, strength, reach]: the fire's light given back by the walls, and the night's by the wet rock
  fill: [[[9.4, 5.6, 17.0], 0xff8a44, 68, 14], [[-9.4, 5.6, 17.0], 0xff8a44, 68, 14], [[10.6, 8.4, 28.5], 0xff7a34, 24, 10], [[-10.6, 8.4, 28.5], 0xff7a34, 24, 10], [[0, 8.0, 36.6], 0xffa060, 30, 13], [[-16.6, 5.4, 6.5], 0x8a94ee, 70, 14], [[18.4, 2.0, -6.8], 0x8ea2ff, 30, 11], [[-20.6, 8.6, -4.9], 0x6a92ff, 9, 8]],
  front: [[0, 3.4, -9.5], [520, 248, 106]],
  bloom: { strength: 0.26, radius: 0.5, threshold: 0.88 },
};
export const DAWN = {                                       // the mouth and the terrace: the sun's first edge, stars still out
  sun: [-0.232, 0.044, -1], key: [-0.86, 0.24, -0.30], keyLight: [0xffa050, 5.0], hemi: [0x4c6ad0, 0x1c1a30, 0.85], env: 0.17, dim: [0x7c90e0, 30], pour: [0xffb878, 8], bowl: [0xff9040, 16], cliff: [0.62, 0.34, 0.24], west: [0.26, 0.30, 0.62], within: [[34, 17, 7.5], [95, 52, 32]],
  fog: [0x3a4a7c, 0.0005, 0.02], fogSun: [0xffa060, 0.30],
  sky: { zenith: 0x020620, mid: 0x062a54, low: 0x2a6f86, glow: 0xb8682a, sunColor: 0xffc27a, sunK: 1.0, disc: 9, fog: 0x34587c, fogSun: 0xa06038, star: [0.13, 0.42, -1], starLow: 0.05, starHigh: 0.24, galaxy: 1.5, galaxyNormal: [0.80, -0.42, 0.42], cloud: 0.9 },
  bloom: { strength: 0.30, radius: 0.55, threshold: 0.88 },
};
export const grade = { contrast: 1.07, saturation: 1.03, vignette: 0.31, grain: 0.02, shadows: [-0.004, 0, 0.018], highlights: [0.015, 0.006, -0.01] };
