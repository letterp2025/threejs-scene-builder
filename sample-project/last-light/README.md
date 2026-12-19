# Last Light

A lighthouse at sunset drawn entirely from nodes. The goal was to keep the silhouette and sky still while small reflections change in steps. This is an original composition with no imported art.

## Watch and edit

640 × 360 at 24 fps, frames 0–95, four seconds. Run from the repository root after setup.

```powershell
$file = 'sample-project/last-light/scene.graph.json'
node cli/main.js validate $file
node cli/main.js preview $file 0 renders/dusk.png
node cli/main.js preview $file 16 renders/ripple.png
node cli/main.js preview $file 95 renders/end.png
npm run app -- $file
```

Compare frames 15 and 16 in the editor. Watch the purple marks below the horizon. Select **water** and change threshold to adjust their density. Select **ripples** to change the interval. The seed and timing were chosen together. Changing either can move highlights between grid cells. To export all frames, run `node cli/main.js render $file 0 95 renders/frames`.

## Drawing with six colors

- Each logical pixel occupies 4 × 4 output pixels on a 160 × 90 grid. Rectangle positions are measured from frame center. A one-cell stripe needs a center two pixels from a grid line. Keep both edges at multiples of four.
- **stars → twilight → dusk → sky** layers stepped bands using Lighten. The six colors are `#151635`, `#30245e`, `#68377a`, `#c9587a`, `#ff887a` and `#ffdf94`. Neighboring bands increase or preserve every channel so Lighten cannot invent an intermediate color.
- **sun** combines five overlapping rectangles. **tower** and **cliff** combine white rectangles into a mask. **silhouette** uses that mask to lay dark ink over the bay. The beacon and trim go on last.
- **water** uses high-threshold grain. **breaks** masks off alternate rows and **path** confines the warm stripes to the reflection. Only the water receives `ANM-grain-flicker`. Zero depth keeps brightness fixed. The six 16-frame holds use offsets (4,4), (−4,0), (−4,4), (4,4), (4,0) and (0,−4) in output pixels.

## What the renders showed

The first pass scattered highlights between grid lines. The revised motion uses seed 5033185 and range 5. A pixel check then found a two-pixel error in the thin cloud and two extra colors where Lighten mixed channels. Moving **streak** to Y 54 and adjusting the palette corrected both.

Across all 96 final PNGs, each 4 × 4 cell was uniform, the palette contained six colors and the first 240 rows were unchanged. The editor played through frame 95. Inspect the PNGs at native size or integer magnification for grid checks. Preview scaling and compressed video can soften edges.

**Confirmed limit.** The animation samples integer pixels without a grid-step control. A different seed or a longer clip can break alignment. The 73-node graph also shows the cost of building silhouettes one rectangle at a time.

**Next experiment.** Keep procedural shapes for editable bands and masks. Compare a prepared sprite for detailed silhouettes, testing nearest-neighbor scaling before relying on it. See the [study priorities](../../docs/TASKS/TASK-ORDER_VISUAL_SAMPLE_EXPLORATION.md#findings-and-priorities).
