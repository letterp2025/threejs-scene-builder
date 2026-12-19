# Initial grain workflow evaluation

Windows development checkout, Node 24.14.1, Three.js 0.170.0, Playwright Core 1.56.0, 1920 × 1080 at 30 fps. Each CLI call ran in its own process. These are individual observations, including startup, without a comparison against other tools.

| Operation | Elapsed |
|---|---:|
| Search, inspect, create, add and validate combined | 0.86 s |
| First still PNG | 4.26 s |
| Change opacity from 0.024 to 0.035 | 0.17 s |
| Attach stepped flicker with a three-frame hold | 0.18 s |
| Revised frame 4 as a separate PNG | 9.13 s |
| Render frames 0 through 5 in one browser session | 4.30 s |

The still showed fine grain across the frame without visible stripes. Frame 4 had identical PNG bytes in the independent preview and sequence. This establishes repeatability for this sample on this machine. Browser startup and capture dominate this short workflow. Use a range to amortize startup.

The Windows desktop client compiled and launched with the demo graph argument. Interactive GUI review, creator approval and performance on a larger visual remain open. The desktop build depends on the source checkout. Timed output consists of PNG files and a receipt. Encoding and VPS workbench integration are separate steps.
