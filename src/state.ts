import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

export interface ServerState {
  url: string;
  host: string;
  port: number;
  token: string;
  dir: string;
  pid: number;
}

export function stateDir(): string {
  return process.env.PHONEDROP_STATE_DIR ?? path.join(os.homedir(), ".config", "phonedrop");
}

export function stateFile(): string {
  return path.join(stateDir(), "server.json");
}

/** Token is generated once and reused so phone bookmarks survive restarts. */
export function loadOrCreateToken(): string {
  const dir = stateDir();
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, "token");
  try {
    const t = fs.readFileSync(file, "utf8").trim();
    if (t.length >= 8 && t.length <= 24) return t;
  } catch {}
  const token = crypto.randomBytes(9).toString("base64url");
  fs.writeFileSync(file, token + "\n", { mode: 0o600 });
  return token;
}

export function writeState(state: ServerState): void {
  fs.mkdirSync(stateDir(), { recursive: true, mode: 0o700 });
  fs.writeFileSync(stateFile(), JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
}

export function removeState(): void {
  try {
    fs.rmSync(stateFile());
  } catch {}
}
