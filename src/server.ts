import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pipeline } from "node:stream/promises";
import Busboy from "busboy";
import { isValidCode, sanitizeName, timestampPrefix } from "./sanitize.js";
import { uploadPage } from "./page.js";

export interface ServerOptions {
  dir: string;
  token: string;
  maxFileBytes: number;
}

function tokenOk(given: string | null | undefined, token: string): boolean {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function uniquePath(dir: string, name: string): string {
  let target = path.join(dir, name);
  if (!fs.existsSync(target)) return target;
  target = path.join(dir, `${timestampPrefix()}-${name}`);
  let n = 1;
  while (fs.existsSync(target)) target = path.join(dir, `${timestampPrefix()}-${n++}-${name}`);
  return target;
}

export function createServer(opts: ServerOptions): http.Server {
  return http.createServer(async (req, res) => {
    const send = (status: number, body: string, type = "text/plain; charset=utf-8", extra: http.OutgoingHttpHeaders = {}) => {
      res.writeHead(status, { "content-type": type, "cache-control": "no-store", ...extra });
      res.end(body);
    };
    try {
      const url = new URL(req.url ?? "/", "http://x");
      if (url.pathname === "/") {
        return send(200, "phonedrop is running.\nAsk your agent for an upload link (it looks like /<code>/<token>).\n");
      }
      const m = /^\/([^/]+)\/([^/]+)(\/upload)?$/.exec(url.pathname);
      if (!m) return send(404, "not found");
      const code = m[1];
      const isUpload = Boolean(m[3]);

      if (!tokenOk(m[2], opts.token)) return send(401, "unauthorized");
      if (!isValidCode(code)) return send(400, "bad session code");

      const sessionDir = path.join(opts.dir, code);

      if (!isUpload && req.method === "GET") {
        fs.mkdirSync(sessionDir, { recursive: true });
        return send(200, uploadPage(code), "text/html; charset=utf-8");
      }

      if (isUpload && req.method === "POST") {
        fs.mkdirSync(sessionDir, { recursive: true });
        const saved: string[] = [];
        let failure: string | null = null;
        const writes: Promise<void>[] = [];
        const bb = Busboy({ headers: req.headers, limits: { fileSize: opts.maxFileBytes, files: 50 } });
        bb.on("file", (_field, stream, info) => {
          const final = uniquePath(sessionDir, sanitizeName(info.filename ?? "file"));
          const tmp = final + ".part";
          let tooBig = false;
          stream.on("limit", () => { tooBig = true; });
          writes.push(
            pipeline(stream, fs.createWriteStream(tmp)).then(
              () => {
                if (tooBig) {
                  fs.rmSync(tmp, { force: true });
                  failure = `file too large (limit ${Math.floor(opts.maxFileBytes / 1048576)} MB)`;
                } else {
                  fs.renameSync(tmp, final);
                  saved.push(path.basename(final));
                }
              },
              (err) => { fs.rmSync(tmp, { force: true }); failure = String(err.message ?? err); },
            ),
          );
        });
        bb.on("error", (err) => { failure = String((err as Error).message); });
        await new Promise<void>((resolve) => { bb.on("close", resolve); req.pipe(bb); });
        await Promise.all(writes);
        if (failure) return send(413, failure);
        return send(200, JSON.stringify({ saved }), "application/json");
      }

      return send(405, "method not allowed");
    } catch (err) {
      if (!res.headersSent) send(500, "server error");
      else res.end();
    }
  });
}
