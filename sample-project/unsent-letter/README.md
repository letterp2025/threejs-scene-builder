# The Unsent Letter

A five-second illustrated essay opening. A title on vermilion paper gives way to a woman watching an envelope sail away. The image moves because the graph turns the card carrying it.

## Reference observations

The School of Life, [History of Ideas – Romanticism](https://www.youtube.com/watch?v=OiRWBI0JTYQ). Times are approximate, based on samples every second for the opening and twice a second for the second passage.

| Passage | What is visible |
|---|---|
| [00:04–00:13](https://www.youtube.com/watch?v=OiRWBI0JTYQ&t=4s) | A centered, light, condensed uppercase title with dark edging holds against a mottled red field. |
| [00:13–00:20](https://www.youtube.com/watch?v=OiRWBI0JTYQ&t=13s) | Cutout figures rise across the lettering, the surrounding painting fills in and the enlarged letters cross the frame before the next landscape. |
| [00:20–00:26](https://www.youtube.com/watch?v=OiRWBI0JTYQ&t=20s) | The seated figure is on the right. Small pale bubbles lead left to a cool mountain scene inside a cloud. The inset grows until the warm scene disappears. No caption is visible in this passage. |

The shared idea is a readable hold followed by a second image taking over. Our version uses a serif title, a shorter hold, a physical turn and an original maritime metaphor. It omits the cutout procession and expanding cloud. Reference reuse rights remain unverified. No frames, characters or source artwork are used as assets.

## Prepare the artwork

The local study uses a new full-bleed PNG from the built-in image generator at `assets/letter.png`. Generated media stays outside Git. The hand-authored [card mesh](assets/card.obj) is included. On a fresh checkout put your own 16:9 PNG at that path, use the prompt below, or run this fallback from the repository root. It renders [Last Light](../last-light/README.md) as a substitute print and preserves an existing illustration.

```powershell
if (-not (Test-Path -LiteralPath 'sample-project/unsent-letter/assets/letter.png')) {
    node cli/main.js preview sample-project/last-light/scene.graph.json 0 ../unsent-letter/assets/letter.png
}
```

The fallback reproduces the animation with different artwork. Generating again will also vary the illustration.

<details>
<summary>Original image generation prompt</summary>

```text
Use case: illustration-story
Asset type: original wide editorial print to occupy the entire face of a physical postcard in a reflective animated essay.
Primary request: A quietly surreal image of a letter never sent. A striking large profile of a young adult woman with short windblown ink-black bob and a high-collared vermilion coat at the left, looking right across a restless deep teal sea at one small but very clear folded ivory paper boat riding a crest at the right. The boat has the faint fine folds of an envelope. Behind it a single large flat faded apricot sun low in the sky. Her expression is tender and introspective. A narrow off-white sliver of wake trails the boat.
Style: beautiful mid-century literary book jacket, hand-torn paper collage, intricate antique wood engraving linework in the face and ocean, broad flat cut-paper shapes, visible cream paper fibres and subtle ink misregistration. Restrained palette of bone, charcoal, petrol blue, persimmon. Graphic silhouette with refined expressive details. Bold, poetic, tactile and timeless.
Composition: 16:9 landscape, full bleed artwork edge to edge, woman seen from shoulders up, open space between her profile and the boat, pale sky upper half, waves lower third. Keep key details clear of the edges. No writing, no type, no lettering, no frame or border, no mockup, no watermark.
```

</details>

## Watch and edit

1280 × 720 at 24 fps, frames 0–119. From the repository root after artwork setup, run

```powershell
$file = 'sample-project/unsent-letter/scene.graph.json'
node cli/main.js validate $file
node cli/main.js preview $file 0 renders/title.png
node cli/main.js preview $file 84 renders/turn.png
node cli/main.js preview $file 119 renders/reveal.png
npm run app -- $file
```

Scrub to 119 before editing **crop** so the print faces you. Change **title** at frame 0. To change the hold, edit **reveal** and keep start plus duration equal to 120. The base rotation returns outside the clip. Export with `node cli/main.js render $file 0 119 renders/frames`.

## Graph and comparison

- **paper + wash → print → cover** uses one-pixel seeded grain, Soft Light in sRGB for mottling, then Screen for the title. Two-pixel grain competed with the type. A finer texture and smaller title leave breathing room.
- **art → crop → ink → card** loads the PNG through `NODE-image-file`. `NODE-transform` shifts it eight pixels right and scales it to 1.025. The result feeds the texture port of a white matte material on a UV-mapped 16:9 plane. A narrow perspective camera and frontal light control foreshortening and brightness.
- **reveal → card.rotation** uses `ANM-rotate` on `NODE-mesh-obj`. The mesh is edge-on at 90° through frame 48. At 84 it partially covers the title. At 119 it faces forward at 0° and fills the frame. The light and perspective affect the print during the turn.

The desktop editor played through frame 119. CLI renders showed the same progression. The image takes over as intended, but the whole illustration moves together. The boat and woman share a single image.

## Try a flat push

After preparing the artwork, make a sibling graph so the relative asset paths still work. Output **crop** directly to bypass the card, lighting and title. The image node exposes only a file path. Attach [2D motion](../../library/animations/README.md#pan-zoom-and-turn-a-layer) to **crop** for an in-plane move. `ANM-rotate` still targets the mesh's `rotation`.

```powershell
$copy = 'sample-project/unsent-letter/push.graph.json'
if (Test-Path -LiteralPath $copy) { throw 'Choose a fresh graph filename' }
Copy-Item -LiteralPath 'sample-project/unsent-letter/scene.graph.json' -Destination $copy
node cli/main.js output $copy crop.layer
node cli/main.js animate $copy push ANM-transform-2d crop dx=-48 dScale=0.12
node cli/main.js preview $copy 0 renders/push-start.png
node cli/main.js preview $copy 60 renders/push-middle.png
node cli/main.js preview $copy 119 renders/push-end.png
```

On the original illustration, the envelope stayed near the right side as it grew. The woman's face moved left and the sun reached the right edge. Scale rose from 1.025 to 1.145 while X moved from 8 to −40 px. The print covered the frame throughout, with no black border or perspective shading. Black and wrapped edges gave identical pixels at frames 0, 60 and 119. The woman and boat still move together. The original graph keeps the card turn for its title reveal.
