// A purpose-built WASI (preview 1) for the design-tokens-web module, and nothing else.
//
// The module is a command: it reads one JSON request from standard input (or its one argument), writes one JSON response to
// standard output, and exits. So it needs a handful of WASI calls: arguments, environment, the clocks, random bytes, reading
// descriptor 0, writing descriptors 1 and 2, and proc_exit. The module also *declares* the rest of the libc surface (path and
// directory calls, seek, poll) because Swift's WASI libc links it; a trace over every operation showed it never calls them.
// Those are provided so the module instantiates, and each throws `WasiUnsupportedError` naming the call, so a future change
// that starts using one fails loudly instead of returning a quiet error code.
//
// No imports: the hosted page carries no third-party JavaScript. The vendored browser_wasi_shim and Node's WASI are used
// only by the tests, as references to compare against.

/** WASI error numbers this shim returns. */
export const ERRNO = Object.freeze({ success: 0, badf: 8, fbig: 27, inval: 28 });

/** Thrown by `proc_exit`; `start` turns it into the exit code. */
export class WasiExit extends Error {
  constructor(code) {
    super(`exit ${code}`);
    this.name = 'WasiExit';
    this.code = code;
  }
}

/** Thrown when the module calls a WASI function this shim deliberately does not implement. */
export class WasiUnsupportedError extends Error {
  constructor(call, detail = 'this shim does not implement it, and the module has not called it before') {
    super(`${call}: ${detail}`);
    this.name = 'WasiUnsupportedError';
    this.call = call;
  }
}

/** The WASI functions the module declares but never calls (see the file comment). */
const UNSUPPORTED = ['fd_fdstat_set_flags', 'fd_filestat_get', 'fd_filestat_set_times', 'fd_pread', 'fd_readdir', 'fd_seek', 'fd_sync',
  'path_create_directory', 'path_filestat_get', 'path_filestat_set_times', 'path_link', 'path_open', 'path_readlink',
  'path_remove_directory', 'path_rename', 'path_symlink', 'path_unlink_file', 'poll_oneoff', 'fd_prestat_dir_name'];

const FILETYPE_CHARACTER_DEVICE = 2;
const RIGHT_FD_READ = 1n << 1n;
const RIGHT_FD_WRITE = 1n << 6n;
const CLOCK_REALTIME = 0;
const CLOCK_MONOTONIC = 1;
const RANDOM_CHUNK = 65_536;
const encoder = new TextEncoder();

const defaultClock = {
  realtimeNs: () => BigInt(Date.now()) * 1_000_000n,
  monotonicNs: () => BigInt(Math.round(globalThis.performance.now() * 1e6)),
};

/**
 * Builds a WASI for one call of the module. A WASI holds the input and collects the output, so make a new one per call.
 *
 * @param {object} options
 * @param {string[]} [options.args] the argument vector, program name first
 * @param {string[]} [options.environ] `KEY=value` strings
 * @param {Uint8Array} [options.stdin] what descriptor 0 will read
 * @param {number} [options.maxOutputBytes] the most standard output plus standard error to hold (default 64 MiB); past it a
 *   write fails with EFBIG, which the module reports by exiting 1
 * @param {{realtimeNs: () => bigint, monotonicNs: () => bigint}} [options.clock] injected for tests
 * @param {(bytes: Uint8Array) => void} [options.random] fills the bytes with random values; default `crypto.getRandomValues`
 * @returns {{imports: object, bind: (instance: object) => void, start: (instance: object) => number,
 *   stdout: () => Uint8Array, stderr: () => Uint8Array}}
 */
