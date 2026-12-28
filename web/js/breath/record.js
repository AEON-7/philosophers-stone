// WHAT HE BREATHED HERE, kept by the house for him alone (server/breath.py): minutes, rhythm, days.  When the house cannot keep it, the circle works as well without.
//   const r = createRecord();   await r.ask()     r.now -> { rounds, seconds, days, today, by, tell } | null     r.keep({ rhythm, seconds })   r.tell(bool)   r.forget()
export function createRecord() {
  let now = null;
  const call = async body => {
    const r = await fetch('/x/breath', { method: body ? 'POST' : 'GET', credentials: 'same-origin', redirect: 'manual', headers: { 'X-Requested-With': 'empyrean', ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const d = r.ok ? await r.json().catch(() => null) : null; if (d && typeof d.seconds === 'number') now = d; else if (!body) now = null; return now;
  };
  return { get now() { return now; }, ask: () => call(null), keep: ({ rhythm, seconds }) => (seconds >= 30 ? call({ do: 'keep', rhythm, seconds }) : Promise.resolve(now)), tell: may => call({ do: 'tell', tell: !!may }), forget: () => call({ do: 'forget' }) };
}
