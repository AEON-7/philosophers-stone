// Only the re-encoded pixels and validated file bytes leave the composer. No URLs or storage.
const TOTAL = 4 * 1024 * 1024, TEXT = 64 * 1024, EDGE = 1600;
const images = ['image/jpeg', 'image/png', 'image/webp'];
const formats = 'Choose a JPEG, PNG, WebP, MP3, WAV, PDF or UTF-8 text file.';
const sounds = ['audio/wav', 'audio/mpeg'];
class InvalidFile extends Error {}

async function picture(file, type) {
  if (file.size > 32 * 1024 * 1024) throw new InvalidFile('Choose a source image under 32 MiB.');
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, EDGE / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, type, 0.86));
    if (!blob || !images.includes(blob.type)) throw new InvalidFile('The image could not be prepared.');
    return blob;
  } finally { bitmap.close(); }
}

const size = ({ data }) => data.length / 4 * 3 - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0);
const text = a => a.type === 'text/plain';
const sum = items => items.reduce((n, a) => n + size(a), 0);

/** Add the selection as a unit. Check the *sent* sizes before encoding; decode images one at a time. */
export async function prepareAttachments(files, current = []) {
  if (current.length + files.length > 4) throw new InvalidFile('Attach up to four files per message.');
  const result = [...current];
  try {
    for (const file of files) {
      const name = file.name.split(/[\\/]/).pop().replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 120) || 'file';
      if (!file.size) throw new InvalidFile('Choose a file that is not empty.');
      let blob = file, type = file.type;
      if (!type || type === 'application/octet-stream') {
        const ext = name.split('.').pop().toLowerCase();
        type = ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf', wav: 'audio/wav', mp3: 'audio/mpeg' })[ext];
      }
      if (type === 'audio/x-wav' || type === 'audio/wave') type = 'audio/wav';
      if (type === 'audio/mp3') type = 'audio/mpeg';
      if (images.includes(type)) {
        blob = await picture(file, type);
        type = blob.type;                           // browsers may fall back to PNG
      } else if (type !== 'application/pdf' && !sounds.includes(type)) {
        if (/^(image|audio|video)\//.test(type)) throw new InvalidFile(formats);
        if (sum(result.filter(text)) + file.size > TEXT) throw new InvalidFile('Text and code together must fit in 64 KiB.');
        type = 'text/plain';                        // code often has no MIME type, or an application/* type
      }
      if (sum(result) + blob.size > TOTAL) throw new InvalidFile('Attachments together must fit in 4 MiB.');
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (type === 'text/plain') {
        let s;
        try { s = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { throw new InvalidFile(formats); }
        if (/[\x00-\x08\x0e-\x1f\x7f]/.test(s)) throw new InvalidFile(formats);
      }
      if (type === 'application/pdf' && String.fromCharCode(...bytes.subarray(0, 5)) !== '%PDF-') throw new InvalidFile(formats);
      if (type === 'audio/wav' && (bytes.length < 44 || String.fromCharCode(...bytes.subarray(8, 12)) !== 'WAVE')) throw new InvalidFile(formats);
      if (type === 'audio/mpeg' && !(String.fromCharCode(...bytes.subarray(0, 3)) === 'ID3' || (bytes[0] === 255 && (bytes[1] & 224) === 224))) throw new InvalidFile(formats);
      let raw = '';
      for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
      result.push({ name, type, data: btoa(raw) });
    }
    return result;
  } catch (e) {
    if (e instanceof InvalidFile) throw e;
    throw new InvalidFile('Could not read that file. ' + formats);
  }
}

const suffix = { 'text/plain': 'txt', 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'audio/wav': 'wav', 'audio/mpeg': 'mp3' };

export function safeAttachment(item) {
  return !!item && Object.hasOwn(suffix, item.type) && typeof item.name === 'string' &&
    /^[^/\\\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]{1,255}$/.test(item.name) &&
    typeof item.data === 'string' && item.data.length % 4 === 0 && size(item) <= TOTAL && /^[a-zA-Z0-9+/]+={0,2}$/.test(item.data);
}

export function releaseAudio(el) {
  for (const audio of el.querySelectorAll('span.ch-file audio')) {
    audio.pause();
    URL.revokeObjectURL(audio.src);
  }
}

/** No external URLs or HTML. Downloads require a click, with a type-appropriate extension. */
export function attachmentList(items, remove) {
  const list = document.createElement('div'); list.className = 'ch-files';
  for (const item of items) {
    const chip = document.createElement('span'); chip.className = 'ch-file';
    if (images.includes(item.type)) {
      const img = document.createElement('img'); img.alt = ''; img.src = `data:${item.type};base64,${item.data}`; chip.append(img);
    }
    if (sounds.includes(item.type)) {
      const audio = document.createElement('audio'); audio.controls = true; audio.preload = 'none';
      const bytes = Uint8Array.from(atob(item.data), c => c.charCodeAt(0));
      audio.src = URL.createObjectURL(new Blob([bytes], { type: item.type }));
      chip.append(audio);
    }
    const label = document.createElement('bdi'); label.textContent = item.name; label.title = item.name; chip.append(label);
    if (remove) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = '×';
      b.setAttribute('aria-label', `Remove ${item.name}`); b.addEventListener('click', () => remove(item)); chip.append(b);
    } else {
      const link = document.createElement('a'), ext = suffix[item.type];
      link.textContent = 'Download'; link.href = `data:${item.type};base64,${item.data}`;
      link.download = item.name.toLowerCase().endsWith('.' + ext) ? item.name : item.name + '.' + ext;
      link.setAttribute('aria-label', `Download ${item.name}`); chip.append(link);
    }
    list.append(chip);
  }
  return list;
}
