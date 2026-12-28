// VoiceFaceProvider — pluggable "speak aloud with a moving face" interface (SCAFFOLD, v0.3).
// Nothing here produces sound yet; the chat panel feeds providers so a real one can drop in.
//
//   class MyProvider extends VoiceFaceProvider {
//     static id = 'viseme-kit';
//     async begin({ persona, portrait })      // a reply is starting (open TTS stream, warm model…)
//     text(delta)                             // assistant text as it streams (sentence-chunk → TTS)
//     async end({ content })                  // reply finished (flush last sentence)
//     cancel()                                // user pressed Stop / closed the panel
//     // emit via this.emit(name, data):
//     //   'audio'  {pcm: Int16Array, sampleRate}      → played through WebAudio + AnalyserNode
//     //   'face'   {visemes:[{t,id,w}]} | {blend:{jaw,mouthOpen,…}} | {frame: Blob|ImageBitmap}
//     //   'level'  {rms}                               → procedural avatar glow (cheapest face)
//     //   'state'  {speaking: bool}
//   }
// Server side: GET /api/voice/providers reports what is configured (voice, listener and face addresses, lipsync engine).

export class VoiceFaceProvider {
  static id = 'base';
  static label = 'abstract';
  constructor(opts = {}) { this.opts = opts; this.handlers = {}; }
  on(name, fn) { (this.handlers[name] ||= []).push(fn); return this; }
  emit(name, data) { for (const fn of this.handlers[name] || []) try { fn(data); } catch (e) { console.warn(e); } }
  async begin() {} text() {} async end() {} cancel() {}
}

// Text only (today): no audio; reports a speaking state so the avatar can glow.
export class NullProvider extends VoiceFaceProvider {
  static id = 'none'; static label = 'Text only';
  async begin() { this.emit('state', { speaking: true }); }
  async end() { this.emit('state', { speaking: false }); }
  cancel() { this.emit('state', { speaking: false }); }
}

// Planned providers (documented placeholders so the UI can list them truthfully).
export const PLANNED = [
  { id: 'analyser-glow', label: 'Voice + glowing face', detail: 'Qwen3-TTS stream → AnalyserNode RMS → avatar light-face & aura' },
  { id: 'viseme-kit', label: 'Portrait + viseme morphs', detail: 'realtime lipsync (sil/PP/aa/O/E… kits) on the portrait slot' },
  { id: 'neural', label: 'Neural talking head', detail: 'on another machine: image + TTS wav → lip-synced clip' },
];

const REGISTRY = new Map([[NullProvider.id, NullProvider]]);
export function registerProvider(cls) { REGISTRY.set(cls.id, cls); }
export function createProvider(id = 'none', opts) { const C = REGISTRY.get(id) || NullProvider; return new C(opts); }
