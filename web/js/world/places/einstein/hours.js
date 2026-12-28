// THE HOURS OF EINSTEIN'S COUNTRY, in one table: sun, sky, lights and lamps of both halves, and the time on every clock.  A clock of the world can
// drive these later; no other file of the folder holds a strength of light.  Today the evening is held where the pictures were taken.
export const TIME = 17.7;                                                         // eighteen minutes to six: the dial of the tower and the tall clock in the room both read this
export const HOURS = {
  square: {
    sun: [-0.90, 0.105, 0.40], sky: { zenith: 0x040820, mid: 0x14205c, low: 0x5a5096, glow: 0xff8a6a, fog: 0x34407c, sunColor: 0xffb080, sunK: 0.4, starLow: 0.02, starHigh: 0.20, cloud: 0.4, belt: 0.4 }, river: 1.0,
    hemi: 1.5, hemiSky: 0x4a5aa8, hemiGround: 0x1a1018, fog: [0.00006, 0.0], fogColor: 0x2c3a78, peaks: 4.2, lake: 0.34, env: 0.9,
    west: [0x9a8ce0, 2.5], spot: [0xffc078, 26], beam: [0xffc078, 0.38], arm: 9.0, arches: 7.0,
  },
  room: {
    sun: [-0.95, 0.160, 0.10], sky: { zenith: 0x050920, mid: 0x16215a, low: 0x5e5596, glow: 0xff9a6a, fog: 0x4a5690, sunColor: 0xffb080, sunK: 0.6, starLow: 0.02, starHigh: 0.20, galaxy: 0.9, galaxyNormal: [0.75, 0.42, 0.50], cloud: 0.55, belt: 0.5 },
    hemi: 0.45, hemiSky: 0x4a60b0, hemiGround: 0x1a0f08, fog: [0.00005, 0.0], fogColor: 0x2c3a78, peaks: 4.6, lake: 0.8, mist: 0.55, env: 0.9, exposure: 1.28,
    ray: [0xffa85c, 20], dust: [0xffa850, 0.42], stove: 1.5, cool: 1.0,
  },
};
/** Angles of the hour hand and the minute hand, clockwise from the top. */
export const hands = (t = TIME) => [(t % 12) / 12 * Math.PI * 2, (t % 1) * Math.PI * 2];
