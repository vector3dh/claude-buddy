// Adds (or with --uninstall removes) Critter Buddy hooks in ~/.claude/settings.json.
// The relay script is copied to ~/.claude/critter-buddy-hook.js so it keeps working wherever this folder lives.
const fs = require('fs'), path = require('path'), os = require('os');
const dir = path.join(os.homedir(), '.claude');
const file = path.join(dir, 'settings.json');
const relay = path.join(dir, 'critter-buddy-hook.js');
const MARK = 'critter-buddy-hook.js';
const EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure',
                'PermissionRequest', 'Notification', 'Stop', 'SubagentStop', 'PreCompact', 'SessionEnd'];
const WITH_MATCHER = new Set(['PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PermissionRequest']);
const uninstall = process.argv.includes('--uninstall');

const settings = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
// keep the very first backup (taken before Critter Buddy ever touched the file)
if (fs.existsSync(file) && !fs.existsSync(file + '.critter-backup')) fs.copyFileSync(file, file + '.critter-backup');

const hooks = settings.hooks || {};
// remove any previous Critter Buddy entries
for (const ev of Object.keys(hooks)) {
  if (!Array.isArray(hooks[ev])) continue;   // not ours, leave it alone
  hooks[ev] = hooks[ev].map(g => ({ ...g, hooks: (g.hooks || []).filter(h => !String(h.command || '').includes(MARK)) }))
                       .filter(g => g.hooks.length);
  if (!hooks[ev].length) delete hooks[ev];
}
if (!uninstall) {
  fs.copyFileSync(path.join(__dirname, 'hook.js'), relay);
  const command = `node "${relay.replace(/\\/g, '/')}"`;
  for (const ev of EVENTS) {
    // async: Claude doesn't wait for the relay. SessionEnd stays synchronous so it is sent before Claude exits.
    const hook = { type: 'command', command, timeout: 5 };
    if (ev !== 'SessionEnd') hook.async = true;
    const group = { hooks: [hook] };
    if (WITH_MATCHER.has(ev)) group.matcher = '*';
    (hooks[ev] ||= []).push(group);
  }
} else if (fs.existsSync(relay)) fs.unlinkSync(relay);

if (Object.keys(hooks).length) settings.hooks = hooks; else delete settings.hooks;
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(file, JSON.stringify(settings, null, 2) + '\n');
console.log(uninstall ? 'Critter Buddy hooks removed.' : `Critter Buddy hooks installed for ${EVENTS.length} events.`);
if (fs.existsSync(file + '.critter-backup')) console.log('Backup of the previous settings: ' + file + '.critter-backup');
