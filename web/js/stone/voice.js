// THE VOICES: switch speaking and listening on or off, see what they take of the graphics card, say where they run, and give every persona a voice of its own
// (described, taken from a recording, or one that the server knows by name).  The answers go to settings.toml [voice] and data/voices/<id>/ (docs/VOICE.md).
import { h, ask, sheet, button, label, during } from './ui.js';
import { finder, keyHelp, meant, programs } from './find.js';
import { toWav, base64, fromBase64 } from './wav.js';

const gb = mb => (mb / 1024).toFixed(1).replace(/\.0$/, '') + ' GB';
const SAY = 'Good evening. I have been thinking about what you said, and I believe there is more to it than either of us saw at first.';
const KIND = { designed: 'made from a description', cloned: 'from a recording', archive: 'AI voice based on the 1943 recording', named: 'a voice of that server', described: 'described, but not made yet' };

/** The voice page: the whole content of a form.  -> { el, save() } ; `s` is the sheet that says what went wrong. */
export function voices(s, state) {
  const on = { speak: state.speak, listen: state.listen }; let away = !!(state.speak_url || state.listen_url || state.design_url), timer = 0;
  const part = (id, title, text) => {
    const box = h('input', { type: 'checkbox', checked: on[id], onchange: e => { on[id] = e.target.checked; draw(); } }), need = h('b', { class: 'st-need' }), line = h('small', { class: 'st-check-line' });
    return { box, need, line, el: h('label', { class: 'st-part' }, box, h('span', {}, h('b', { text: title }), h('span', { text }), line), need) };
  };
  const speak = part('speak', 'They speak', 'Your personas say their answers aloud, each in a voice of their own.'), listen = part('listen', 'You speak', 'A microphone stands in the talk: hold it, or let it listen.');
  const bar = h('div', { class: 'st-bar', role: 'img' }), sum = h('p', { class: 'st-sum' });
  const where = (value, title, text) => h('label', { class: 'st-card' }, h('input', { type: 'radio', name: 'where', value, checked: away === (value === 'away'), onchange: () => { away = value === 'away'; draw(); } }), h('b', { text: title }), h('span', { text }));
  const field = (k, more) => h('input', { class: 'field plain', value: state[k] || '', autocomplete: 'off', spellcheck: 'false', ...more });
  const f = { speak_url: field('speak_url', { inputmode: 'url', placeholder: 'http://other-computer:24785/v1' }), listen_url: field('listen_url', { inputmode: 'url', placeholder: 'the same' }), design_url: field('design_url', { inputmode: 'url', placeholder: 'the same as for speaking' }), speak_model: field('speak_model', { placeholder: 'auto: the first that can do it' }), listen_model: field('listen_model', { placeholder: 'auto: the first that can do it' }) };
  const key = h('input', { class: 'field plain', type: 'password', autocomplete: 'off', placeholder: state.has_key ? 'kept; write a new one to change it' : 'if it asks for one' });
  const lang = h('select', { class: 'field plain' }, h('option', { value: '', text: 'They find out by themselves' }), state.languages.map(x => h('option', { value: x, text: x, selected: x === state.language })));
  const start = h('div', { class: 'st-start' }), code = h('code', { text: state.start });
  start.append(h('p', {}, 'The voices run in a container of their own beside your world. They need an NVIDIA card. Start them once with'), h('div', { class: 'st-code' }, code, button('Copy', async e => { try { await navigator.clipboard.writeText(state.start); e.target.textContent = 'Copied'; } catch (x) { getSelection().selectAllChildren(code); } }, 'quiet')), h('p', { class: 'st-mist', text: 'The first time it fetches the program and then each model as it is needed: about 8 GB for all three models.' }));
  const help = keyHelp(); let all = [];
  const search = finder('voice', (v, part) => {
    if (v.who === 'stone' && v.here) { away = false; el.querySelector('[name=where][value=here]').checked = true; on[part] = true; (part === 'speak' ? speak : listen).box.checked = true; draw(); return s.say('That is the voice stack beside your world.'); }
    f[part + '_url'].value = v.base_url; f[part + '_model'].value = 'auto'; on[part] = true; (part === 'speak' ? speak : listen).box.checked = true;      // "auto": the first one there that can do it
    const m = all.find(x => x.id === v.who) || meant(all, v.base_url); help.show(v.key && m ? m : null, true); draw(); if (v.key) key.focus();
  }, { inside: state.inside });
  programs().then(d => { all = d.voices; }).catch(() => { /* only the help is missing */ });
  const other = h('div', { class: 'st-other' }, h('p', { class: 'st-mist' }, 'Either our voice stack on a computer with a larger card (', h('code', { text: 'voice/compose.yaml' }), '), or any server that speaks like OpenAI’s audio interface. To design and to copy voices it has to understand samples and descriptions, as vLLM-Omni does.'),
    search.el, label('Address for speaking', f.speak_url), label('Address for listening', f.listen_url), label('Key', key, 'Kept in a file only you can read, and sent to these addresses only.'), help.el,
    h('details', {}, h('summary', { text: 'More, if that server needs it' }), h('div', { class: 'st-form' }, label('Address of the voice designer', f.design_url), label('Model for speaking', f.speak_model), label('Model for listening', f.listen_model))));
  const people = h('ul', { class: 'st-voices' }), whose = h('fieldset', {}, h('legend', { text: 'Whose voice is whose' }), people);
  const el = h('div', { class: 'st-form' }, h('p', { class: 'st-lede', text: 'Your world can have a voice. Both parts are optional, each takes memory of a graphics card only while it is switched on, and you can change your mind at any time.' }),
    speak.el, listen.el, h('div', {}, bar, sum), h('fieldset', {}, h('legend', { text: 'Where do they run?' }), h('div', { class: 'st-cards' }, where('here', 'Beside your world', 'On this computer, with its graphics card.'), where('away', 'Somewhere else', 'Another computer of yours, or a voice server you already have.')), start, other), label('The language you speak', lang), whose);

  function draw() {
    const P = state.parts, c = state.card, same = !away || (P.speak.ours && !P.speak.beside), size = id => P[id].mb || P[id].about_mb, need = (on.speak ? size('speak') : 0) + (on.listen ? size('listen') : 0);
    for (const [id, x] of [['speak', speak], ['listen', listen]]) {
      const p = P[id]; x.need.textContent = (p.mb ? '' : 'about ') + gb(size(id));
      const asked = state[id] && on[id] && away === !p.beside;                        // what is said here is what the server said to what is saved
      x.line.className = 'st-check-line' + (asked && p.ok ? ' good' : ''); x.line.textContent = !asked ? '' : p.state === 'waking' ? 'It is waking up. The first time its model is fetched, and that takes a while.' : p.ok ? (p.state === 'awake' ? 'It is awake.' : 'It answers.') : p.words;
    }
    start.hidden = away || (P.speak.ok && P.speak.beside && P.speak.ours); other.hidden = !away;
    // the card: what others use, what is switched on here, what is free
    const awake = c && state.card_from === 'stack' ? Object.values(P).reduce((n, p) => n + (p.state === 'awake' ? size_(p) : 0), 0) : 0;
    bar.hidden = !c || !same; bar.replaceChildren();
    if (c && same) {
      const others = Math.max(0, c.total_mb - c.free_mb - awake), left = c.total_mb - others - need, seg = (n, k) => { const i = h('i', { class: k }); i.style.flexGrow = Math.max(0, n); return i; };
      bar.append(seg(others, 'others'), seg(on.speak ? size('speak') : 0, 'speak'), seg(on.listen ? size('listen') : 0, 'listen'), seg(Math.max(0, left), 'free'));
      bar.classList.toggle('over', left < 0); const words = `${c.name}, ${gb(c.total_mb)}: other programs use ${gb(others)}. ` + (!need ? `${gb(c.total_mb - others)} are free.` : left < 0 ? `The voices need ${gb(need)}, and ${gb(c.total_mb - others)} are free. That is not enough: switch one part off, or let them run somewhere else.` : `The voices take ${gb(need)}, and ${gb(left)} stay free.`);
      bar.setAttribute('aria-label', words); sum.textContent = words; sum.classList.toggle('bad', left < 0);
    } else { sum.classList.remove('bad'); sum.textContent = !need ? 'Nothing is switched on, so nothing is needed.' : away ? 'Our own voice stack would take ' + gb(need) + ' of the graphics card there. How much another server takes is up to that server.' : `Together ${gb(need)} of the graphics card. How much is free shows here once the voices are started.`; }
    const room = c && same ? c.free_mb + awake : Infinity;
    if (on.speak) sum.append(` Designing a new voice takes about ${gb(P.design.about_mb)} for a moment` + (room < P.design.about_mb ? ', more than this card can give now: bring a recording instead, or let the designer run somewhere else.' : '; the other parts make room for it.'));
    whose.hidden = !state.speak;
    people.replaceChildren(...state.personas.map(p => h('li', {}, h('b', { text: p.name }), h('span', { text: p.kind ? KIND[p.kind] : 'no voice yet' }), button(p.kind && p.kind !== 'described' ? 'Change' : 'Give a voice', () => shape(p, state).then(n => { if (n) { state = n; draw(); } }), 'quiet'))));
  }
  const size_ = p => p.mb || p.about_mb;
  const again = () => { clearTimeout(timer); if (!el.isConnected) return; timer = setTimeout(async () => { try { state = { ...await ask('/x/voice') }; draw(); } catch (e) { /* the next time */ } again(); }, Object.values(state.parts).some(p => p.state === 'waking') ? 3000 : 12000); };
  draw(); setTimeout(again, 500);
  return { el, get state() { return state; }, async save() {
    if (away && (on.speak || on.listen) && !f.speak_url.value.trim() && !f.listen_url.value.trim()) throw new Error('Where do they run? Write an address, or choose “Beside your world”.');
    const v = k => away ? f[k].value.trim() : '';
    state = await ask('/x/voice', { ...on, speak_url: v('speak_url') || v('listen_url'), listen_url: v('listen_url') || v('speak_url'), design_url: v('design_url'), speak_model: v('speak_model'), listen_model: v('listen_model'), key: away ? key.value : '', language: lang.value });
    key.value = ''; draw(); again(); return state;
  } };
}

