// The loader for design-tokens-web: fetches the WebAssembly module named by a manifest, checks its hash, compiles it once, and
// answers requests by instantiating it afresh for each call. Pure ES module, no dependencies beyond ./wasi.js (our own).
//
//   const engine = await load();                                   // manifest.json next to this file
//   const { response } = await engine.call({ version: 1, operation: 'emit', themeID: 'platinum' });
//   applyCSS(response.css);                                        // in a page
//
// Everything that touches the network, the clock or the DOM is injectable, so Node tests drive the real module with a fake
// `fetch`. `call` runs the module on the calling thread and blocks it for the length of the emit (about 2.7 s for Platinum on an
// iPhone); `design-tokens-web.worker.js` runs it off the main thread.
import { createWasi, WasiUnsupportedError } from './wasi.js';

/** Loading failed. `kind` is one of `network`, `manifest`, `integrity`, `compile`. */
export class LoadError extends Error {
  constructor(kind, message, details = {}) {
    super(message, details.cause === undefined ? undefined : { cause: details.cause });
    this.name = 'LoadError';
    this.kind = kind;
    Object.assign(this, { status: details.status, expected: details.expected, actual: details.actual });
  }
}

/** A call failed. `kind` is one of `instantiate`, `trap`, `unsupported` (`call` names the WASI function), `exit` (`exitCode`),
 * `output` (the module wrote nothing, or something that is not JSON). `stdout` holds what the module wrote, as text. */
export class CallError extends Error {
  constructor(kind, message, details = {}) {
    super(message, details.cause === undefined ? undefined : { cause: details.cause });
    this.name = 'CallError';
    this.kind = kind;
    Object.assign(this, { exitCode: details.exitCode, call: details.call, stdout: details.stdout });
  }
}

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8');
const SHA384_PREFIX = 'sha384-';

const toBase64 = (bytes) => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return globalThis.btoa(binary);
};

/**
 * Loads the module named by a manifest.
 *
 * @param {object} [options]
 * @param {string|URL} [options.base] what a relative manifest URL resolves against; default this module's own URL
 * @param {string|URL} [options.manifestURL] default `manifest.json` next to `base`
 * @param {typeof fetch} [options.fetch]
 * @param {SubtleCrypto|null} [options.subtle] for the SHA-384 check; `null` where there is none (an insecure origin), in which
 *   case the check is left to `fetch`'s own `integrity` option and `engine.integrity` says so
 * @param {object} [options.WebAssembly] `compile` and `instantiate`, injectable for tests
 * @param {(options: object) => object} [options.wasi] builds the WASI for one call; default our own
 * @param {() => number} [options.now] milliseconds, default `performance.now`
 * @returns {Promise<{engine: string, bytes: number, integrity: 'subtle'|'fetch', timings: object,
 *   call: (request: string|object, options?: {args?: string[]}) => Promise<object>}>}
 */
export async function load({ base = import.meta.url, manifestURL, fetch = globalThis.fetch?.bind(globalThis),
  subtle = globalThis.crypto?.subtle ?? null, WebAssembly: wasm = globalThis.WebAssembly, wasi: makeWasi = createWasi,
  now = () => globalThis.performance.now() } = {}) {
  const manifestAt = new URL(manifestURL ?? 'manifest.json', base);

  const started = now();
  let manifest;
  try {
    const response = await fetch(manifestAt, { cache: 'no-cache', credentials: 'same-origin' });
    if (!response.ok) throw new LoadError('network', `the manifest ${manifestAt} answered ${response.status}`, { status: response.status });
    manifest = await response.json();
  } catch (error) {
    if (error instanceof LoadError) throw error;
    if (error instanceof SyntaxError) throw new LoadError('manifest', `the manifest ${manifestAt} is not JSON`, { cause: error });
    throw new LoadError('network', `could not fetch the manifest ${manifestAt}`, { cause: error });
  }
  const expected = manifest?.module?.integrity;
  if (typeof manifest?.module?.file !== 'string' || typeof expected !== 'string' || !expected.startsWith(SHA384_PREFIX)) {
    throw new LoadError('manifest', 'the manifest does not name a module file and a sha384 integrity value');
  }

  // The hash in the query makes the URL change with the module, so the host can cache it for good (see the dev server).
  const moduleURL = new URL(manifest.module.file, manifestAt);
  moduleURL.searchParams.set('v', expected.slice(SHA384_PREFIX.length, SHA384_PREFIX.length + 16));
  let bytes;
  try {
    const response = await fetch(moduleURL, { integrity: expected, credentials: 'same-origin' });
    if (!response.ok) throw new LoadError('network', `the module ${moduleURL} answered ${response.status}`, { status: response.status });
    bytes = new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    if (error instanceof LoadError) throw error;
    throw new LoadError('network', `could not fetch the module ${moduleURL} (a hash the browser rejects is reported as a failed fetch, so integrity may be the cause)`, { cause: error });
  }
  const fetched = now();

  let integrity = 'fetch';
  if (subtle) {
    const actual = SHA384_PREFIX + toBase64(new Uint8Array(await subtle.digest('SHA-384', bytes)));
    if (actual !== expected) {
      throw new LoadError('integrity', `the module's hash is ${actual}, the manifest says ${expected}`, { expected, actual });
    }
    integrity = 'subtle';
  }
  const hashed = now();

  let compiled;
  try {
    compiled = await wasm.compile(bytes);
  } catch (error) {
    throw new LoadError('compile', 'the module did not compile', { cause: error });
  }
  const done = now();

  const call = async (request, { args = [] } = {}) => {
    let text;
    if (typeof request === 'string') text = request;
    else if (request !== null && typeof request === 'object') text = JSON.stringify(request);
    else throw new TypeError('a request is a string of JSON or an object');

    const wasi = makeWasi({ args: ['design-tokens-web', ...args], stdin: encoder.encode(text) });
    const t0 = now();
    let instance;
    try {
      instance = await wasm.instantiate(compiled, wasi.imports);
    } catch (error) {
      throw new CallError('instantiate', 'the module could not be instantiated', { cause: error });
    }
    const t1 = now();
    let exitCode;
    try {
      exitCode = wasi.start(instance);
    } catch (error) {
      if (error instanceof WasiUnsupportedError) throw new CallError('unsupported', error.message, { call: error.call, cause: error });
      // The class of what was thrown is in the message because the cause does not survive a Worker's postMessage: a RangeError is the
      // engine's own call stack running out, a RuntimeError is the module (unreachable, out of bounds), and they have different fixes.
      throw new CallError('trap', `the module trapped: ${error?.name ?? 'Error'}: ${error?.message ?? error}`, { cause: error });
    }
    const t2 = now();
    const stdout = decoder.decode(wasi.stdout());
    if (exitCode !== 0) throw new CallError('exit', `the module exited with status ${exitCode}`, { exitCode, stdout });
    if (stdout === '') throw new CallError('output', 'the module wrote no output', { stdout });
    let response;
    try {
      response = JSON.parse(stdout);
    } catch (error) {
      throw new CallError('output', 'the module wrote output that is not JSON', { stdout, cause: error });
    }
    return {
      response,
      exitCode,
      memoryBytes: instance.exports.memory.buffer.byteLength,
      timings: { instantiateMs: t1 - t0, runMs: t2 - t1 },
    };
  };

  return {
    engine: manifest.engine,
    bytes: bytes.length,
    integrity,
    timings: { fetchMs: fetched - started, hashMs: subtle ? hashed - fetched : 0, compileMs: done - hashed },
    call,
  };
}

