# Terrain

**Metaphor.** A mountain panorama seen from a ridge. You stand at the trailhead (today) in the foreground. The horizon is 2050. Every goal is a peak with a trail up it.

**Position.** Left to right is the area (Home, Vitality, Wealth, Craft, Connection). Near to far is time to the due date, on a compressive log scale, so 2027 to 2030 is roomy and 2050 is a hazy far range. Depth uses y = lerp(bottom, horizon, depth) and scale = lerp(1, .22, depth). A side ruler marks 2027, 2028, 2030, 2033, 2040, 2050 with faint alternating distance bands.

**Size and shape.** Taller peak: core now. Smaller: supporting or standalone. Farther peaks are paler, bluer and smaller (atmospheric perspective), with layered ridgeline silhouettes between them.

**Color and marks.** Peak color is the area color, hazed by distance. The area glyph precedes every label, so color is never the only cue. Trail: dashed all the way to the summit, solid up to the progress point, with a small flag at the current height. Done: a flag planted on the summit. Parked: the peak sits faded under cloud. Marked for review: a dotted ring on the flag. Bridge goals sit between two lanes and a dotted saddle line links them to the nearest peak in the other area.

**Motion.** Trailhead ring pulses gently. A tiny paraglider drifts on a thermal. Zoom tweens. All of it is off, and the glider is static, under reduced motion. Scrubbing time redraws from model.goalsAt(i), so trail flags climb.

**Interaction.** Tap, click, Enter or Space on a peak opens the detail sheet. Each peak has a transparent hit circle of at least 44px on screen, even far ones. Area chips dim the other areas and zoom into that area's peaks, which is the answer to far peaks overlapping. A "See as a list" fallback sits under the picture.

**Serves best:** 4 (time horizon, the compressive depth is the whole idea), 6 (how it feels), 1 (everything is in one view). Decent for 5 (flags climb on scrub).
**Sacrifices:** 3 (starved areas are not surfaced; no rhythm data is shown), 2 (next move is only implied by the nearest, tallest peak).

**Honest weaknesses.** Far peaks overlap and many labels are dropped to avoid collisions, so you must zoom by area to read them. Lane position is jittered by a hash, so exact x carries no meaning beyond the area. Bridge lines add visual noise. On a 390px phone the full view is dense; the chips are the real way in. Hit circles of nearby peaks overlap, nearer peaks win.
