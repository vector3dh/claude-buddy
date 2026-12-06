// Gives the app its own executable name ("Critter Buddy.exe") next to Electron's.
// Windows then shows "Critter Buddy" instead of "electron" — e.g. in the computer-use
// permission dialog, so you can approve it and keep the critter visible while Claude controls the PC.
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'node_modules', 'electron', 'dist');
const src = path.join(dist, 'electron.exe');
const dst = path.join(dist, 'Critter Buddy.exe');

if (process.platform !== 'win32') process.exit(0);
if (!fs.existsSync(src)) {
  console.warn('[critter-buddy] electron.exe not found yet; run `node node_modules/electron/install.js` then `npm run postinstall`.');
  process.exit(0);
}
try {
  fs.copyFileSync(src, dst);
  console.log('[critter-buddy] created', dst);
} catch (e) {
  console.warn('[critter-buddy] could not create Critter Buddy.exe (is it running?):', e.message);
}
