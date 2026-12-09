// Screenshot the world without a web server.
// node preview.cjs [--extras a.js,b.js|none] [--only file.js] [--phase 0.5] [--out shot.png] [--wait 4000]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const root = '/home/user/crew-studio';
const a = process.argv.slice(2), arg = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const types = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png' };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  await p.route('http://pool.local/**', r => {
    const f = path.join(root, decodeURIComponent(new URL(r.request().url()).pathname));
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, contentType: types[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const q = new URLSearchParams();
  if (arg('only')) q.set('only', arg('only'));
  if (arg('extras')) q.set('extras', arg('extras')); if (arg('weather')) q.set('weather', arg('weather')); if (arg('wt')) q.set('wt', arg('wt'));
  q.set('phase', arg('phase', '0.42'));
  await p.goto('http://pool.local/archipelago/index.html?' + q);
  await p.waitForTimeout(+arg('wait', 5000));
  const out = arg('out', 'preview.png');
  await p.screenshot({ path: out });
  console.log('saved', out); console.log(errs.length ? errs.join('\n') : 'no console errors');
  await b.close();
})();
