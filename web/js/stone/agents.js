// THE DOOR, seen from inside: how an agent of one's own comes into this world, what it may do, and who has been here (server/door.py, docs/HARNESS.md).
import { h, ask, button, label } from './ui.js';

const url = () => location.origin + '/mcp';
/** What to type, or to write into which file, for each harness.  The same recipes stand in docs/HARNESS.md. */
const WAYS = {
  'Claude Code': u => [`claude mcp add --transport http --scope user stone ${u}`],
  Codex: u => [`[mcp_servers.stone]\nurl = "${u}"`, 'in ~/.codex/config.toml'],
  'Gemini CLI': u => [`gemini mcp add --transport http --scope user stone ${u}`],
  Hermes: u => [`hermes mcp add stone --url ${u}`],
  OpenClaw: u => [`openclaw mcp add stone --url ${u} --transport streamable-http --no-probe`],
  Goose: u => [`extensions:\n  stone:\n    name: stone\n    type: streamable_http\n    uri: ${u}\n    enabled: true\n    timeout: 300`, 'in ~/.config/goose/config.yaml'],
  OpenCode: u => [`{ "mcp": { "servers": { "stone": { "type": "remote", "url": "${u}", "oauth": false } } } }`, 'in opencode.jsonc'],
  'Another one': u => [u, 'An MCP server over Streamable HTTP, without a key. For programs that can only start a command: python3 run.py mcp'],
};
const ago = at => { const m = Math.max(0, Math.round((Date.now() / 1000 - at) / 60)); return m < 2 ? 'just now' : m < 90 ? `${m} minutes ago` : m < 2880 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`; };

export function code(text) {
  const c = h('code', { text });
  return h('div', { class: 'st-code' }, c, button('Copy', async e => { try { await navigator.clipboard.writeText(text); e.target.textContent = 'Copied'; } catch (x) { getSelection().selectAllChildren(c); } }, 'quiet'));
}

/** The prompt for the AI agent of one's choice (server/prompt.txt), with the folder and the address of this world in it. */
export function helper() {
  const text = h('pre', { class: 'st-prompt', text: 'One moment…' }), more = h('details', {}, h('summary', { text: 'Read it first' }), text), got = ask('/x/prompt').then(r => (text.textContent = r.text)).catch(e => { text.textContent = e.message; return ''; });
  const copy = button('Copy the prompt', async () => { const t = await got; try { await navigator.clipboard.writeText(t); copy.textContent = 'Copied'; } catch (e) { more.open = true; getSelection().selectAllChildren(text); } });
  return h('section', { class: 'st-agent' }, h('b', { text: 'Use your AI agent of choice to set all this up' }),
    h('p', { text: 'Give it this prompt. It reads AGENTS.md and the skills that come along, asks you what it needs to know, sets everything up, connects itself and proves that it works.' }),
    h('div', { class: 'st-row' }, copy, h('small', { class: 'grow', text: 'For any agent that can work on this computer: Claude Code, Codex, Gemini CLI, Goose, OpenCode, Hermes, OpenClaw and others. When it is done, reload this page.' })), more);
}

/** -> { el, save() } */
export function door(state) {
  const which = h('select', { class: 'field plain' }, Object.keys(WAYS).map(k => h('option', { value: k, text: k }))), how = h('div', { class: 'st-start' });
  const show = () => { const [text, note] = WAYS[which.value](url()); how.replaceChildren(code(text), h('p', { class: 'st-mist', text: note ? note[0].toUpperCase() + note.slice(1) + '.' : 'Type it once, then begin a new session there.' })); };
  which.addEventListener('change', show); show();
  const open = h('input', { type: 'checkbox', checked: state.open }), talks = h('input', { type: 'checkbox', checked: state.talks }), books = h('input', { type: 'checkbox', checked: state.books }), seen = Object.entries(state.seen);
  const el = h('div', { class: 'st-form' }, helper(),
    h('p', { class: 'st-lede', text: 'An agent of yours can come into this world from wherever it lives. It sees your stones, holds a thought out to you when your work together brings one up, and does the tasks you leave at the door. You alone decide what is kept.' }),
    h('p', { class: 'st-mist' }, 'The whole way in pictures: ', h('a', { href: 'https://github.com/AEON-7/philosophers-stone/blob/main/docs/HARNESS-GUIDE.md', target: '_blank', rel: 'noopener noreferrer', text: 'Your harness, step by step' })),
    label('Where does your agent live?', which), how,
    h('div', {}, h('p', { class: 'st-mist', text: 'Then say to it:' }), code('Look around in my Philosopher’s Stone, and hold a thought out to me when one deserves it.')),
    h('div', {}, h('label', { class: 'st-check' }, open, 'The door is open for agents on this computer'), h('label', { class: 'st-check' }, talks, 'They may read my talks too, so that they can dream over them with me'), h('label', { class: 'st-check' }, books, 'They may search and read the books of my library; talks and memories only with the line above')),
    h('p', { class: 'st-mist', text: seen.length ? 'Here so far: ' + seen.slice(0, 5).map(([n, at]) => `${n}, ${ago(at)}`).join(' · ') + '.' : 'Nobody has come yet.' }));
  return { el, save: () => ask('/x/door', { open: open.checked, talks: talks.checked, books: books.checked }) };
}
