# Critter Buddy

A pixel critter that lives on your Windows desktop and acts out what [Claude Code](https://claude.com/claude-code) is doing:
it reads when Claude reads, types when Claude edits, works a little terminal when Claude runs commands, and
raises the alarm when Claude takes control of your PC. When Claude is idle, it lives its own little life,
and you can chat with it.

## Requirements
- Windows 10/11
- [Node.js](https://nodejs.org) 18+
- Claude Code installed and signed in (for the reactions and the chat)

## Install
```powershell
npm install              # downloads Electron and creates "Critter Buddy.exe"
npm run install-hooks    # connects Claude Code (adds hooks to ~/.claude/settings.json, keeps a backup)
npm run shortcut         # optional: desktop shortcut with the critter icon
```
Then start it with the shortcut, `start-critter.vbs` (no console window) or `npm start`.

To disconnect from Claude Code: `npm run uninstall-hooks`.

## Using it
- Drag it anywhere (it always stays on screen). Click to pet it, double-click to make it jump, pet it 5 times quickly to make it dance.
- Right-click it or the tray icon for the menu: chat, hide/show, "Do something", play any animation, simulate a Claude session,
  size, speech bubble, chat options, **Start with Windows**, reset position, quit. Left-click the tray icon to hide/show.
- Launching it again while it runs brings the critter back into view.

## What it does when Claude...
| Claude Code event | Critter |
|---|---|
| session starts | hops and waves "Hi!" |
| you send a prompt | perks up, then thinks (hand on chin, "..."); paces around on long thinks |
| Read / notebook / page reads | reads a book, eyes scan the lines, pages flip |
| Glob / Grep / web search / browsing | searches with a magnifying glass |
| Edit / Write | types on a laptop, code bits fly out |
| Bash / PowerShell | works at a little terminal with scrolling output |
| Task / Agent (sub-agents) | two mini critters scurry around |
| TodoWrite / plan | ticks boxes on a clipboard |
| Claude takes control of your PC (computer use) | red "!" alert, then holds a camera / mouse / keyboard depending on the action, eyes follow the real cursor, a red light blinks |
| Claude gives your PC back | winks "Done with your PC" (or "Done! Your PC is all yours" when it finishes) |
| a tool fails | X eyes and dizzy stars, then back to work |
| needs permission / asks a question | bounces, waves and shows "!" |
| context compaction | squishes down and pops back |
| turn finishes | cheers (or confetti and "All done! (2m 14s)" if the turn was long) |
| session ends | waves bye |

**Computer use tip:** while Claude controls your PC, Windows apps you haven't approved are hidden. Approve
**Critter Buddy** in the permission dialog too, and it stays visible so you can watch it react.

### Several Claude windows
Each Claude Code session is tracked separately. The critter shows the session that needs you first
(permission / question), then one controlling your PC, otherwise the most recently active one; a `+1` badge means
another session is busy too. If a session goes quiet for a long time (for example you pressed Esc, which sends no
"finished" event), it counts as idle again after 5 minutes of thinking or 15 minutes of anything else.

## Its own little life
When Claude isn't busy it waters a plant (that blooms), snacks on a cookie, has a coffee, chases butterflies,
plays ball, builds a block tower (that falls over), paints, blows bubbles, juggles, sweeps, exercises, goes fishing,
reads, and at night looks at the stars. In between it blinks, looks around, wanders, and its eyes follow your mouse.

Three needs steer it (shown at the top of the right-click menu): **energy** (yawns and naps when low, sooner at night),
**food** (snacks when hungry) and **fun** (plays more when bored; petting helps). Pick a hobby yourself under "Do something".
Picking it up while it sleeps keeps it asleep (it dangles, snoring); shake it and it wakes up groggy.

## Chat
Press **Ctrl+Shift+Space** (or right-click > Chat with Critter) to open a small chat window. Messages go to your
installed Claude Code (`claude -p`, Haiku by default, Sonnet in the Chat menu) running in an empty folder with no file
or shell tools. It remembers the conversation until you press **+**.
- **Web search** uses a `duckduckgo` MCP server from your `~/.claude.json`, if you have one (toggle in the Chat menu).
- **Voice input** (mic button) uses Windows' offline speech recognition; pick the language under Chat > Voice language.
  Languages come from Windows' speech packs (Settings > Time & language > Language & region).
- **Read aloud** (speaker button) uses Windows voices.

## How it works
```
Claude Code ──hook──► ~/.claude/critter-buddy-hook.js ──HTTP POST──► main.js (127.0.0.1:47321) ──► index.html (the critter)
```
- `install-hooks.js` adds `async` command hooks for 11 Claude Code events. Claude starts them in the background and
  never waits; if the app is closed they exit silently. Events are time-stamped so out-of-order ones are dropped.
- `main.js` is the Electron main process: a transparent, click-through, always-on-top window, the localhost event
  server (it keeps only the fields the critter needs, never file contents), tray, menus and window clamping.
- `index.html` draws everything on a canvas in code (no image files) and decides what the critter does.
- `chat-main.js` / `chat.html` run the chat; `listen.ps1` does speech-to-text with `System.Speech`.

## Development
`npm run debug` starts it with `CRITTER_DEBUG=1`, which adds local-only test endpoints
(`/snap` window screenshot, `/demo`, `/state`, `/eval`, `/send`, `/click`, `/chat-send`, `/xchat`). Never enabled otherwise.
