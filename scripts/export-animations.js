// Renders every critter animation from index.html to PNG frames, frame by frame,
// in headless Chromium, with a fixed random seed so each run gives the same frames.
//
//   node scripts/export-animations.js [outDir] [--fps 25] [--u 7]
//   python3 scripts/encode-animations.py [outDir]     (GIF, WebP, sprite sheets)
//
// Needs Playwright with Chromium (npm i -D playwright && npx playwright install chromium).
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : def; };
const FPS = +opt('--fps', 25);
const U = +opt('--u', 7);                       // screen px per unit, as in the app (?u=)
const OUT = path.resolve(args[0] || path.join(__dirname, '..', 'exports', 'animations'));
const FRAMES = path.join(OUT, 'frames');

const LOOP_MS = 6000;                           // how much of a looping animation to record
const LOOP_OVERRIDE = { thinking: 12000, dance: 3200, sleep: 5400, heldAsleep: 6000 };   // thinking starts pacing after 7 s
const MAX_MS = 15000;                           // safety cap for animations that end by themselves (walk)
const REMOTE_VARIANTS = ['click', 'move', 'scroll', 'type', 'look'];   // "Claude controls your PC"

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 0;     // stop the app's own loop: we drive time ourselves
    let seed = 12345;                           // deterministic Math.random
    Math.random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'index.html') + `?u=${U}&bubble=0`);

  const names = await page.evaluate(() => Object.keys(A));
  const jobs = [];
  for (const name of names) {
    if (name === 'remote') REMOTE_VARIANTS.forEach(v => jobs.push({ name, variant: v, file: `remote-${v}` }));
    else jobs.push({ name, file: name });
  }

  fs.rmSync(FRAMES, { recursive: true, force: true });
  const manifest = { source: 'index.html', fps: FPS, unit: U, width: 0, height: 0, animations: [] };
  for (const job of jobs) {
    const res = await page.evaluate(({ job, FPS, LOOP_MS, LOOP_OVERRIDE, MAX_MS }) => {
      const dt = 1000 / FPS;
      STAGE.x = job.name === 'home' ? STW / 2 - 12 : STW / 2;   // 'home' walks back to the middle
      if (job.variant) remoteVariant = job.variant;
      Object.assign(needs, { energy: 0.85, hunger: 0.3, fun: 0.6 });
      play(job.name);
      const b = run.b, loop = !!b.loop;
      const length = loop ? (LOOP_OVERRIDE[job.name] || LOOP_MS) : (b.dur || MAX_MS);
      const frames = [];
      for (;;) {
        G.clearRect(0, 0, cv.width, cv.height);
        const pose = b.pose(run.t, run);
        if (b.track && pose.eyeDx == null) { pose.eyeDx = 0; pose.eyeDy = 0; }
        drawChar(STAGE.x, GROUND, pose);
        frames.push(cv.toDataURL('image/png').split(',')[1]);
        run.t += dt;
        const done = b.update && b.update(dt, run);
        if (done || run.t >= length) break;
      }
      return { frames, loop, width: cv.width, height: cv.height };
    }, { job, FPS, LOOP_MS, LOOP_OVERRIDE, MAX_MS });

    const dir = path.join(FRAMES, job.file);
    fs.mkdirSync(dir, { recursive: true });
    res.frames.forEach((b64, i) => fs.writeFileSync(path.join(dir, String(i).padStart(4, '0') + '.png'), Buffer.from(b64, 'base64')));
    manifest.width = res.width; manifest.height = res.height;
    manifest.animations.push({ name: job.file, anim: job.name, ...(job.variant && { variant: job.variant }),
      loop: res.loop, frames: res.frames.length, durationMs: Math.round(res.frames.length * 1000 / FPS) });
    console.log(`${job.file.padEnd(14)} ${String(res.frames.length).padStart(4)} frames${res.loop ? '  (loop)' : ''}`);
  }
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  await browser.close();
  console.log(`\n${manifest.animations.length} animations -> ${FRAMES}`);
})().catch(e => { console.error(e); process.exit(1); });
