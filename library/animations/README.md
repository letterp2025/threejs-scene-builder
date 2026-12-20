# Reusable Animations

Each `animation.json` declares tracks with a target property key, a mode and an amount property on the animation. See [grain flicker](ANM-grain-flicker/animation.json), [opacity fade](ANM-opacity/animation.json), [3D rotation](ANM-rotate/animation.json) and [2D transform](ANM-transform-2d/animation.json).

`start` is inclusive and `duration` counts frames. Linear tracks add the specified amount between first and last samples. A single frame samples the start. Random offset adds a rounded displacement within the specified range. Random scale attenuates the base value by up to the given fraction. The interval, seed, channel and absolute frame determine each held value. Outside a clip the base property applies, except `linear-hold` tracks keep their last value through the scene end. Overlapping writers on a property are rejected.

## Pan, zoom and turn a layer

Connect a layer to `NODE-transform.source` and set the starting pose on the transform. Select the transform in **Scene graph**, open **Library** and add **Transform 2d**. The Library explains missing numeric controls on incompatible targets. An image node only supplies a file. Select the clip in the timeline to edit its values in **Inspector**.

| Clip control | Change from the saved pose | Allowed starting and ending values |
|---|---|---|
| `dx` | Pixels right | `x` from −16384 to 16384 |
| `dy` | Pixels up | `y` from −16384 to 16384 |
| `dScale` | Add to uniform scale, so 1.5 plus 0.2 ends at 1.7 | `scale` from 0.001 to 100 |
| `dAngle` | Degrees counterclockwise | `angle` from −360 to 360 |

All four deltas default to zero. Each clip reserves **all four properties**, including unchanged ones. Disconnect number inputs on them first. Separate clips can touch at the next frame. Each starts from the saved pose. Combine simultaneous changes in one clip.

The entire 2D clip must fit within the scene. Omitting `duration` on the CLI uses the remaining frames. With `start=10 duration=21`, frame 10 shows the base pose, 20 shows half the change, 30 shows the full change and 31 returns to base. Set the end to the last scene frame to avoid a visible reset. A one-frame clip shows only the base pose. The requested endpoint still has to be valid.

The transform fills uncovered areas with opaque black or tiles the input with `edges=wrap`. Motion can crop the subject or soften a pixel grid. See [the letter push](../../sample-project/unsent-letter/README.md#try-a-flat-push) and [the cloud pan](../../sample-project/last-light/README.md#pan-the-cloud).

The VPS Fusion study remains separate. The CLI supports the modes in [timeline.js](../../cli/timeline.js).

## Fade a layer

`ANM-opacity` adds `dOpacity` to the target's saved `opacity` over the clip, then holds the final value through the scene end. For a full fade from 1 to 0, use `dOpacity=-1`. The starting and ending values must remain within the target's declared bounds. The target must expose a numeric `opacity` property. For example, `NODE-composite` fades its foreground contribution and keeps the faded value after the clip.
