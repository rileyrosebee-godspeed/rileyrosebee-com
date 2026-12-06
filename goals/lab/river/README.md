# Time River

Metaphor: your life as one river braided from five streams (the five areas). The past is the water that already ran, the future is the delta where the plan fans out. Goals are buoys floating on their stream at the date they are due.

## What each thing encodes
- Horizontal position: time. NOW is the purple cursor. The past gets about 90 days (wider per day), the plan gets 24 months (tighter per day).
- Stream color and texture (dots, diagonals, grid, vertical lines, waves) plus the glyph in the name chips: the area. Texture means color is never the only cue.
- Stream width LEFT of NOW (solid): share of that area's practices done in the trailing 7 days, plus a small lift from recent progress gains. This is a record.
- Stream width RIGHT of NOW (pale, dashed): weight of goals due near that date (core 3, supporting 2, standalone 1, bridge goals give half weight to the second area). This is a plan. The legend says plainly that the two sides measure different things.
- Baseline: a smooth wiggle baseline (Byron and Wattenberg), drawn with our own monotone cubic code in `flow.js`. No libraries.
- Buoy ring size: tier (core biggest). Ring fill: progress at the scrubbed time. Check pebble: done, placed on the day it became done in the snapshots (today if only known as done now). Dashed gray ring: parked. Half and half pebble with two strands: a bridge goal, where two streams braid.
- Lanterns: wins, sitting on their stream on the day they happened.
- Far shore (right edge): count of goals due beyond the 24 month window, by area. Tap or press Enter for the list.
- Time scrubber moves the NOW cursor back. Everything right of it is veiled "not yet", and buoys and rings show goals as they stood then. Vertical scale is fixed so the picture does not jump.
- Motion: only a slow dash drift on the plan edges. Off under reduced motion. No autoplay.

## Mobile
Chosen: horizontally scrollable stage (min 1000px wide, opens near NOW), with area name chips pinned at the left edge that follow their stream's height as you scroll. Controls, legend and list stay in normal flow at 390px.

## Core questions
Serves best: 4 (time horizon, with the far shore), 5 (growth and momentum, the record side), 6 (how it feels).
Serves well: 1 and 2 (which area is thick or thin, what is coming due next).
Sacrifices: 3 (out of alignment or starved is only read from thin streams, no explicit cue).

## Honest weaknesses
- Two different measures share one axis. The legend says so, but it is a real cognitive cost, and the width jump at NOW is a seam, not a finding.
- Past and future use different pixel scales per day.
- Rhythm only exists for areas with practices; others show a thin stream.
- Dense due dates in one area stack buoys with small vertical offsets, and core goal names are only shown when they do not collide.
- Completion day for done goals depends on snapshot history.
