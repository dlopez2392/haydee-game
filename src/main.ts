import { type Level } from './core/generator';
import { Game } from './game/game';
import { CubeView } from './game/view';
import pack from './levels/pack.json';

async function main(): Promise<void> {
  const canvas = document.getElementById('stage') as HTMLCanvasElement;
  const view = new CubeView(canvas);
  await view.init();

  const game = new Game(view, pack as Level[]);
  const params = new URLSearchParams(location.search);
  let start = 0;
  try {
    start = Number(localStorage.getItem('meltcube.greybox.level') ?? 0) || 0;
  } catch {
    // No storage: start at level 1.
  }
  if (params.has('level')) start = Number(params.get('level')) - 1;
  game.loadLevel(start);

  (window as unknown as { __meltcube: unknown }).__meltcube = game.debug();

  let last = performance.now();
  const loop = (now: number): void => {
    const dt = Math.min(50, now - last);
    last = now;
    game.frame(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

main().catch((err) => {
  console.error(err);
  document.body.insertAdjacentHTML(
    'beforeend',
    `<pre style="position:fixed;inset:0;margin:0;padding:16px;background:#200;color:#fff;white-space:pre-wrap">Failed to start: ${String(err)}</pre>`,
  );
});