export function createWasi({ args = [], environ = [], stdin = new Uint8Array(0), maxOutputBytes = 64 * 1024 * 1024,
  clock = defaultClock, random } = {}) {
  let memory = null;
  let stdinOffset = 0;
  let held = 0;
  const out = { 1: [], 2: [] };

  const view = () => new DataView(memory.buffer);
  const bytes = () => new Uint8Array(memory.buffer);
  const fill = random ?? ((target) => {
    if (!globalThis.crypto?.getRandomValues) throw new WasiUnsupportedError('random_get', 'crypto.getRandomValues is not available');
    globalThis.crypto.getRandomValues(target);
  });

  const encodeAll = (strings) => strings.map((s) => encoder.encode(s + '\0'));
  const sizes = (strings, countPtr, sizePtr) => {
    const encoded = encodeAll(strings);
    const v = view();
    v.setUint32(countPtr, encoded.length, true);
    v.setUint32(sizePtr, encoded.reduce((n, e) => n + e.length, 0), true);
    return ERRNO.success;
  };
  const write = (strings, pointers, buffer) => {
    const v = view();
    const b = bytes();
    let cursor = buffer;
    encodeAll(strings).forEach((e, i) => {
      v.setUint32(pointers + i * 4, cursor, true);
      b.set(e, cursor);
      cursor += e.length;
    });
    return ERRNO.success;
  };

  const wasi = {
    args_sizes_get: (countPtr, sizePtr) => sizes(args, countPtr, sizePtr),
    args_get: (pointers, buffer) => write(args, pointers, buffer),
    environ_sizes_get: (countPtr, sizePtr) => sizes(environ, countPtr, sizePtr),
    environ_get: (pointers, buffer) => write(environ, pointers, buffer),

    clock_res_get(id, resolutionPtr) {
      if (id !== CLOCK_REALTIME && id !== CLOCK_MONOTONIC) return ERRNO.inval;
      view().setBigUint64(resolutionPtr, id === CLOCK_REALTIME ? 1_000_000n : 5_000n, true);
      return ERRNO.success;
    },
    clock_time_get(id, _precision, timePtr) {
      if (id !== CLOCK_REALTIME && id !== CLOCK_MONOTONIC) return ERRNO.inval;
      view().setBigUint64(timePtr, id === CLOCK_REALTIME ? clock.realtimeNs() : clock.monotonicNs(), true);
      return ERRNO.success;
    },

    random_get(pointer, length) {
      for (let done = 0; done < length; done += RANDOM_CHUNK) {
        fill(new Uint8Array(memory.buffer, pointer + done, Math.min(RANDOM_CHUNK, length - done)));
      }
      return ERRNO.success;
    },

    fd_read(fd, iovsPtr, iovsLen, readPtr) {
      if (fd !== 0) return ERRNO.badf;
      const v = view();
      const b = bytes();
      let total = 0;
      for (let i = 0; i < iovsLen && stdinOffset < stdin.length; i++) {
        const buffer = v.getUint32(iovsPtr + i * 8, true);
        const wanted = v.getUint32(iovsPtr + i * 8 + 4, true);
        const n = Math.min(wanted, stdin.length - stdinOffset);
        b.set(stdin.subarray(stdinOffset, stdinOffset + n), buffer);
        stdinOffset += n;
        total += n;
      }
      v.setUint32(readPtr, total, true);
      return ERRNO.success;
    },

    fd_write(fd, iovsPtr, iovsLen, writtenPtr) {
      if (fd !== 1 && fd !== 2) return ERRNO.badf;
      const v = view();
      const b = bytes();
      let total = 0;
      for (let i = 0; i < iovsLen; i++) total += v.getUint32(iovsPtr + i * 8 + 4, true);
      if (held + total > maxOutputBytes) return ERRNO.fbig;
      for (let i = 0; i < iovsLen; i++) {
        const buffer = v.getUint32(iovsPtr + i * 8, true);
        const length = v.getUint32(iovsPtr + i * 8 + 4, true);
        out[fd].push(b.slice(buffer, buffer + length));
      }
      held += total;
      v.setUint32(writtenPtr, total, true);
      return ERRNO.success;
    },

    fd_fdstat_get(fd, statPtr) {
      if (fd < 0 || fd > 2) return ERRNO.badf;
      const v = view();
      v.setUint8(statPtr, FILETYPE_CHARACTER_DEVICE);
      v.setUint16(statPtr + 2, 0, true);
      v.setBigUint64(statPtr + 8, fd === 0 ? RIGHT_FD_READ : RIGHT_FD_WRITE, true);
      v.setBigUint64(statPtr + 16, 0n, true);
      return ERRNO.success;
    },
    fd_close: (fd) => (fd >= 0 && fd <= 2 ? ERRNO.success : ERRNO.badf),
    fd_prestat_get: () => ERRNO.badf,

    proc_exit(code) {
      throw new WasiExit(code);
    },
  };

  for (const name of UNSUPPORTED) {
    wasi[name] = () => { throw new WasiUnsupportedError(name); };
  }

  const join = (chunks) => {
    const result = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let cursor = 0;
    for (const c of chunks) { result.set(c, cursor); cursor += c.length; }
    return result;
  };

  return {
    imports: { wasi_snapshot_preview1: wasi },
    /** Gives the shim the instance whose memory the calls read and write. */
    bind(instance) { memory = instance.exports.memory; },
    /** Runs `_start`; returns the exit code (0 if `_start` returned). Any other exception, a trap, propagates. */
    start(instance) {
      memory = instance.exports.memory;
      try {
        instance.exports._start();
        return 0;
      } catch (error) {
        if (error instanceof WasiExit) return error.code;
        throw error;
      }
    },
    stdout: () => join(out[1]),
    stderr: () => join(out[2]),
  };
}
