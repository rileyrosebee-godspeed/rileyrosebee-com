# Orbit (slug: orbit)

## Metaphor
A small solar system. A purple sun holds the whole life (name and overall progress). Five planets, one per area, sit on one gentle ring as a pentagon. Each goal is a moon circling its area's planet.

## What each thing encodes
- Sun: overall progress, as the number and a ring around it.
- Planet: color and glyph are the area. Size is the area's average progress (exact number printed under it).
- Moon distance from its planet: time to the due date, on a compressive log scale up to 25 years. Close is soon. Faint orbit rings show each distance.
- Moon size: weight (core biggest, supporting, standalone smallest).
- Moon phase: progress. New moon is 0, full moon is 100, drawn as a lit shape over a dark disc.
- Done: full moon, gold ring, small gold check. Parked: faint dashed outline, no phase. Flagged: dotted ring.
- Bridge goal: two-tone moon (second area's color rim and tint) that sits on the line toward the second planet, swinging gently back and forth instead of circling, joined to that planet by a thin dashed tether.
- Motion: moons drift slowly, angular speed inverse to orbit radius. Hover, focus or tap stops that one moon and shows a small label; click or Enter opens details. A visible "Hold still" button stops everything. Reduced motion defaults to still and disables the button. The still layout uses seeded angles, so it is identical each load.
- Time scrub: phases, planet sizes and the sun change; moons that did not exist yet disappear.
- Mobile: square scene scaled to width. Area chips crop the view (viewBox) to one planet and its moons so moons are about 40px tap targets. Tapping a planet does the same.

## Core questions
Serves best: 1 (whole life at a glance, planet size and sun), 6 (feel: calm, wide, playful), 2 (close moons are the next moves; phase shows how far along).
Partly: 5 (scrub shows phases and sizes change, no trail of momentum), 3 (a small or dim planet shows a starved area, but nothing marks neglect directly).
Sacrifices: 4 (the time scale is compressed, so 2027 versus 2050 is hard to read exactly; fine dates live in the hover label and list).

## Honest weaknesses
- Phase is a hard thing to read precisely at small size; the number lives in the label, not the mark.
- Moons of neighboring planets and area labels can sit close or overlap at rest; labels carry a paper halo, nothing is hidden.
- Bridge tethers cross the picture and add some clutter.
- Full mobile view has small moons; the zoom chips are the real mobile mode.
- Orbit distance changes very little when scrubbing near today.
