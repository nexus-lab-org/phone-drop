import fs from "node:fs";
import path from "node:path";
import { isValidCode } from "./sanitize.js";

/** Remove session folders whose last modification is older than maxAgeMs. */
export function pruneOld(root: string, maxAgeMs: number, now = Date.now()): string[] {
  const removed: string[] = [];
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return removed;
  }
  for (const e of entries) {
    if (!e.isDirectory() || !isValidCode(e.name)) continue;
    const dir = path.join(root, e.name);
    try {
      if (now - fs.statSync(dir).mtimeMs > maxAgeMs) {
        fs.rmSync(dir, { recursive: true, force: true });
        removed.push(e.name);
      }
    } catch {}
  }
  return removed;
}