const sheets = new WeakMap(); // document -> Map(id -> CSSStyleSheet)

/**
 * Puts a stylesheet into a page, replacing what an earlier call with the same `id` put there.
 *
 * It adopts a constructable stylesheet where the browser has them (Chrome 73, Safari 16.4, Firefox 101) and otherwise falls
 * back to one `<style>` element. A page whose Content-Security-Policy has no `'unsafe-inline'` in `style-src` blocks that element
 * unless it is given the page's `nonce`; adopting a sheet through `replaceSync` is not blocked by that policy.
 *
 * This is the only part of the loader that touches the DOM. Node tests run it against a fake document; the real
 * `CSSStyleSheet`, `adoptedStyleSheets`, the CSP interaction and the cascade are exercised only by Web/verify.html in a browser.
 *
 * @param {string} css
 * @param {object} [options]
 * @param {Document} [options.document]
 * @param {string} [options.id] names the sheet, letters digits `_` `-`
 * @param {string} [options.nonce] for the `<style>` fallback under a strict CSP
 * @returns {'adopted'|'style-element'} which mechanism was used
 */
export function applyCSS(css, { document = globalThis.document, id = 'design-tokens-web', nonce } = {}) {
  if (typeof css !== 'string') throw new TypeError('css must be a string');
  if (!document) throw new TypeError('applyCSS needs a document');
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new TypeError('id may contain only letters, digits, _ and -');

  const Sheet = document.defaultView?.CSSStyleSheet;
  if (Array.isArray(document.adoptedStyleSheets) && typeof Sheet === 'function' && typeof Sheet.prototype.replaceSync === 'function') {
    let byID = sheets.get(document);
    if (!byID) { byID = new Map(); sheets.set(document, byID); }
    let sheet = byID.get(id);
    if (sheet) {
      sheet.replaceSync(css);
    } else {
      sheet = new Sheet();
      sheet.replaceSync(css);
      byID.set(id, sheet);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }
    return 'adopted';
  }

  let element = document.querySelector(`style[data-design-tokens-web="${id}"]`);
  if (!element) {
    element = document.createElement('style');
    element.setAttribute('data-design-tokens-web', id);
    if (nonce) element.setAttribute('nonce', nonce);
    document.head.appendChild(element);
  }
  element.textContent = css;
  return 'style-element';
}

/**
 * Takes out what `applyCSS` put into a page under `id`, so the cascade behaves as if it had never been applied.
 *
 * @param {string} id the id given to `applyCSS`
 * @param {object} [options]
 * @param {Document} [options.document]
 * @returns {boolean} whether there was anything to remove
 */
export function removeCSS(id = 'design-tokens-web', { document = globalThis.document } = {}) {
  if (!document) throw new TypeError('removeCSS needs a document');
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new TypeError('id may contain only letters, digits, _ and -');
  let removed = false;
  const byID = sheets.get(document);
  const sheet = byID?.get(id);
  if (sheet) {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((other) => other !== sheet);
    byID.delete(id);
    removed = true;
  }
  const element = document.querySelector?.(`style[data-design-tokens-web="${id}"]`);
  if (element) {
    element.remove();
    removed = true;
  }
  return removed;
}
