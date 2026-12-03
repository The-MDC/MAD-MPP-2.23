// Process helpers. Nothing here throws: a missing or crashing scanner becomes a result object.
import { spawn } from "node:child_process";

const MAX_BYTES = 128 * 1024 * 1024;

/** Run a binary without a shell. Resolves { code, stdout, stderr, error, timedOut, truncated }. */
export function defaultExec(cmd, args, { cwd, timeoutMs = 600000, env } = {}) {
  return new Promise((resolve) => {
    const out = [];
    const err = [];
    let outBytes = 0;
    let timedOut = false;
    let truncated = false;
    let done = false;
    let timer = null;
    const finish = (extra) => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      resolve({
        code: null,
        stdout: Buffer.concat(out).toString("utf8"),
        stderr: Buffer.concat(err).toString("utf8").slice(0, 8000),
        error: null,
        timedOut,
        truncated,
        ...extra,
      });
    };
    let child;
    try {
      child = spawn(cmd, args, { cwd, env: env ?? process.env, shell: false, windowsHide: true });
    } catch (error) {
      finish({ error });
      return;
    }
    timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);
    child.stdout.on("data", (d) => {
      if (outBytes + d.length > MAX_BYTES) {
        truncated = true;
        return;
      }
      outBytes += d.length;
      out.push(d);
    });
    child.stderr.on("data", (d) => {
      if (err.length < 64) err.push(d);
    });
    child.on("error", (error) => finish({ error }));
    child.on("close", (code) => finish({ code }));
  });
}

/** Parse JSON, tolerating a banner before the payload. Returns undefined when nothing parses. */
export function parseJsonLoose(text) {
  const s = String(text ?? "").trim();
  if (!s) return undefined;
  try {
    return JSON.parse(s);
  } catch {
    const starts = [s.indexOf("{"), s.indexOf("[")].filter((i) => i >= 0);
    if (!starts.length) return undefined;
    const from = Math.min(...starts);
    const to = Math.max(s.lastIndexOf("}"), s.lastIndexOf("]"));
    if (to <= from) return undefined;
    try {
      return JSON.parse(s.slice(from, to + 1));
    } catch {
      return undefined;
    }
  }
}
