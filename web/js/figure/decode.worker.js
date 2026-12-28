// Her opaque pictures (JPEG, PNG without alpha), decoded to RGBA bytes off the page's thread (figure.js, bytesImages).
// Why: a picture handed to WebGL as an ImageBitmap was read back on the page's thread when first uploaded (35-40 ms a
// picture here, whatever its size); bytes go up in strips at the copy's own cost. Pictures with alpha stay ImageBitmaps
// (a canvas keeps colours premultiplied: the colour under transparent texels would be lost).
// in:  { id, bytes (ArrayBuffer), type, w, h (the size wanted), half (also the next level down) }
// out: { id, w, h, data (ArrayBuffer), hw, hh, halfData (ArrayBuffer | null) } or { id, error }
const OPTS = { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
async function rgba(blob, w, h) {
  const bm = await createImageBitmap(blob, { ...OPTS, resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
  try {
    const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true, alpha: false });
    g.drawImage(bm, 0, 0);
    return g.getImageData(0, 0, w, h).data.buffer;
  } finally { bm.close(); }
}
self.onmessage = async (e) => {
  const { id, bytes, type, w, h, half } = e.data;
  try {
    const blob = new Blob([bytes], { type });
    const data = await rgba(blob, w, h);
    const halfData = half ? await rgba(blob, w >> 1, h >> 1) : null;
    self.postMessage({ id, w, h, data, hw: w >> 1, hh: h >> 1, halfData }, [data, ...(halfData ? [halfData] : [])]);
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err) });
  }
};
