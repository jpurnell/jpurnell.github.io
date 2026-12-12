// The Worker: runs the engine off the page's main thread, so an emit that takes seconds on a phone does not freeze the page.
// Start it as a module worker: new Worker(new URL('./design-tokens-web.worker.js', import.meta.url), { type: 'module' }).
// The logic is in worker-core.js; this file only connects it to the Worker global, which Node cannot supply.
import { load } from './design-tokens-web.js';
import { createHandler } from './worker-core.js';

const handle = createHandler({ load, post: (message) => self.postMessage(message) });
self.onmessage = (event) => { handle(event.data); };
