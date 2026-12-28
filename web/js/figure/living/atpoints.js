// atpoints.js: light worked out at a mesh's points instead of at every pixel. For hair: a ribbon is one or two pixels wide and many lie over each other, so the same light
// was worked out again and again for pixels that are hidden a moment later. Takes a finished standard or physical material, with all patches it already has, and moves the
// whole of its fragment program into the vertex program; the fragment program that is left hands the colour through (tone, fog and later patches of the game stay there).
// material.userData.after = { pars, main }: a few cheap lines for every pixel after the light (gl_FragColor is the lit colour): what is finer than the points.
//   lightAtPoints(THREE, material)      after every other patch that belongs to the light, before the first frame
const LATE = /^(tonemapping|colorspace|fog|premultiplied_alpha|dithering|clipping_planes|logdepthbuf)_fragment$/, LATE_PARS = /^(dithering|fog|logdepthbuf|clipping_planes)_pars_fragment$/;
export function lightAtPoints(THREE, m) {
  if (m.userData.atPoints) return m; m.userData.atPoints = true; const was = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m), C = THREE.ShaderChunk;
  const open = (t, seen, skip) => t.replace(/^[ \t]*#include +<([\w\d./]+)>/gm, (_, n) => { if (skip && (skip.has(n) || LATE.test(n) || LATE_PARS.test(n))) return ''; seen.add(n); if (C[n] === undefined) throw new Error('at points: no chunk ' + n); return open(C[n], seen, skip); });
  m.onBeforeCompile = function (s, r) {
    if (was) was.call(this, s, r); const seen = new Set(); let v = open(s.vertexShader, seen), f = open(s.fragmentShader, new Set(), seen);
    const DECL = /(?<=^|[;\n{}]\s*)(uniform|varying)(\s+(?:(?:highp|mediump|lowp)\s+)?\w+\s+)([^;{]+);/g, have = new Set(), bare = (q) => q.trim().replace(/\s*\[.*/, ''); for (const d of v.slice(0, v.indexOf('void main()')).matchAll(DECL)) d[3].split(',').forEach(q => have.add(bare(q)));
    f = f.replace(DECL, (_, k, t, n) => { const left = n.split(',').filter(q => !have.has(bare(q)) && have.add(bare(q))); return left.length ? k + t + left.join(',') + ';' : ''; });
    f = f.replace(/struct\s+(\w+)\s*\{[^}]*\}\s*;/g, (q, n) => new RegExp('struct\\s+' + n + '\\b').test(v) ? '' : q);
    f = f.replace(/\bdFd[xy]\s*\(\s*(\w+)\s*\)/g, '( $1 * 0. )').replace(/\bfwidth\s*\(\s*(\w+)\s*\)/g, '( $1 * 0. )').replace(/\bgl_FrontFacing\b/g, 'true').replace(/\bgl_FragCoord\b/g, 'vec4(0.)').replace(/\bgl_FragColor\b/g, 'apColour').replace(/\bdiscard\b/g, 'return').replace(/\bvoid\s+main\s*\(\s*\)/, 'void apLight()');
    const h = s.envMapCubeUVHeight, mip = h ? Math.log2(h) - 2 : 0, env = h ? `#define ENVMAP_TYPE_CUBE_UV\n#define CUBEUV_TEXEL_WIDTH ${(1 / (3 * Math.max(2 ** mip, 112))).toPrecision(12)}\n#define CUBEUV_TEXEL_HEIGHT ${(1 / h).toPrecision(12)}\n#define CUBEUV_MAX_MIP ${mip.toFixed(1)}\n` : '';
    const at = v.lastIndexOf('}'); s.vertexShader = '#ifndef texture2DGradEXT\n#define texture2DGradEXT textureGrad\n#define texture2DLodEXT textureLod\n#endif\n' + env + 'varying vec3 vLit; vec4 apColour;\n' + v.slice(0, v.indexOf('void main()')) + f + '\n' + v.slice(v.indexOf('void main()'), at) + '\napLight(); vLit = apColour.rgb;\n}';
    const X = m.userData.after || { pars: '', main: '' }; s.fragmentShader = `varying vec3 vLit;\n${X.pars}\n#include <common>\n#include <dithering_pars_fragment>\n#include <fog_pars_fragment>\n#include <logdepthbuf_pars_fragment>\n#include <clipping_planes_pars_fragment>\nvoid main() {\n#include <clipping_planes_fragment>\n#include <logdepthbuf_fragment>\ngl_FragColor = vec4( vLit, 1. );\n${X.main}\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n#include <dithering_fragment>\n}`;
  };
  m.customProgramCacheKey = () => key() + '|at-points1'; m.needsUpdate = true; return m;
}
