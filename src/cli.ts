#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createServer } from "./server.js";
import { loadOrCreateToken, removeState, writeState } from "./state.js";
import { pruneOld } from "./prune.js";

const HELP = `phonedrop - upload files from your phone to a coding agent, over Tailscale

Usage:
  phonedrop [serve] [options]   start the upload server (foreground, Ctrl-C to stop)
  phonedrop install-skill       install the phone-upload agent skill for Claude Code

Options:
  -p, --port <n>       port (env PORT, default 8787)
  -d, --dir <path>     inbox directory (default ~/inbox)
      --host <addr>    bind address (default: Tailscale IPv4; required if Tailscale is absent)
      --public-host <h>  host shown in links (default: Tailscale IP, shortest; e.g. the MagicDNS name)
      --max-mb <n>     max size per file in MB (default 100)
      --expire-days <n> delete session folders older than n days (default 7)
  -h, --help
`;

function arg(args: string[], names: string[]): string | undefined {
  const i = args.findIndex((a) => names.includes(a));
  return i >= 0 ? args[i + 1] : undefined;
}

function tailscale(): { ip: string; name?: string } | null {
  try {
    const ip = execFileSync("tailscale", ["ip", "-4"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim().split("\n")[0];
    if (!ip) return null;
    let name: string | undefined;
    try {
      const st = JSON.parse(execFileSync("tailscale", ["status", "--json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
      name = (st.Self?.DNSName as string | undefined)?.replace(/\.$/, "") || undefined;
    } catch {}
    return { ip, name };
  } catch {
    return null;
  }
}

function installSkill(): void {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const src = path.resolve(here, "..", "..", "skill", "phone-upload");
  const dest = path.join(os.homedir(), ".claude", "skills", "phone-upload");
  fs.mkdirSync(dest, { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
  console.log(`Installed skill to ${dest}`);
}

function serve(args: string[]): void {
  const port = Number(arg(args, ["-p", "--port"]) ?? process.env.PORT ?? 8787);
  const dir = path.resolve((arg(args, ["-d", "--dir"]) ?? path.join(os.homedir(), "inbox")).replace(/^~(?=$|\/)/, os.homedir()));
  const maxMb = Number(arg(args, ["--max-mb"]) ?? 100);
  const expireDays = Number(arg(args, ["--expire-days"]) ?? 7);
  const explicitHost = arg(args, ["--host"]);

  let bind = explicitHost;
  let publicHost = explicitHost;
  if (!explicitHost) {
    const ts = tailscale();
    if (!ts) {
      console.error("No Tailscale interface found. Start Tailscale, or pass --host <addr> to bind elsewhere.");
      process.exit(1);
    }
    bind = ts.ip;
    publicHost = arg(args, ["--public-host"]) ?? ts.ip;
  }

  fs.mkdirSync(dir, { recursive: true });
  const token = loadOrCreateToken();
  const server = createServer({ dir, token, maxFileBytes: maxMb * 1024 * 1024 });
  const prune = () => {
    const gone = pruneOld(dir, expireDays * 86400_000);
    if (gone.length) console.log(`pruned ${gone.length} old session(s)`);
  };
  prune();
  const timer = setInterval(prune, 3600_000);
  timer.unref();

  server.listen(port, bind, () => {
    const url = `http://${publicHost}:${port}`;
    writeState({ url, host: publicHost!, port, token, dir, pid: process.pid });
    console.log(`phonedrop listening on ${url}`);
    console.log(`inbox: ${dir}`);
  });
  server.on("error", (e) => {
    console.error(`server error: ${(e as Error).message}`);
    process.exit(1);
  });
  const stop = () => { removeState(); server.close(); process.exit(0); };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

const args = process.argv.slice(2);
if (args.includes("-h") || args.includes("--help")) console.log(HELP);
else if (args[0] === "install-skill") installSkill();
else serve(args[0] === "serve" ? args.slice(1) : args);
