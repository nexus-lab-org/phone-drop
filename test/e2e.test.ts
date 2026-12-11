import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { createServer } from "../src/server.js";
import { sanitizeName, isValidCode } from "../src/sanitize.js";
import { pruneOld } from "../src/prune.js";

const TOKEN = "tok3nABC9xyz";
let dir: string;
let server: http.Server;
let base: string;

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "phonedrop-"));
  server = createServer({ dir, token: TOKEN, maxFileBytes: 1024 });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
after(() => { server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

function form(name: string, content: string | Uint8Array): FormData {
  const fd = new FormData();
  fd.append("file", new Blob([content as BlobPart]), name);
  return fd;
}

test("rejects requests without a token", async () => {
  const r = await fetch(`${base}/amber-fox/wrongtoken`);
  assert.equal(r.status, 401);
  assert.equal(fs.existsSync(path.join(dir, "amber-fox")), false);
});

test("page with token creates session dir", async () => {
  const r = await fetch(`${base}/amber-fox/${TOKEN}`);
  assert.equal(r.status, 200);
  assert.ok(fs.statSync(path.join(dir, "amber-fox")).isDirectory());
});

test("uploads a file to the session dir using the link token", async () => {
  const r = await fetch(`${base}/amber-fox/${TOKEN}/upload`, {
    method: "POST", body: form("shot.png", "pngdata"),
  });
  assert.equal(r.status, 200);
  assert.deepEqual((await r.json()).saved, ["shot.png"]);
  assert.equal(fs.readFileSync(path.join(dir, "amber-fox", "shot.png"), "utf8"), "pngdata");
});

test("same filename does not overwrite", async () => {
  const r = await fetch(`${base}/amber-fox/${TOKEN}/upload`, { method: "POST", body: form("shot.png", "second") });
  const [name] = (await r.json()).saved as string[];
  assert.notEqual(name, "shot.png");
  assert.equal(fs.readFileSync(path.join(dir, "amber-fox", "shot.png"), "utf8"), "pngdata");
  assert.equal(fs.readFileSync(path.join(dir, "amber-fox", name), "utf8"), "second");
});

test("path traversal in filename stays inside session dir", async () => {
  const r = await fetch(`${base}/amber-fox/${TOKEN}/upload`, { method: "POST", body: form("../../evil.txt", "x") });
  assert.equal(r.status, 200);
  assert.equal(fs.existsSync(path.join(dir, "evil.txt")), false);
  assert.ok(fs.readdirSync(path.join(dir, "amber-fox")).includes("evil.txt"));
});

test("oversize file is rejected and leaves nothing behind", async () => {
  const r = await fetch(`${base}/big-one/${TOKEN}/upload`, { method: "POST", body: form("big.bin", new Uint8Array(4096)) });
  assert.equal(r.status, 413);
  assert.deepEqual(fs.readdirSync(path.join(dir, "big-one")), []);
});

test("bad session codes are rejected", async () => {
  const r = await fetch(`${base}/..%2Fx/${TOKEN}`);
  assert.ok([400, 404].includes(r.status));
  assert.equal(isValidCode("../x"), false);
});

test("sanitizeName handles hostile names", () => {
  assert.equal(sanitizeName("..\\..\\a.txt"), "a.txt");
  assert.equal(sanitizeName(".hidden"), "hidden");
  assert.equal(sanitizeName(""), "file");
});

test("pruneOld removes only old session folders", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "phonedrop-prune-"));
  fs.mkdirSync(path.join(root, "old-one"));
  fs.mkdirSync(path.join(root, "new-one"));
  fs.mkdirSync(path.join(root, "Not_A_Code"));
  const removed = pruneOld(root, 1000, Date.now() + 5000);
  assert.deepEqual(removed.sort(), ["new-one", "old-one"]);
  assert.ok(fs.existsSync(path.join(root, "Not_A_Code")));
  fs.rmSync(root, { recursive: true });
});

test("the upload URL the page computes actually accepts uploads", async () => {
  const pagePath = `/page-test/${TOKEN}`;
  const page = await (await fetch(`${base}${pagePath}`)).text();
  assert.match(page, /id="go"/, "page has an explicit upload button");
  const m = /xhr\.open\("POST", ([^;]+)\);/.exec(page);
  assert.ok(m, "page has an upload URL expression");
  // evaluate the page's own expression exactly as a browser would, at the page's path
  const expr = new Function("location", `return ${m![1]};`);
  const uploadPath = expr({ pathname: pagePath }) as string;
  const r = await fetch(`${base}${uploadPath}`, { method: "POST", body: form("a.png", "x") });
  assert.equal(r.status, 200);
  assert.ok(fs.existsSync(path.join(dir, "page-test", "a.png")));
});
