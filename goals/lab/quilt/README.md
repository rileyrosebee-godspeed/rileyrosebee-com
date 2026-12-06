# Quarter Quilt (slug: quilt, the Wildcard)

## Metaphor
A life calendar of commitments. It fuses three things: Life in Weeks (one box per slice of time, so the whole reach of a life is visible at once), GitHub contribution grids (small tiles that fill as time is lived through), and a woven tapestry (each tile is a little piece of cloth with threads in it). Justification: radial charts hide how far out the horizon runs. A plain grid of years by quarters shows 2026 to 2050 in one glance, shows what is near (top rows) and what is far (bottom rows), and the empty stretches are honest: they show where nothing has been committed yet.

## What each thing encodes
- Position: row is the year (2026 to 2050, 25 rows), column is the quarter. The goal's due date places it in its tile, left to right across the quarter. Nearer is higher.
- Tile state: past quarters are woven in (solid fill, full color threads). The current quarter is half woven: threads are solid up to today's share of the quarter, loose after, with a purple pulse ring. Future quarters are loose: lighter threads, dashed edges.
- Threads: one per area, in area order top to bottom. Stitch pattern per area: Home solid, Vitality dashed, Wealth dotted, Craft double, Connection cross. Thickness is the weight due in that quarter: core 3, supporting 2, standalone 1, parked 0 (hairline). A faint hairline means nothing due for that area.
- Beads: one per goal, on its area thread. Fill (pie) is progress at the scrubbed time (model.goalsAt). Done goals are sealed: solid color, dark ring, check. Parked goals are a dashed empty ring.
- Left rail: the year (a button, zooms into that year). Right rail: a tiny bar and number for goals due that year.
- Scrubber: replays progress and done status through history; the calendar itself always uses real today.
- Motion: only the pulse on the current quarter, off under reduced motion (the ring stays, still).
- This year zoom: click or press Enter on a year label. The year opens full width by month, five thread rows, bigger beads, a today line, and a plain list below.
- Tap a bead to open its detail. Tap a tile with three or more goals to get a small list first; keyboard Enter on a bead always opens detail directly.

## Core questions
Serves best: 4 (time horizon, the strongest of any concept: all 25 years at once) and 2 (what is near: the top rows and the pulse). 1 is good for where I am in time. 6 is calm and craft-like.
Sacrifices: 3 (out of alignment or starved areas is only read indirectly from thread gaps; no rhythm data shown) and 5 (growth over history appears only through the scrubber, bead fills).

## Honest weaknesses
- Most rows are empty beyond about 2033, so the lower half looks sparse (true to the data, but visually quiet).
- Thread thickness differences are subtle on a phone; the weights are better read from the zoom.
- Five stitch patterns at 66px wide are small; color plus the key do the real work.
- Goals due before 2026 or after 2050 are clamped into the first or last tile.
- Left rail shows year only, not age (no birth year in the data).
