// THE LIGHT OF BOTH HALVES IN ONE TABLE.  Every strength and colour of sun, moon, sky, fog, dust and lamp stands here and nowhere else, so that the
// world's clock can drive them later (changing an intensity or a colour is free; adding or hiding a light is not).
export const NIGHT = {                                     // the river, the gate and the night hall: full moon, an hour before it sets
  key: 5.5, keyLow: 1.6, keyColor: 0xb4c8ff, hemi: 0.55, hemiSky: 0x4a68c8, hemiGround: 0x0c0e1c, env: 0.30,
  fog: [0.0016, 0.05], fogColor: 0x142650, haze: 0.0004,
  sky: { zenith: 0x02051a, mid: 0x0a1c50, low: 0x1c4478, glow: 0x3a5a90, fog: 0x1a3460, fogSun: 0x14284c, sunColor: 0xa8c0f0, sunK: 0.40, starLow: 0.03, starHigh: 0.20, galaxy: 0.6, galaxyNormal: [0.86, 0.36, 0.36], cloud: 0.9 },
  pour: 0.16, pourColor: 0x9ab8ff,
  gate: [0xff9a3c, 62], avenue: [0xff8c38, 11], boat: [0xff9a44, 3.0], walk: [0xff9a48, 2.4], dawn: [0xffa860, 26], jamb: [0x8fb2ff, 0.62],
  far: { lit: 0x5a78b8, shade: 0x0c1a3e, haze: 0x1b3868, gold: 0xc09a58, fill: 0x18264a, line: [0xffd9a0, 1.5] },
  bloom: { strength: 0.30, radius: 0.55, threshold: 0.86 },
};
export const SUNRISE = {                                   // the hall of columns, the sun court and the morning quay: the sun 4.2 degrees high, on the axis
  elevation: 4.2, key: 7.0, keyColor: 0xffa24e, blades: 9, bladesColor: 0xffbe70, hemi: 1.05, hemiSky: 0x4a5cb8, hemiGround: 0x1c0f08,
  colors: { zenith: 0x070b24, mid: 0x2a2a5a, horizon: 0xffa050, fog: 0x4a2c30 }, fog: [0.0011, 0.01], fogColor: 0x20162c, haze: 0.0004,
  sky: { zenith: 0x060a26, mid: 0x0c1c5a, low: 0x3c4a7c, glow: 0xd8661c, fog: 0x7a4a3c, fogSun: 0x7a3a10, sunColor: 0xffc078, sunK: 0.35, disc: 9, star: [-0.052, 0.185, -1], starLow: 0.05, starHigh: 0.20, galaxy: 0.7, cloud: 0.8 },
  air: { sun: [0xff9440, 0.0024], blade: [0xffb060, 7.5], density: 0.030 }, reflections: 0.5,
  dawn: [0xff9850, 1.0], stand: [0xff9038, 7], desk: [0xffa048, 2.6], shelf: [0xffa860, 1.7], corner: [0x7088e0, 26], bounce: [0xffa866, 34],
  far: { lit: 0xffa868, shade: 0x5a3458, haze: 0xc8785a, gold: 0xffb040, fill: 0xb890b8, line: [0xffe0a0, 2.6] },
  bloom: { strength: 0.30, radius: 0.55, threshold: 0.88 },
};
export const GOLD = {                                      // the white shore across the mist: the first gold hour, the sun nine degrees high behind whoever comes by boat; low down it is still blue
  sun: [0.33, 0.165, -0.93], key: 5.6, keyLow: 3.0, keyColor: 0xffb060, hemi: 0.72, hemiSky: 0x5a78d8, hemiGround: 0x3a2c30, env: 0.42,
  fog: [0.00062, 0.012], fogColor: 0x4a4a7c, haze: 0.0004,
  sky: { zenith: 0x070f38, mid: 0x1a3a86, low: 0x7a78a8, glow: 0xe88a4a, fog: 0x8a7aa0, fogSun: 0xb06a34, sunColor: 0xffc070, sunK: 0.55, disc: 7, starLow: 0.10, starHigh: 0.34, galaxy: 0.35, galaxyNormal: [0.86, 0.36, 0.36], cloud: 1.0 },
  far: { lit: 0xffc48a, shade: 0x40487c, haze: 0x8a7fa6, gold: 0xffb040, fill: 0x46548c, line: [0xffe2a8, 2.4] },
  edge: { from: 21, to: 5.5, soft: 9, seconds: 420 },      // how high above the ground the sun begins, when one comes and seven minutes later, and how soft its edge is
  beam: [0xffb352, 0.36], pool: [0xffb860, 5.2], door: [0x5a78ff, 5.0], lamp: [0xff9a48, 7.0], boat: [0xff9a48, 2.4], tip: [0xffc060, 3.0],
  bloom: { strength: 0.30, radius: 0.55, threshold: 0.88 },
};
