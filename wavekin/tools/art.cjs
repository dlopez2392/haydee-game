/** Icons and key art straight from the game: node tools/art.cjs <url> */
const { chromium } = require('playwright'); const { execFileSync } = require('child_process');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 2 });
  await p.goto(`${process.argv[2]}/?debug&quality=ultra&sw=0`); await p.waitForFunction(() => window.wk); await p.addStyleTag({ content: '#ui,#boot{display:none!important}' });
  await p.evaluate(() => { wk.freeze(true); const r = wk.pipe.render; wk.pipe.render = () => {}; for (let i = 0; i < 78; i++) wk.advance(1 / 60); wk.pipe.render = function (s, c, f) { c.fov = 27; c.updateProjectionMatrix(); r.call(this, s, c, f); }; wk.advance(1 / 60); });
  const out = `${__dirname}/../public/icons`; await p.screenshot({ path: `${out}/icon-512.png` });
  execFileSync('python3', ['-c', `from PIL import Image\nim=Image.open('${out}/icon-512.png').convert('RGB')\nfor n in (512,192,180): im.resize((n,n),Image.LANCZOS).quantize(256,dither=1).save(f'${out}/icon-{n}.png',optimize=True)`]); await b.close();
})();
