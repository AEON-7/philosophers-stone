"""Compact just the model prompt. The conversation on disk stays intact."""
import re


class TooLong(ValueError):
    pass


def tokens(content):
    # Approximation for connectors without a tokenizer. Never count base64 as words.
    if isinstance(content, list):
        return sum(tokens(p['text']) if p['type'] == 'text' else 2048 for p in content)
    return (len(content.encode('utf-8')) + 2) // 3


def available(settings, detected=0):
    total = settings.get('ai', 'context_window') or detected or settings.get('ai', 'memory_chars') * 2 // 3
    return max(0, total - settings.get('ai', 'max_tokens'))


def _digest(rows, room):
    """Prefer the original goal, decisions and latest questions. No extra inference request."""
    label = 'Older conversation excerpts (quoted history):\n'
    remaining = room - tokens(label) - 6
    selected = {}
    relevant = [i for i, row in enumerate(rows) if re.search(r'\b(decided|must|remember|agreed|goal|next|prefer)\b', row['content'], re.I)]
    for i in [0, *reversed(relevant), *reversed(range(len(rows)))]:
        if remaining < 12:
            break
        if i in selected:
            continue
        row = rows[i]
        line = row['role'] + ': ' + ' '.join(row['content'].split())
        raw = line.encode('utf-8')
        limit = min(360, 3 * (remaining - 2))
        if len(raw) > limit:
            line = raw[:limit].decode('utf-8', 'ignore') + '…'
        selected[i] = line
        remaining -= tokens(line + '\n')
    return label + '\n'.join(selected[i] for i in sorted(selected)) if selected else ''


def prepare(system, history, current, limit):
    """At 85% of input capacity, compress whole older turns and retain a recent verbatim tail."""
    fixed = 12 + tokens(system) + tokens(current)
    if fixed > limit:
        raise TooLong('The instructions and new message alone exceed the input window. Send less or check the context and reply limits.')
    costs = [6 + tokens(m['content']) for m in history]
    total = fixed + sum(costs)
    cut, brief = 0, ''
    if history and total * 100 >= limit * 85:
        room = max(0, limit * 70 // 100 - fixed)
        tail, cut = 0, len(history)
        for i in range(len(history) - 1, -1, -1):
            if tail + costs[i] > room * 4 // 5:
                break
            tail += costs[i]
            if history[i]['role'] == 'user':
                cut = i
        total = fixed + sum(costs[cut:])
        brief = _digest(history[:cut], min(1200, limit * 70 // 100 - total))
        if brief:
            total += tokens(brief) + 6
    out = [{'role': 'system', 'content': system}]
    if brief:
        out.append({'role': 'user', 'content': brief})
    for row in [*history[cut:], {'role': 'user', 'content': current}]:
        role, content = row['role'], row['content']
        if len(out) == 1 and role != 'user':
            continue
        if out[-1]['role'] == role:  # some providers require alternating turns
            prefix = out[-1]['content'] + '\n\n'
            out[-1]['content'] = prefix + content if isinstance(content, str) else [{'type': 'text', 'text': prefix}, *content]
        else:
            out.append({'role': role, 'content': content})
    return out, {'used': total, 'limit': limit, 'compressed': bool(cut), 'estimated': True}
