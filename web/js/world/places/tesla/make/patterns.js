// THE DRAWER OF PATTERNS: eight recipes he need not write.  Each ships with its finished shape (web/assets/workshop/<id>/), made by the same
// maker with the values written here (tools/make-patterns.mjs makes them again, and a test compares), so it can be seen when the maker rests.
const P = (id, what, text) => ({ id, what, text: text.trim() + '\n', title: text.match(/#: title (.*)/)[1] });
export const PATTERNS = [
  P('gears', 'Two wheels that mesh: change the teeth and the ratio changes with them.', `
#! recipe@1 bob
#: title Two gears in brass and steel
#: param ta = 12 | 8..40 step 1 | Teeth of the small gear
#: param tb = 36 | 8..80 step 1 | Teeth of the large gear
#: param m = 2 | 1..4 step 0.5 mm | Size of a tooth
#: param h = 8 | 4..20 step 1 mm | How thick they are
#: turn small about (0, 0) by 1
#: turn big about (m*(ta+tb)/2, 0) by -ta/tb
_rim = m*(tb-2.5)/2 - m*2
_hub = m*3.4
_mid = (_rim+_hub)/2
_eye = min((_rim-_hub)*0.42, _mid*0.4)
_wheel = gear(tb, module=m, h=h, bore=m*1.6) | add(pipe(_hub, m*1.6, h+m, z0=-h/2, segs=48))
_eyes = cyl(max(_eye, 0.1), h*4, segs=40) | radial(6, r=_mid)
small = gear(ta, module=m, h=h, bore=m*1.2) | add(pipe(m*2.2, m*1.2, h+m, z0=-h/2, segs=48)) | mat("brass")
big = (_wheel - _eyes if _eye > m else _wheel) | rot(0,0,180/tb*(1+tb%2)) | move(m*(ta+tb)/2,0,0) | mat("steel")`),
  P('box', 'A box for small parts, with a lid that sits in it by a rim.', `
#! recipe@1 bob
#: title A box with a lid
#: param w = 80 | 30..200 step 1 mm | Width
#: param d = 50 | 30..200 step 1 mm | Depth
#: param h = 35 | 15..120 step 1 mm | Height
#: param t = 2 | 1.2..5 step 0.2 mm | Thickness of the walls
#: param gap = 0.3 | 0.1..0.8 step 0.05 mm | Play between lid and box
#: print lid up -z
_in = box(w-2*t, d-2*t, h, z0=t) | bevel(vertical, 2, segs=4)
box_ = box(w, d, h, z0=0) | bevel(vertical, 4, segs=6) | cut(_in) | mat("plastic-white")
_rim = box(w-2*t-2*gap, d-2*t-2*gap, 5, z0=h-4) | bevel(vertical, 2, segs=4)
_hollow = box(w-4*t-2*gap, d-4*t-2*gap, 5, z0=h-5)
lid = box(w, d, t, z0=h) | bevel(vertical, 4, segs=6) | add(_rim - _hollow) | move(0, 0, h*0.45) | mat("wood")`),
  P('bracket', 'An angle that carries a shelf, with a rib and four screw holes.', `
#! recipe@1 bob
#: title A shelf bracket
#: param a = 80 | 40..200 step 5 mm | Along the wall
#: param b = 60 | 30..200 step 5 mm | Under the shelf
#: param w = 24 | 16..60 step 1 mm | Width
#: param t = 4 | 2.5..10 step 0.5 mm | Thickness
#: param s = 4.5 | 3..8 step 0.5 mm | Screw holes
#: print bracket up x
_wall = box(w, t, a, z0=0)
_arm = box(w, b, t, z0=a-t) | move(0, b/2-t/2, 0)
_rib = extrude2d([(0,0),(b*0.75,0),(0,-a*0.75)], -t/2, t/2) | rot(90,0,90) | move(t/2-w/2, 0, a-t/2)
_holes = cyl(s/2, t*3, axis=y, at=[(w/4,0,a*0.18),(-w/4,0,a*0.18)]) | add(cyl(s/2, t*3, at=[(w/4,b*0.82,a-t/2),(-w/4,b*0.82,a-t/2)]))
bracket = _wall | add(_arm) | add(_rib) | cut(_holes) | mat("steel")`),
  P('knob', 'A knob for a round shaft, with a grip one feels in the dark.', `
#! recipe@1 bob
#: title A knob for a shaft
#: param d = 30 | 16..60 step 1 mm | Width
#: param h = 16 | 10..40 step 1 mm | Height
#: param s = 6 | 3..12 step 0.5 mm | Shaft
#: param n = 18 | 8..36 step 1 | Grooves in the grip
#: print knob up z
_body = cyl(d/2, h, z0=0, segs=96) | bevel(top_rim, 1.5, segs=4)
_groove = cyl(d*0.05, h*3, segs=12) | radial(n, r=d/2+d*0.012)
_mark = box(1.4, d*0.32, 2, z0=h-0.8) | move(0, d*0.26, 0)
knob = _body | cut(_groove) | cut(_mark) | cut(cyl(s/2+0.1, h-3, z0=-0.001, segs=48)) | mat("plastic-black")`),
  P('hook', 'A hook for the wall: a plate with two holes and an arm that turns up.', `
#! recipe@1 bob
#: title A hook for the wall
#: param l = 45 | 20..90 step 1 mm | How far it reaches
#: param r = 5 | 3..10 step 0.5 mm | Thickness of the arm
#: param s = 4.5 | 3..8 step 0.5 mm | Screw holes
#: print hook up y
_plate = cyl(r*3.4, 5, axis=y, segs=72)
_arm = tube(spline([(0,0,-r*0.5),(0,l*0.45,-r*0.6),(0,l*0.85,0),(0,l,r*2.2),(0,l*0.98,r*4)], n=10), r=r, segs=28)
_ball = sphere(r*1.25) | move(0, l*0.98, r*4)
_holes = cyl(s/2, 20, axis=y, at=[(0,0,r*2.35),(0,0,-r*2.35)])
hook = _plate | cut(_holes) | add(_arm) | add(_ball) | mat("iron")`),
  P('spacer', 'A sleeve that keeps two things at a distance, with a foot.', `
#! recipe@1 bob
#: title A spacer
#: param h = 20 | 3..100 step 0.5 mm | Height
#: param o = 12 | 5..40 step 0.5 mm | Outside
#: param i = 5.2 | 2..30 step 0.1 mm | Hole
#: param f = 3 | 0..15 step 0.5 mm | How far the foot stands out
_i = min(i, o-1.6)
spacer = cyl(o/2, h, z0=0, segs=72) | add(cyl(o/2+f, min(2.4, h/2), z0=0, segs=72)) | cut(cyl(_i/2, h*3, segs=60)) | mat("aluminium")`),
  P('spool', 'A spool for cable, with windows to tie the end to.', `
#! recipe@1 bob
#: title A spool for cable
#: param d = 90 | 40..200 step 2 mm | Across the cheeks
#: param c = 36 | 16..120 step 2 mm | Across the core
#: param w = 40 | 15..120 step 1 mm | Room for the cable
#: param t = 3 | 2..6 step 0.5 mm | Thickness
_c = min(c, d-16)
_cheek = cyl(d/2, t, z0=0, segs=96) | cut(cyl(d*0.07, t*5, segs=28) | radial(6, r=(d/2+_c/2)/2))
spool = cyl(_c/2, w+2*t, z0=0, segs=96) | add(_cheek) | add(_cheek | move(0,0,w+t)) | cut(cyl(_c/2-t, (w+2*t)*3, segs=96)) | mat("wood")`),
  P('former', 'A former to wind a coil on: grooves for the wire, a hole for the core.', `
#! recipe@1 bob
#: title A former for a coil
#: param n = 12 | 4..30 step 1 | Turns
#: param d = 40 | 20..100 step 1 mm | Across the winding
#: param g = 2 | 1..4 step 0.25 mm | Thickness of the wire
#: param k = 16 | 6..60 step 1 mm | Hole for the core
_k = min(k, d-10)
_p = g*1.5
_l = _p*(n+1)
_z = [i*_p+_p for i in range(n)]
_side = [(_k/2,0),(d/2+5,0),(d/2+5,3)] + [(d/2,3)] + [q for z in _z for q in [(d/2,3+z-g/2),(d/2-g/2,3+z),(d/2,3+z+g/2)]] + [(d/2,3+_l),(d/2+5,3+_l),(d/2+5,6+_l),(_k/2,6+_l),(_k/2,0)]
former = revolve(_side, segs=72) | mat("plastic-white")`),
];
export const patternById = id => PATTERNS.find(p => p.id === id) || null;
