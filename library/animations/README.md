# Reusable Animations

Each `animation.json` declares tracks with a target property key, a mode and an amount property on the animation. See [grain flicker](ANM-grain-flicker/animation.json) and [rotation](ANM-rotate/animation.json).

`start` is inclusive and `duration` counts frames. Linear tracks add the specified amount between first and last samples. A single frame samples the start. Random offset adds a rounded displacement within the specified range. Random scale attenuates the base value by up to the given fraction. The interval, seed, channel and absolute frame determine each held value. Outside a clip the base property applies. Overlapping writers on a property are rejected.

The VPS Fusion study remains separate. The CLI supports the modes in [timeline.js](../../cli/timeline.js).
