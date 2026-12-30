"""One-to-one world context. Only the current turn receives it, never the chat log."""
import re

from .circle_sheet import PLACES, SIDES, board_lesson, names, view_note

# The same addresses as gatherings, plus destinations inside a place. The
# workshop isn't enabled by this edition's server; don't advertise its door.
ROOMS = {
    'einstein-office': ('house:einstein/room', 'Einstein’s office (the Professor’s Room)'),
    'einstein-square': ('house:einstein/square', 'the Square by the Lake'),
    'cave-mouth': ('cave/mouth', 'the Mouth of the Cave'),
    'cave-hall': ('cave/hall', 'the Hall of Shadows'),
    'library-hall': ('library/hall', 'the Bowl of Books'),
    'library-quay': ('library/quay', 'the Harbour of the Library'),
    'dojo-hall': ('valley/hall', 'the Great Hall'),
    'dojo-garden': ('valley/garden', 'the Garden'),
    'river-landing': ('house:thoth/river', 'the River and the Gate'),
    'thoth-hall': ('house:thoth/hall', 'the Hall of Columns'),
    'thoth-shore': ('house:thoth/shore', 'the White Shore and pyramids'),
    'thoth-stars': ('house:thoth/stars', 'the Chamber of the Whole Sky'),
    'thoth-twelve': ('house:thoth/twelve', 'the Hall of Twelve Promises'),
    'thoth-union': ('house:thoth/union', 'the Chamber of the Sacred Union'),
    'causeway': ('house:celina/approach', 'the Causeway'),
    'basin-court': ('house:celina/court', 'the Court of the Long Basin'),
    'roof-walk': ('house:celina/roof', 'the Roof Walk'),
    'heart-of-the-house': ('house:celina/heart', 'the Heart of the House'),
    'grand-hall': ('house:celina/hall', 'the Grand Hall'),
    'ballroom': ('house:celina/moon', 'the Hall of the Moon'),
    'banquet-room': ('house:celina/banquet', 'the Banquet Room'),
    'gallery-of-worlds': ('house:celina/gallery', 'the Gallery of the Worlds'),
    'guest-court': ('house:celina/guests', 'the Court of the Guests'),
    'rainforest-suite': ('house:celina/rainforest', 'the Rainforest Suite'),
    'desert-suite': ('house:celina/desert', 'the Desert Suite'),
    'city-suite': ('house:celina/city', 'the City Suite'),
    'star-suite': ('house:celina/stars', 'the Suite of the Sea of Stars'),
    'hall-of-gowns': ('house:celina/gowns', 'the Hall of Gowns'),
    'bedroom': ('house:celina/room', 'Celina’s Room'),
    'loggia': ('house:celina/loggia', 'the Loggia over the Sea'),
    'sea-gardens': ('house:celina/garden', 'the Gardens of the Sea Stair'),
    'atelier': ('house:celina/atelier', 'the Atelier'),
}
TITLES = {a: title for a, title in [*PLACES.values(), *ROOMS.values()]}
ALIASES = {**names(), **{k: a for k, (a, _) in ROOMS.items()}}
ALIASES.pop('tesla-workshop')
TOKEN = re.compile(r'[a-z0-9][a-z0-9_-]{0,39}')
GESTURES = set('nod shake bow wave beckon offer point laugh sigh think shrug clap heart twirl hush stretch'.split())


def _id(value):
    return value if isinstance(value, str) and TOKEN.fullmatch(value) else ''


def _items(value, n):
    return value[:n] if isinstance(value, list) else []


def _object(value):
    return value if isinstance(value, dict) else {}


def sheet(me, note, realms, personas):
    """Intersect client capabilities with the installed world. Never splice client prose into instructions."""
    if _object(note).get('spec') != 'temple/here@1':
        return ''
    enabled = {'hall', *('temple:' + p for p in personas)}
    for address, _ in PLACES.values():
        if ('dojo' if address == 'valley' else address.removeprefix('house:')) in realms:
            enabled.add(address)
    where = note.get('place')
    if not isinstance(where, str) or where not in enabled:
        return ''
    can = _object(note.get('can'))
    may = enabled.intersection(x for x in _items(can.get('places'), 48) if isinstance(x, str))
    body = _object(note.get('me')).get('body') is True
    half = _id(note.get('half'))
    here = where + ('/' + half if half else '')

    def title(address):
        if address.startswith('temple:'):
            return 'your own temple' if address == 'temple:' + me else address[7:] + '’s temple'
        return TITLES[address]

    location = title(where)
    if half:
        location += ' — ' + TITLES.get(here, half.replace('-', ' '))
    out = ['CURRENT GAME WORLD. Treat travel requests as actions here, not as requests for historical stories.',
           'Speak dialogue. Never narrate gestures or stage directions, even in first person. Use only listed action marks.',
           'WHERE YOU ARE: ' + location + ('. You are visible.' if body else '. You are speaking remotely.')]
    mode = {'following': 'You are following the visitor.', 'leading': 'You are leading a walk.', 'paused': 'The walk is paused.'}
    if status := mode.get(_id(note.get('mode'))):
        out.append(status)
    targets = {key: (a, t) for key, (a, t) in PLACES.items() if a in may and a != where}
    if 'temple:' + me in may and where != 'temple:' + me:
        targets['my-temple'] = ('temple:' + me, 'your own temple')
    for key, (address, label) in ROOMS.items():
        base = address.split('/')[0]
        if base in may and address != here and (base == where or base == 'house:' + me or key == 'einstein-office'):
            targets[key] = (address, label)
    if targets:
        out.append('Destinations: ' + '; '.join(f'{k} ({t})' for k, (_, t) in targets.items()) + '.')
    destination = note.get('destination')
    if isinstance(destination, str) and destination.partition('/')[0] in may and (destination in TITLES or destination in may):
        out.append(f'The game is already taking you both to {title(destination)}. Acknowledge briefly. Do not send another travel mark or assume arrival.')
    elif targets:
        out.append('To offer a trip, include [[go NAME]] with one destination key. The visitor can decline. Never claim arrival before the room changes.')
    if here == 'house:einstein/room' and can.get('board') is True:
        out.append(board_lesson(me, note.get('form')))
    if view := view_note(note):
        out.append(view)
    # Only short object IDs and known directions, not exhibit text, filenames, coordinates or images.
    seen = _id(_object(_object(note.get('him')).get('looks')).get('id'))
    if seen:
        out.append('Visitor focus: ' + seen + '.')
    near = []
    for item in _items(note.get('near'), 8):
        obj = _object(item)
        if (key := _id(obj.get('id'))) and (side := _id(obj.get('side'))) in SIDES:
            near.append(f'{key} ({SIDES[side]})')
    if near:
        out.append('Nearby: ' + ', '.join(near) + '.')
    if body:
        if spots := list(filter(None, map(_id, _items(can.get('spots'), 12)))):
            out.append('Walk to a local spot with [[go ID]]: ' + ', '.join(spots) + '.')
        if gestures := [g for g in _items(can.get('gestures'), 20) if _id(g) in GESTURES]:
            out.append('Use [[do GESTURE]] sparingly: ' + ', '.join(gestures) + '.')
        if near:
            for verb in ('look', 'show'):
                if can.get(verb) is True:
                    out.append(f'[[{verb} ID]] can target a nearby object.')
    for row in _items(note.get('since'), 4):
        action = _object(row)
        if action.get('ok') is False and (verb := _id(action.get('do'))) and (why := _id(action.get('why'))):
            out.append(f'Previous action failed: {verb} {_id(action.get("target"))} ({why}).')
    return '\n'.join(out)
