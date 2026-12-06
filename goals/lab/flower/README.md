# Evolved Flower

**Metaphor.** The existing five-petal flower, kept recognizable, with a heart that means something and a way to see it grow.

**What marks encode**
- Angle: the area (Home, Vitality, Wealth, Craft, Connection). Petal pattern is the non-color cue.
- Distance from the center: time to due date, on fixed calendar rings (2027 to 2050).
- Dot: black = core now, dark gray = supporting, hollow = standalone. Ring around a dot fills clockwise with progress. Check = done. Slash = parked. Dotted ring = marked for review. Small tick = overdue.
- Color inside a petal: the area's average progress (fixed so it grows inside its own petal). The exact percent is printed under each area name.
- Hub: purple ring and number = overall progress. A quiet pulse around it marks "today".
- "Needs water": the area with the lowest practice rhythm over the last 14 days. A nudge, not a grade.
- Motion: petal fill eases on change; the today pulse is slow and off under reduced motion.

**Interaction.** Time scrubber and Play replay history from snapshots. Area chips dim the rest; on phones they also crop the view to that petal so dots are large enough to tap. Tap a dot for a detail sheet with a progress sparkline. "See as a list" is the text equivalent.

**Serves best:** Q1 (where am I) and Q6 (feel; it is already the page's identity). Improves Q3 and Q5 over the current flower.
**Sacrifices:** exact reading. Radius and angle are weak channels; crowding near the hub hides dots; the average hides a stalled goal.

**Honest weaknesses.** On a 390px phone the whole flower is small, so the crop-on-focus is a workaround, not a fix. Domain numbers sit near petal edges and can crowd the labels. "Needs water" depends on practices being tied to areas.

**Poster.** "Save year in bloom poster" draws the current flower (at the scrubbed date) to a 1600 by 2000 PNG with Canvas 2D, entirely in the browser. The strict CSP blocks the usual SVG-to-image route, so poster.js re-draws from the layout data instead. Nothing is uploaded.
