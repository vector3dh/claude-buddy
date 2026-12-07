# Critter Buddy animations

Every animation from `index.html`, rendered at 25 fps on the full 448x238 stage (7 px per unit, as in the app). Looping animations are recorded for a few seconds; the speech bubble is not included (it is HTML on top of the canvas).

- `gif/`: GIFs on a dark background
- `webp/`: animated WebP with transparency
- `sheets/`: transparent PNG sprite sheets, frame size and grid in `manifest.json`

Regenerate with `node scripts/export-animations.js && python3 scripts/encode-animations.py`.

## Idle & fidgets

| Animation | Preview | Frames | Length |
|---|---|---|---|
| `idle` | <img src="gif/idle.gif" width="224"> | 150 | 6.0 s (loop) |
| `blink` | <img src="gif/blink.gif" width="224"> | 18 | 0.7 s |
| `look` | <img src="gif/look.gif" width="224"> | 70 | 2.8 s |
| `scuttle` | <img src="gif/scuttle.gif" width="224"> | 50 | 2.0 s |
| `stretch` | <img src="gif/stretch.gif" width="224"> | 45 | 1.8 s |
| `walk` | <img src="gif/walk.gif" width="224"> | 52 | 2.1 s |
| `home` | <img src="gif/home.gif" width="224"> | 25 | 1.0 s |
| `jump` | <img src="gif/jump.gif" width="224"> | 24 | 1.0 s |
| `spin` | <img src="gif/spin.gif" width="224"> | 28 | 1.1 s |

## Emotions & reactions

| Animation | Preview | Frames | Length |
|---|---|---|---|
| `hello` | <img src="gif/hello.gif" width="224"> | 55 | 2.2 s |
| `cheer` | <img src="gif/cheer.gif" width="224"> | 45 | 1.8 s |
| `wink` | <img src="gif/wink.gif" width="224"> | 33 | 1.3 s |
| `love` | <img src="gif/love.gif" width="224"> | 45 | 1.8 s |
| `dance` | <img src="gif/dance.gif" width="224"> | 80 | 3.2 s (loop) |
| `celebrate` | <img src="gif/celebrate.gif" width="224"> | 60 | 2.4 s |
| `surprised` | <img src="gif/surprised.gif" width="224"> | 35 | 1.4 s |
| `sad` | <img src="gif/sad.gif" width="224"> | 80 | 3.2 s |
| `angry` | <img src="gif/angry.gif" width="224"> | 55 | 2.2 s |
| `hurt` | <img src="gif/hurt.gif" width="224"> | 38 | 1.5 s |
| `perk` | <img src="gif/perk.gif" width="224"> | 17 | 0.7 s |
| `bye` | <img src="gif/bye.gif" width="224"> | 50 | 2.0 s |
| `alert` | <img src="gif/alert.gif" width="224"> | 50 | 2.0 s |

## Working (Claude Code activity)

| Animation | Preview | Frames | Length |
|---|---|---|---|
| `thinking` | <img src="gif/thinking.gif" width="224"> | 300 | 12.0 s (loop) |
| `reading` | <img src="gif/reading.gif" width="224"> | 150 | 6.0 s (loop) |
| `searching` | <img src="gif/searching.gif" width="224"> | 150 | 6.0 s (loop) |
| `typing` | <img src="gif/typing.gif" width="224"> | 150 | 6.0 s (loop) |
| `terminal` | <img src="gif/terminal.gif" width="224"> | 150 | 6.0 s (loop) |
| `planning` | <img src="gif/planning.gif" width="224"> | 150 | 6.0 s (loop) |
| `delegate` | <img src="gif/delegate.gif" width="224"> | 150 | 6.0 s (loop) |
| `loading` | <img src="gif/loading.gif" width="224"> | 150 | 6.0 s (loop) |
| `tinker` | <img src="gif/tinker.gif" width="224"> | 150 | 6.0 s (loop) |
| `compact` | <img src="gif/compact.gif" width="224"> | 150 | 6.0 s (loop) |
| `attention` | <img src="gif/attention.gif" width="224"> | 150 | 6.0 s (loop) |
| `talking` | <img src="gif/talking.gif" width="224"> | 150 | 6.0 s (loop) |
| `listening` | <img src="gif/listening.gif" width="224"> | 150 | 6.0 s (loop) |

## Controlling your PC

| Animation | Preview | Frames | Length |
|---|---|---|---|
| `remote-click` | <img src="gif/remote-click.gif" width="224"> | 150 | 6.0 s (loop) |
| `remote-move` | <img src="gif/remote-move.gif" width="224"> | 150 | 6.0 s (loop) |
| `remote-scroll` | <img src="gif/remote-scroll.gif" width="224"> | 150 | 6.0 s (loop) |
| `remote-type` | <img src="gif/remote-type.gif" width="224"> | 150 | 6.0 s (loop) |
| `remote-look` | <img src="gif/remote-look.gif" width="224"> | 150 | 6.0 s (loop) |

## Its own little life

| Animation | Preview | Frames | Length |
|---|---|---|---|
| `water` | <img src="gif/water.gif" width="224"> | 238 | 9.5 s |
| `snack` | <img src="gif/snack.gif" width="224"> | 170 | 6.8 s |
| `coffee` | <img src="gif/coffee.gif" width="224"> | 190 | 7.6 s |
| `butterfly` | <img src="gif/butterfly.gif" width="224"> | 275 | 11.0 s |
| `ball` | <img src="gif/ball.gif" width="224"> | 313 | 12.5 s |
| `blocks` | <img src="gif/blocks.gif" width="224"> | 275 | 11.0 s |
| `paint` | <img src="gif/paint.gif" width="224"> | 288 | 11.5 s |
| `bubbles` | <img src="gif/bubbles.gif" width="224"> | 213 | 8.5 s |
| `juggle` | <img src="gif/juggle.gif" width="224"> | 195 | 7.8 s |
| `stargaze` | <img src="gif/stargaze.gif" width="224"> | 350 | 14.0 s |
| `yawn` | <img src="gif/yawn.gif" width="224"> | 70 | 2.8 s |
| `sweep` | <img src="gif/sweep.gif" width="224"> | 213 | 8.5 s |
| `exercise` | <img src="gif/exercise.gif" width="224"> | 180 | 7.2 s |
| `fishing` | <img src="gif/fishing.gif" width="224"> | 225 | 9.0 s |
| `readBook` | <img src="gif/readBook.gif" width="224"> | 250 | 10.0 s |

## Sleep & handling

| Animation | Preview | Frames | Length |
|---|---|---|---|
| `sleep` | <img src="gif/sleep.gif" width="224"> | 135 | 5.4 s (loop) |
| `held` | <img src="gif/held.gif" width="224"> | 150 | 6.0 s (loop) |
| `drop` | <img src="gif/drop.gif" width="224"> | 12 | 0.5 s |
| `heldAsleep` | <img src="gif/heldAsleep.gif" width="224"> | 150 | 6.0 s (loop) |
| `dropAsleep` | <img src="gif/dropAsleep.gif" width="224"> | 13 | 0.5 s |
| `groggy` | <img src="gif/groggy.gif" width="224"> | 65 | 2.6 s |
