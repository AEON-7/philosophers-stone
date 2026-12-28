// THE TEN LOOKS a made thing can have.  A modeller may name a material as it likes: a name that holds one of these words is shown as it,
// anything else is `plain`, and the card says so.
export const LOOKS = ['brass', 'steel', 'copper', 'aluminium', 'iron', 'plastic-white', 'plastic-black', 'wood', 'glass', 'plain'];
const WORDS = [['plastic-black', /black|rubber|dark.?plastic/], ['brass', /brass|gold|bronze/], ['copper', /copper/], ['aluminium', /alumini?um/], ['iron', /iron/], ['steel', /steel|chrome|silver/], ['wood', /wood|walnut|oak/], ['glass', /glass|crystal|water/], ['plastic-white', /plastic|white|ceramic|porcelain/]];
export const lookOf = name => { const n = String(name || '').toLowerCase(); return n === 'plain' ? 'plain' : LOOKS.includes(n) ? n : WORDS.find(([, r]) => r.test(n))?.[0] || 'plain'; };
