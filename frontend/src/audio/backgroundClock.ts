/**
 * Background-resilient audio scheduler clock.
 *
 * Browsers pause `requestAnimationFrame` completely (0 Hz) and throttle main-thread
 * `setInterval` to >=1000ms when a tab is hidden. Running the tick inside a lightweight
 * inline Web Worker keeps Web Audio lookahead scheduling steady in background tabs,
 * and an immediate `visibilitychange` hook tops up the extended lookahead buffer the
 * instant the user switches tabs.
 */
export function startBackgroundAudioClock(onTick: () => void, intervalMs = 40): () => void {
  let worker: Worker | null = null;
  let workerUrl: string | null = null;
  let fallbackTimer: number | null = null;

  const safeTick = () => {
    try {
      onTick();
    } catch {
      // keep clock alive
    }
  };

  try {
    const src = `
      let timer = null;
      self.onmessage = function(e) {
        if (e.data === 'start') {
          if (timer !== null) clearInterval(timer);
          timer = setInterval(function() { self.postMessage(0); }, ${Math.max(15, Math.round(intervalMs))});
        } else if (e.data === 'stop') {
          if (timer !== null) { clearInterval(timer); timer = null; }
        }
      };
    `;
    const blob = new Blob([src], { type: 'application/javascript' });
    workerUrl = URL.createObjectURL(blob);
    worker = new Worker(workerUrl);
    worker.onmessage = safeTick;
    worker.onerror = () => {
      if (fallbackTimer === null) {
        fallbackTimer = window.setInterval(safeTick, intervalMs);
      }
    };
    worker.postMessage('start');
  } catch {
    fallbackTimer = window.setInterval(safeTick, intervalMs);
  }

  // Trigger an immediate scheduling pass right as the user hides/shows the tab
  const onVisibilityChange = () => {
    safeTick();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  return () => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
    if (worker) {
      try {
        worker.postMessage('stop');
        worker.terminate();
      } catch {
        // ignore
      }
      worker = null;
    }
    if (workerUrl) {
      URL.revokeObjectURL(workerUrl);
      workerUrl = null;
    }
    if (fallbackTimer !== null) {
      window.clearInterval(fallbackTimer);
      fallbackTimer = null;
    }
  };
}
