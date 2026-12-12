// The page's side of Worker mode: one object with the same `call` as the loader's engine, backed by a Worker when the browser
// has module workers and by the main thread when it does not.
//
//   const client = createClient();
//   await client.ready;                       // resolves with { engine, bytes, integrity, timings }; client.mode is 'worker' or 'main'
//   const { response } = await client.call({ version: 1, operation: 'emit', themeID: 'platinum' }, { timeoutMs: 20000 });
//
// A Worker runs one call at a time and a running call cannot be interrupted from inside, so a timeout or an abort ends the call by
// terminating the Worker and starting a fresh one for the next call (a recompile of about 20 to 100 ms; the module comes from the
// HTTP cache). Any other call queued in that Worker is cancelled with a message saying so. In main-thread mode a call runs to the
// end on the page's thread: the timeout and the signal cannot interrupt it, which is the reason to prefer the Worker.
import { load as defaultLoad, LoadError, CallError } from './design-tokens-web.js';

const FIELDS = ['status', 'expected', 'actual', 'exitCode', 'call', 'stdout'];

function rehydrate(data) {
  const details = {};
  for (const field of FIELDS) if (data[field] !== undefined) details[field] = data[field];
  return data.name === 'LoadError' ? new LoadError(data.kind, data.message, details) : new CallError(data.kind, data.message, details);
}

/**
 * @param {object} [options]
 * @param {string|URL} [options.workerURL] default `design-tokens-web.worker.js` next to this file
 * @param {typeof Worker} [options.Worker] injectable for tests; default the global
 * @param {object} [options.options] passed to the loader's `load` (`manifestURL`, `base`); must survive `postMessage`
 * @param {'auto'|'worker'|'main'} [options.mode] `auto` falls back to the main thread if the Worker cannot start
 * @param {number} [options.timeoutMs] default per-call timeout (default 120000); a call can pass its own
 * @param {Function} [options.load] the loader, for main-thread mode; injectable for tests
 */
export function createClient({ workerURL = new URL('./design-tokens-web.worker.js', import.meta.url), Worker = globalThis.Worker,
  options = {}, mode = 'auto', timeoutMs = 120_000, load = defaultLoad } = {}) {
  let terminated = false;
  let currentMode = null;
  let fallbackReason;
  let mainEngine = null;
  let current = null; // the live Worker entry
  let nextID = 1;
  const pending = new Map(); // id -> { resolve, reject, entry, timer, signal, onAbort }

  function settle(record) {
    clearTimeout(record.timer);
    if (record.signal && record.onAbort) record.signal.removeEventListener('abort', record.onAbort);
  }

  /** Ends a Worker and rejects everything pending in it, each with the reason `reasonFor` gives for that call. */
  function kill(entry, reasonFor) {
    entry.dead = true;
    try { entry.worker.terminate(); } catch { /* already gone */ }
    for (const [id, record] of [...pending]) {
      if (record.entry !== entry) continue;
      pending.delete(id);
      settle(record);
      record.reject(reasonFor(record));
    }
  }

  function spawn() {
    let worker;
    try {
      worker = new Worker(workerURL, { type: 'module' });
    } catch (error) {
      return Promise.reject(new CallError('worker', `could not start the Worker: ${error?.message ?? error}`, { cause: error }));
    }
    const entry = { worker, dead: false, ready: null };
    entry.ready = new Promise((resolve, reject) => {
      entry.resolve = resolve;
      entry.reject = reject;
    });
    worker.onmessage = ({ data }) => {
      if (entry.dead) return;
      if (data.id === 0) {
        if (data.type === 'ready') entry.resolve({ engine: data.engine, bytes: data.bytes, integrity: data.integrity, timings: data.timings });
        else entry.reject(rehydrate(data.error));
        return;
      }
      const record = pending.get(data.id);
      if (!record) return; // answered after it was cancelled
      pending.delete(data.id);
      settle(record);
      if (data.type === 'result') record.resolve({ response: data.response, exitCode: data.exitCode, memoryBytes: data.memoryBytes, timings: data.timings });
      else record.reject(rehydrate(data.error));
    };
    worker.onerror = (event) => {
      const message = event?.message ?? 'unknown error';
      if (!entry.dead) {
        entry.reject(new CallError('worker', `the Worker failed to start: ${message}`));
        kill(entry, () => new CallError('worker', `the Worker failed: ${message}`));
      }
    };
    entry.ready.catch(() => {});
    worker.postMessage({ type: 'init', id: 0, options });
    current = entry;
    return entry.ready.then((info) => ({ info, entry }));
  }

  const useMain = async () => {
    currentMode = 'main';
    mainEngine = await load(options);
    return { engine: mainEngine.engine, bytes: mainEngine.bytes, integrity: mainEngine.integrity, timings: mainEngine.timings };
  };

  const ready = (async () => {
    if (mode === 'main') return useMain();
    if (typeof Worker !== 'function') {
      if (mode === 'worker') throw new CallError('worker', 'this environment has no Worker');
      fallbackReason = 'this environment has no Worker constructor';
      return useMain();
    }
    currentMode = 'worker';
    try {
      return (await spawn()).info;
    } catch (error) {
      if (mode === 'auto' && error instanceof CallError && error.kind === 'worker') {
        fallbackReason = error.message;
        return useMain();
      }
      throw error;
    }
  })();
  ready.catch(() => {});

  async function call(request, { args = [], timeoutMs: limit = timeoutMs, signal } = {}) {
    const refused = () => new CallError('terminated', 'the client was terminated');
    if (terminated) throw refused();
    if (signal?.aborted) throw new CallError('cancelled', 'the call was aborted before it was sent');
    await ready;
    if (terminated) throw refused();
    if (currentMode === 'main') return mainEngine.call(request, { args });

    if (!current || current.dead) await spawn();
    const entry = current;
    return new Promise((resolve, reject) => {
      const id = nextID++;
      const record = { resolve, reject, entry, signal };
      const others = () => new CallError('cancelled', 'cancelled because the Worker was restarted for another call');
      record.timer = setTimeout(() => kill(entry, (r) => (r === record
        ? new CallError('timeout', `the call took longer than ${limit} ms; the Worker was restarted`) : others())), limit);
      if (signal) {
        record.onAbort = () => kill(entry, (r) => (r === record
          ? new CallError('cancelled', 'the call was aborted; the Worker was restarted') : others()));
        signal.addEventListener('abort', record.onAbort, { once: true });
      }
      pending.set(id, record);
      entry.worker.postMessage({ type: 'call', id, request, args });
    });
  }

  return {
    ready,
    call,
    /** `'worker'` or `'main'`; `null` until it is decided. */
    get mode() { return currentMode; },
    /** Why `auto` mode is on the main thread, when it fell back; otherwise `undefined`. */
    get fallbackReason() { return fallbackReason; },
    /** Stops the Worker and refuses later calls. */
    terminate() {
      terminated = true;
      if (current && !current.dead) kill(current, () => new CallError('terminated', 'the client was terminated'));
    },
  };
}