/** One persona's voice.  Resolves with the new state when it was changed, otherwise with null. */
export function shape(p, state) {
  return new Promise(done => {
    let result = null, heard = null, rec = null, take = null; const urls = [];
    const s = sheet('The voice of ' + p.name, { onclose: () => { if (rec) try { rec.stop(); } catch (e) { /* it has ended */ } urls.forEach(URL.revokeObjectURL); done(result); } });
    const play = blob => { const u = URL.createObjectURL(blob); urls.push(u); return h('audio', { controls: true, src: u, class: 'st-audio' }); };
    const keep = (btn, body) => during(s, btn, async () => { result = await ask(`/x/voice/${p.id}/keep`, body); s.close(); });
    const area = (v, more) => { const t = h('textarea', { class: 'field plain', maxlength: 1000, ...more }); t.value = v || ''; return t; };

    // a description
    const words = area(p.kind === 'cloned' ? '' : p.words, { rows: 3, placeholder: 'A woman of about sixty, low and warm, unhurried, with a smile you can hear.' }), say = area(p.kind === 'designed' ? p.text : SAY, { rows: 3, maxlength: 400 }), trial = h('div', { class: 'st-trial' });
    const makeIt = button('Let me hear it', () => { s.say(''); trial.replaceChildren(h('p', { class: 'st-mist', text: 'The voice is being made. The first time, its model has to be fetched: that can take several minutes.' }));
      during(s, makeIt, async () => { try { heard = await ask(`/x/voice/${p.id}/design`, { words: words.value, text: say.value }); } catch (e) { trial.replaceChildren(); throw e; }
        const ok = h('button', { type: 'button', class: 'btn primary', text: 'Keep this voice', onclick: () => keep(ok, { kind: 'designed', ...heard }) }), a = play(fromBase64(heard.wav)); trial.replaceChildren(a, h('div', { class: 'st-nav' }, h('span', { class: 'grow' }), ok)); a.play().catch(() => {}); }).then(() => { if (heard) makeIt.textContent = 'Try once more'; }); }, 'primary');
    const describe = h('div', { class: 'st-form' }, label('How do they sound?', words, 'Age, high or low, pace, mood, an accent. Not the name of a real person.'), label('What they say in the trial', say, 'In the language they will speak. About ten seconds are best: this becomes the sample their voice is taken from.'), h('div', { class: 'st-nav' }, h('span', { class: 'grow' }), makeIt), trial);

    // a recording
    const sample = h('div', { class: 'st-trial' }), said = area('', { rows: 3, placeholder: 'Word for word' }), whose = h('select', { class: 'field plain' }, h('option', { value: '', text: 'Please choose' }), h('option', { value: 'myself', text: 'It is my own voice' }), h('option', { value: 'with-permission', text: 'Somebody who agreed to this' }));
    const got = async blob => { s.say(''); try { take = await toWav(blob, 24000, 30); } catch (e) { return s.say('This recording could not be read. Try a WAV, MP3 or M4A file.', true); } sample.replaceChildren(play(take)); };
    const mic = button('Record now', async () => {
      if (rec) return rec.stop();
      try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }), bits = []; rec = new MediaRecorder(st); const t = setTimeout(() => rec && rec.stop(), 30000);
        rec.ondataavailable = e => bits.push(e.data); rec.onstop = () => { clearTimeout(t); st.getTracks().forEach(x => x.stop()); const type = rec.mimeType; rec = null; mic.textContent = 'Record again'; got(new Blob(bits, { type })); }; rec.start(); mic.textContent = 'Stop'; s.say('Speak for about ten seconds, in a quiet room.');
      } catch (e) { rec = null; s.say('The microphone could not be opened. You can choose a file instead.', true); }
    });
    const write = button('Write it down for me', () => during(s, write, async () => { if (!take) throw new Error('Record something first, or choose a file.'); const r = await fetch(`/api/voice/${p.id}/listen`, { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: await toWav(take, 16000, 30) }), d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Nothing was heard.'); said.value = d.text; }), 'quiet');
    const keepTake = h('button', { type: 'button', class: 'btn primary', text: 'Keep this voice', onclick: () => during(s, keepTake, async () => { if (!take) throw new Error('Record something first, or choose a file.'); if (!whose.value) throw new Error('Whose voice is it? Only your own, or the voice of somebody who agreed to this.'); result = await ask(`/x/voice/${p.id}/keep`, { kind: 'cloned', wav: await base64(take), text: said.value, said: whose.value }); s.close(); }) });
    const copy = h('div', { class: 'st-form' }, h('p', { class: 'st-mist', text: 'Ten seconds of clear speech are enough. The recording stays in your world and goes only to the voice server you chose.' }), h('div', { class: 'st-row' }, mic, h('label', { class: 'st-pickfile' }, h('span', { text: 'or a file' }), h('input', { type: 'file', accept: 'audio/*', onchange: e => e.target.files[0] && got(e.target.files[0]) }))), sample,
      label('What is said in it', said, 'With the words the voice comes closer. It works without them.'), state.listen && state.parts.listen.ok && h('div', { class: 'st-nav' }, h('span', { class: 'grow' }), write), label('Whose voice is it?', whose), h('div', { class: 'st-nav' }, h('span', { class: 'grow' }), keepTake));

    // a name
    const name = h('input', { class: 'field plain', value: p.name_there || '', autocomplete: 'off', spellcheck: 'false' }), keepName = h('button', { type: 'button', class: 'btn primary', text: 'Keep this voice', onclick: () => keep(keepName, { kind: 'named', name_there: name.value }) });
    const known = h('div', { class: 'st-form' }, h('p', { class: 'st-mist', text: 'For servers that have voices of their own. Our voice stack has none: there you describe a voice, or bring a recording.' }), label('What is it called there?', name), h('div', { class: 'st-nav' }, h('span', { class: 'grow' }), keepName));

    const pages = [['Describe it', describe], ['From a recording', copy], ...(state.parts.speak.ours ? [] : [['By its name', known]])], tabs = h('div', { class: 'st-tabs', role: 'tablist' });
    if (p.archive) {
      const a = p.archive, link = (text, href) => h('a', { href, text, target: '_blank', rel: 'noopener noreferrer' });
      const use = button(p.kind === 'described' ? 'Use the 1943 recording' : 'Replace with the 1943 recording', () => during(s, use, async () => {
        use.textContent = 'Preparing the recording…';
        result = await ask(`/x/voice/${p.id}/keep`, { kind: 'archive', source: a.source });
        s.close();
      }), 'primary');
      pages.push(['1943 recording', h('div', { class: 'st-form' },
        h('p', { class: 'st-mist' }, link(a.title, a.source), ' by ', a.author, '. Source and excerpt: ', link(a.licence, a.licence_url), '. ', a.changes),
        h('p', { text: 'Replies are AI-generated interpretations, not historical statements or endorsements.' }),
        p.kind !== 'archive' && h('p', { class: 'st-mist', text: 'Download from Wikimedia Commons using FFmpeg on the world server. Only the 14.9-second excerpt is saved in your world. It goes to your chosen voice server with each spoken reply.' }),
        p.kind !== 'archive' && use)]);
    }
    const show = i => { s.say(''); pages.forEach(([, el], k) => { el.hidden = k !== i; tabs.children[k].setAttribute('aria-selected', k === i); tabs.children[k].classList.toggle('on', k === i); }); };
    pages.forEach(([t], i) => tabs.append(h('button', { type: 'button', role: 'tab', text: t, onclick: () => show(i) })));
    if (['designed', 'cloned', 'archive'].includes(p.kind)) s.body.append(h('div', { class: 'st-now' }, h('span', { text: 'Now: ' + KIND[p.kind] }), h('audio', { controls: true, preload: 'none', src: `/x/voice/${p.id}/sample?${Date.now()}`, class: 'st-audio' })));
    s.body.append(tabs, ...pages.map(x => x[1]));
    if (p.kind && p.kind !== 'described') { const no = button('Take this voice away', () => during(s, no, async () => { result = await ask(`/x/voice/${p.id}/forget`, {}); s.close(); }), 'quiet'); s.body.append(h('div', { class: 'st-nav' }, no)); }
    const initial = p.archive && ['described', 'archive'].includes(p.kind) ? pages.length - 1 : p.kind === 'cloned' ? 1 : p.kind === 'named' && !state.parts.speak.ours ? 2 : 0;
    show(initial); if (!words.closest('[hidden]')) words.focus({ preventScroll: true });
  });
}
