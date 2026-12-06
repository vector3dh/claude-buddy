// Claude Code hook relay: forwards the hook's JSON (stdin) to Critter Buddy on localhost.
// Never blocks Claude: always exits 0, gives up after 400 ms if the app isn't running.
const http = require('http');
const ts = Date.now();   // taken first: lets the app put background (async) hooks back in order
let body = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', c => { if (body.length < 256 * 1024) body += c; });
process.stdin.on('end', () => {
  const req = http.request({ host: '127.0.0.1', port: 47321, path: '/event', method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Critter-Ts': String(ts), 'X-Critter-Chat': process.env.CRITTER_CHAT ? '1' : '0' }, timeout: 400 }, res => { res.resume(); res.on('end', () => process.exit(0)); });
  req.on('error', () => process.exit(0));
  req.on('timeout', () => { req.destroy(); process.exit(0); });
  req.end(body);
});
setTimeout(() => process.exit(0), 1500).unref();
