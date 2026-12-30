// Two offerings, one editable thought. Only the normal stone sheet can keep or melt anything.
import { h, ask, sheet, button, label, during } from './ui.js';
import { folk, keep, who } from './keep.js';

function offering(title, stones, people, initial) {
  const field = h('textarea', { class: 'field plain', rows: 4, maxlength: 2000, placeholder: 'An idea or a question…' });
  const pick = h('select', { class: 'field plain' }, h('option', { value: '', text: 'Write a thought' }),
    stones.map(x => h('option', { value: String(x.id), text: `${who(people, x.persona)} · ${x.claim.slice(0, 72)}` })));
  const selected = () => stones.find(x => String(x.id) === pick.value);
  let draft = '';
  function change() {
    if (!field.readOnly) draft = field.value;
    const stone = selected();
    field.readOnly = !!stone;
    field.value = stone ? stone.claim : draft;
  }
  if (initial) { pick.value = String(initial.id); change(); }
  pick.addEventListener('change', change);
  return {
    el: h('fieldset', { class: 'st-agent' }, h('legend', { text: title }), stones.length > 0 && label('Source', pick), label('Offering', field)),
    read: () => selected() || { claim: field.value.trim() },
  };
}

export async function union(ctx, chosen = [], chamber) {
  let reviewing = false;
  const s = sheet('Hieros Gamos · Divine union of ideas', { wide: true, onclose: () => {
    if (!reviewing) chamber?.light();
  } });
  chamber?.light({ step: 'give', sun: 1, moon: 1, one: 0, dawn: 0 });
  s.say('Gathering your stones…');
  try {
    const [people, { stones }] = await Promise.all([folk(ctx), ask('/x/stones')]);
    if (!s.el.open) return;
    if (!people.length) throw new Error('Choose a companion in Your world → Somebody first.');
    const pair = ['I · First offering', 'II · Second offering'].map((t, i) => offering(t, stones, people, chosen[i]));
    const guide = h('select', { class: 'field plain' }, people.map(p => h('option', {
      value: p.persona, text: p.display_name, selected: p.persona === 'thoth',
    })));
    const inputs = h('fieldset', { class: 'st-offerings' }, h('div', { class: 'st-two top' }, pair.map(x => x.el)), label('Guide', guide));
    const review = async suggest => {
      const offerings = pair.map(x => x.read()), words = offerings.map(x => x.claim);
      if (!words.every(Boolean)) throw new Error('Give each side a thought or a question.');
      if (words[0].replace(/\s+/g, ' ').toLowerCase() === words[1].replace(/\s+/g, ' ').toLowerCase()) throw new Error('Choose two different thoughts.');
      inputs.disabled = true;
      try {
        const persona = guide.value;
        if (suggest) s.say(`${who(people, persona)} is looking for what belongs to both…`);
        const claim = suggest ? (await ask('/x/union', { persona, pair: words })).claim : '';
        if (!s.el.open) return;
        await keep(ctx, { persona, claim, pair: offerings, chamber, source: s.el });
        if (!s.el.open) return;
        reviewing = true;
        s.close();
      } finally { inputs.disabled = false; }
    };
    inputs.append(h('small', { text: 'Ask for a draft to send these two offerings and the guide’s description to your configured AI. Or write the union yourself without sending either offering.' }),
      h('div', { class: 'st-nav' }, button('Write it myself', e => during(s, e.currentTarget, () => review(false)), 'quiet'),
        h('span', { class: 'grow' }), button('Ask for a draft', e => during(s, e.currentTarget, () => review(true)), 'primary')));
    s.body.append(h('div', { class: 'st-form' },
      h('p', { class: 'st-lede', text: 'What can these two thoughts reveal together that neither can say alone? You’ll review the third thought before keeping it.' }), inputs));
    s.say('');
  } catch (e) { s.say(e.message, true); }
}
