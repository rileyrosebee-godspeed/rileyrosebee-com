# Lenses (slug: lenses)

## Metaphor
One set of goals, looked at through a lens. Turning the lens never changes the goals, only where they sit. Each goal is one persistent mark, so when you switch lenses you watch the same dot travel to its new place.

## What things mean
- Mark: one goal. Color is its area, and the shape inside a core dot names the area too (triangle Home, circle Vitality, diamond Wealth, square Craft, star Connection).
- Size and fill: large and filled is core now, medium and filled is supporting, small and hollow is standalone.
- Ring around the mark: progress. A check: done. Dashed outline and faded: parked.
- Position depends on the lens:
  - Flower: petal is the area, distance from the center is time (the existing flower layout, unchanged).
  - Orbit: each area is a planet on a pentagon, goals are moons. Orbit radius is time to due (compressed, nearer is tighter).
  - Timeline: one lane per area, x is due date from 2026 to 2050 on a square-root scale so the near years get room.
  - Clusters: one disc per area, goals packed in a spiral, furthest along in the middle.
- Motion: a 700 ms ease-in-out tween when the lens changes; backdrops (petals, rings, lanes, discs, year ticks, labels) crossfade. Clusters also re-pack, with a short tween, when you scrub time.
- URL hash remembers the lens (#flower, #orbit, #timeline, #clusters). Arrow keys move through the lens control (radiogroup), Home and End jump.

## Reduced motion
Marks jump straight to the new lens with a 150 ms opacity fade of the whole mark layer, and the backdrops fade in 150 ms. No tween.

## Morph evaluation (honest)
I used my own requestAnimationFrame tween, not the View Transitions API: the marks are SVG attributes inside one element, and View Transitions snapshots rasters, which would blur the rings and glyphs and cannot give per-mark radius changes.
Screenshot at about 350 ms (Flower to Timeline, lenses-mid.png): marks fly in straight lines, so mid-flight they bunch into a loose swarm between the two layouts, while the old flower backdrop and the new lanes cross at low opacity. It is readable and you can follow individual dots, especially the large core ones, and I think it earns its keep: it makes the point that the layouts are the same data. It is not magic, though. Straight-line paths cross, and with about 25 similar dots you lose individual tracking in the middle of the move. Orbit and Clusters are the cleanest pairings because dots stay near their own area. I kept the morph rather than shipping a plain crossfade.

## Questions served
- Best: 4 (time horizon, via Flower, Orbit and Timeline), 1 (whole life, via Flower and Clusters), and 6 (the feel; switching is playful).
- Fair: 2 (next move: Timeline puts soonest items at the left of each lane; Clusters shows who is furthest along).
- Sacrificed: 3 (what is starved) is only implied by sparse or low-ring clusters, no explicit signal. 5 (momentum over history) only through the scrubber, no trails.

## Weaknesses
- Marks are small on a phone even after a size boost (about 9 to 12 px across). Tap area is bigger than the mark but under 44 px; the text list is the reliable mobile path.
- The Flower lens needs about 900 px of height for the whole picture on a laptop; the others fit.
- In the Timeline, several goals due in 2027 stack vertically and can touch their neighbors.
- Layout is computed once at load for the screen width (mark size), so rotating a phone needs a reload.
- Orbit angles are spread evenly per area, so angle means nothing.

## Files
index.html, main.js, lenses.css, README.md. Uses ../lib/model.js, ../lib/ui.js, ../../flower.js (layout, CX, CY, radiusFor, axisAngle, RING_YEARS) unchanged.
