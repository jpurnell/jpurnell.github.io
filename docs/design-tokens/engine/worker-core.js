// The logic of the Worker, separate from the Worker global so Node can test it: a handler for the three messages the page
// sends, and the serialisation of errors into data that survives `postMessage`.
//
// Page to Worker:  { type: 'init', id, options }   load the engine         -> { type: 'ready', id, engine, bytes, integrity, timings }
//                  { type: 'call', id, request, args }                     -> { type: 'result', id, response, exitCode, memoryBytes, timings }
// Any failure answers { type: 'error', id, error } where `error` is `serializeError`'s output. The id correlates the answer.
import { CallError } from './design-tokens-web.js';

const FIELDS = ['status', 'expected', 'actual', 'exitCode', 'call', 'stdout'];

/** An error as plain data: name, kind, message, and whichever of the loader's detail fields it has. */
export function serializeError(error) {
  if (error && typeof error === 'object' && typeof error.kind === 'string' && (error.name === 'LoadError' || error.name === 'CallError')) {
    const data = { name: error.name, kind: error.kind, message: error.message };
    for (const field of FIELDS) if (error[field] !== undefined) data[field] = error[field];
    return data;
  }
  return { name: error?.name ?? 'Error', kind: 'unknown', message: error?.message ?? String(error) };
}

/**
 * @param {object} options
 * @param {(options: object) => Promise<object>} options.load builds the engine; the loader's `load`
 * @param {(message: object) => void} options.post sends a message to the page
 * @returns {(message: object) => Promise<void>} handles one message from the page; never rejects
 */
export function createHandler({ load, post }) {
  let engine = null;
  return async function handle(message) {
    const id = message?.id;
    try {
      switch (message?.type) {
        case 'init': {
          engine = null;
          engine = await load(message.options ?? {});
          post({ type: 'ready', id, engine: engine.engine, bytes: engine.bytes, integrity: engine.integrity, timings: engine.timings });
          break;
        }
        case 'call': {
          if (!engine) throw new CallError('notReady', 'the engine is not loaded; send init first');
          const result = await engine.call(message.request, { args: message.args ?? [] });
          post({ type: 'result', id, ...result });
          break;
        }
        default:
          throw new CallError('protocol', `unknown message type ${JSON.stringify(message?.type)}`);
      }
    } catch (error) {
      post({ type: 'error', id, error: serializeError(error) });
    }
  };
}
