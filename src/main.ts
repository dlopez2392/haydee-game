import { Game } from './game/game';
import { CubeView } from './game/view';

async function main(): Promise<void> {
  const canvas = document.getElementById('stage') as HTMLCanvasElement;
  const view = new CubeView(canvas);
  const params = new URLSearchParams(location.search);
  // ?renderer=webgl forces the WebGL 2 backend, to compare it against WebGPU on a device.
  await view.init(params.get('renderer') === 'webgl');

  const game = new Game(view);
  // Test and comparison switches; they do not change saved settings.
  if (params.has('reduce-motion')) view.reduceMotion = params.get('reduce-motion') !== '0';
  const quality = params.get('quality');
  if (quality === 'low' || quality === 'high') {
    game.autoQuality = false;
    view.setQuality(quality);
  }
  if (params.has('unlock')) game.unlockAll = true;

  (window as unknown as { __meltcube: unknown }).__meltcube = game.debug();

  game.showHome();
  if (params.has('level')) {
    game.unlockAll = true;
    await game.playJourney(Number(params.get('level')));
  } else if (params.has('daily')) {
    await game.playDaily(params.get('daily') || undefined);
  }

  let last = performance.now();
  let skip = false;
  const loop = (now: number): void => {
    requestAnimationFrame(loop);
    // When nothing is moving, draw every other frame: the idle cube does not need 60 fps.
    skip = game.resting && !skip;
    if (skip) return;
    const real = now - last;
    last = now;
    if (!game.resting) game.frameMs += (real - game.frameMs) * 0.1; // uncapped, for performance checks
    game.frame(Math.min(50, real), game.resting ? 0 : real);
  };
  requestAnimationFrame(loop);

  // Offline support. Service workers are unavailable in some embedded frames; that is fine.
  // The wrapped-asset build is for hosts that embed the page, so it does not register one.
  if (import.meta.env.PROD && import.meta.env.VITE_WRAPPED_ASSETS !== '1' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  document.body.insertAdjacentHTML(
    'beforeend',
    `<pre style="position:fixed;inset:0;margin:0;padding:16px;background:#200;color:#fff;white-space:pre-wrap">Failed to start: ${String(err)}</pre>`,
  );
});
