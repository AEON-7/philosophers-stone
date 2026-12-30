// THE LIGHTS OF THE MUSIC HALL, in one table: sky, fog, the pour, the glow it gives back, the evening at the windows, the lamps.  A clock of the world can
// drive these later; nothing else in the folder holds a strength of light.  The hour is that of the previews: the last blue of the evening, gold within.
export const HOUR = {
  stage: { colors: { zenith: 0x080c28, mid: 0x1c2458, horizon: 0x4a4f92, fog: 0x141830 }, sunEl: 3, hemi: 0.05, hemiSky: 0x2a3a6a, hemiGround: 0x0c0a14, env: 0.4, fog: [0.0004, 0.0], fogColor: 0x120e1c, haze: 0, lobe: 0, moon: [-0.75, 0.5, -0.5] },
  own: 0.9, outside: 0.9,                                                                    // the hall's own reflections
  beam: { color: 0xffd6a0, strength: 0.44, mouth: 0.62 }, spot: [0xffd6a0, 20],             // the column of gold, and the light it throws on the player's floor
  glow: [0xffb878, 64], high: [0xffbe80, 26],                                  // what the lit floor gives back, and what the crown does
  moon: [0x86a4ff, 2.0], moonAt: [-60, 38, -34],                               // the evening through the western windows
  lamps: 0xffa04a, lamp: 0.9, foyer: [0xffb878, 11], vault: [0xffc890, 36], back: [0xffc890, 10], spill: [0xffb068, 7], sconce: [0xffa858, 4.2],
  strings: 0xffb347, sound: [1.0, 0.50, 0.12],
  sea: { low: 0x040814, high: 0x141c4c, far: 0x363c7c, glint: 0xb8c8ff, foam: 0xa8b8ec }, rockMoon: [0.9, 2.2],            // rockMoon: beside the moon itself, and where it is alone (low)
};
