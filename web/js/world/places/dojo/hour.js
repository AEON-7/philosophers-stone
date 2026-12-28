// THE HOUR of the Dojo, in one table: the sun is on the peak and nowhere else, the lanterns still burn.  Every strength of sun, sky,
// fog and lamp stands here, so that the world's clock can drive them later (each is a uniform or an intensity; no light is added).
import { THREE, HeightFog, setFogSun } from '../common.js';
import { dawnSky, V } from '../dojo-lib.js';

export const HOUR = {
  sun: [0.74, 0.135, 0.60], sunOnPeak: { color: 0xff8058, k: 3.3, sky: 0x32458c, skyK: 0.42 },
  sky: { zenith: 0x060a22, mid: 0x1c2a60, low: 0x55588c, glow: 0xd8785c, sun: [0.95, 0.0, -0.22], sunColor: 0xff9a78, sunK: 0.35, fog: 0x2c3862, star: [0.10, 0.52, -0.86], starLow: 0.12, starHigh: 0.36, galaxy: 0.32, galaxyNormal: [0.75, 0.42, 0.5], cloud: 0.55 },
  env: 0.55, fog: { color: 0x2c3862, density: 0.0022, falloff: 0.03 }, lobe: { toward: [0.93, 0, -0.36], color: 0xb0604c, k: 0.18, haze: 0.00012 },
  hemi: { sky: 0x33447e, ground: 0x0a0a14, k: 0.42 }, moon: { color: 0x9db4ff, k: 0.75, at: [-70, 62, -14] }, east: { color: 0xff9a88, k: 0.16, at: [90, 22, -30] },
  lamps: { lanterns: 1, hall: 1, range: 1 },      // all fire in the place: 0 by day, 1 at night
  look: { toneMapping: 'agx', exposure: 1.0, bloom: { strength: 0.26, radius: 0.45, threshold: 0.88 }, grade: { contrast: 1.07, saturation: 1.04, vignette: 0.30, grain: 0.02, shadows: [-0.004, 0, 0.018], highlights: [0.015, 0.006, -0.01] } },
};

/** Sky, fog and the three lights; `lamps` is the uniform every lamp in the place multiplies by (lanterns, hall, range). */
export function raiseHour(engine, M, { half = 52, at = [4, 0, -4], east: eastK = 1 } = {}) {
  const H = HOUR, scene = new THREE.Scene(), sky = dawnSky(engine, M, H.sky); scene.add(sky.object); sky.object.renderOrder = 6; scene.environment = sky.env; scene.environmentIntensity = H.env;
  setFogSun(V(...H.lobe.toward), new THREE.Color(H.lobe.color).multiplyScalar(H.lobe.k), 0, H.lobe.haze); scene.fog = new HeightFog(new THREE.Color(H.fog.color), H.fog.density, H.fog.falloff);
  const hemi = new THREE.HemisphereLight(H.hemi.sky, H.hemi.ground, H.hemi.k), moon = new THREE.DirectionalLight(H.moon.color, H.moon.k), east = new THREE.DirectionalLight(H.east.color, H.east.k * eastK);
  moon.position.set(...H.moon.at); moon.target.position.set(...at); east.position.set(...H.east.at); const lights = [hemi, moon, moon.target, east]; scene.add(...lights);
  if (engine.tier.shadows > 0) { moon.castShadow = true; moon.shadow.mapSize.setScalar(engine.tier.shadows); const c = moon.shadow.camera; c.left = c.bottom = -half; c.right = c.top = half; c.near = 5; c.far = 190; moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.05; }
  const lamps = { value: new THREE.Vector3(H.lamps.lanterns, H.lamps.hall, H.lamps.range) }, still = lamps.value.clone();
  return { scene, sky, lights, lamps,
    update(t, camera) { sky.update(t, camera); const f = 1 + 0.035 * Math.sin(t * 5.3) * Math.sin(t * 1.7 + 1) + 0.02 * Math.sin(t * 9.1); lamps.value.set(still.x * f, still.y * (1 + 0.012 * Math.sin(t * 2.3)), still.z * (2 - f)); } };
}

/** What lies behind everything else is drawn last, so that no hidden ground, mountain or sky is ever shaded.  The picture is the same. */
const LAST = { road: 1, 'hall-floor': 1, gravel: 2, lane: 2, 'road-bed': 3, 'ground-north': 4, 'ground-south': 4, peak: 5 };
export function nearFirst(scene) { scene.traverse(o => { if (o.name in LAST) o.renderOrder = LAST[o.name]; }); }
