// THE STRINGS OF THE HALL UNDER THE HANDS: the sound he loves, not touched.  The same pluck(), the same room and the same compressor as musichall/sound.js has for feet and clicks; only the way
// there is quicker (desk.js), a note starts 3 ms after the key instead of 10, and two keys struck together both sound (for feet a second note within 28 ms is dropped).
// They ring by themselves: letting go does not cut them, the pedal changes nothing.  FULL: at the world's volume of 0.6 it is as loud, and as much compressed, as it always was.
import { pluck, room } from '../world/places/musichall/sound.js';
const MOST = 22, FULL = 0.6;
export function stringsOn(ac, out) {
  const bus = ac.createGain(), comp = ac.createDynamicsCompressor(), wet = ac.createGain(), conv = room(ac), end = ac.createGain(); bus.gain.value = FULL; comp.threshold.value = -20; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.3; wet.gain.value = 0.55; end.gain.value = 1 / FULL;
  bus.connect(comp); bus.connect(conv); conv.connect(wet); wet.connect(comp); comp.connect(end); end.connect(out); let voices = [];
  return {
    /** Sound a note; returns the time (of the context) at which it starts. */
    play(midi, level, at = ac.currentTime + 0.003) { voices = voices.filter(v => v > at); if (voices.length >= MOST) voices.shift(); voices.push(pluck(ac, bus, midi, at, level * (1 - 0.5 * voices.length / MOST))); return at; },
    close() { for (const n of [bus, comp, wet, conv, end]) n.disconnect(); },
  };
}
