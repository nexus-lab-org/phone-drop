# phonedrop - build spec

Status: design locked through grilling on 2026-12-09.
The name `phonedrop` and port 8787 are working defaults and can be renamed.

## Problem

Asif works from a phone over SSH into a laptop, inside herdr, with a coding agent in the pane.
There is no way to attach a screenshot, PDF or any file from the phone to the agent.

## Destination

A small npm package that runs a file-upload server on the laptop, reachable only over Tailscale.
It ships one agent skill that lets the agent hand the phone an upload link and then read what arrived.

## Flow

1. The user starts the server once, in its own herdr pane: `npx phonedrop`.
2. The user tells the agent they want to send a file from the phone.
3. The skill creates `~/inbox/<code>/`, where `<code>` is a short code such as `fox42`.
4. The skill reads the server state file, builds `http://<tailscale-ip>:<port>/<code>/<token>` (about 45 characters, so it fits one phone line), and prints it.
5. The user opens the link on the phone, picks one or more files, and uploads.
6. The user tells the agent "uploaded".
7. The agent reads `~/inbox/<code>/`, opens each file, and confirms with the user what it found.

If the state file is missing or the port does not answer, the skill says the server is not running and gives the command to start it.
The agent never starts or stops the server.

## Decisions

### Transport and access
- The phone reaches the laptop over Tailscale.
- The server binds to the Tailscale interface address only, never `0.0.0.0`.
- It refuses to start if no tailnet interface is found, unless `--host` is given.
- Plain HTTP by default, since WireGuard already encrypts the tailnet.

### Auth
- One random 12 character token is generated on first run and stored in the state directory.
- The token is a path segment of every URL, so the link itself is the credential. There is no cookie and no query string.
- The token is stable across restarts so a phone bookmark keeps working.

### Server
- Node with TypeScript, with as few dependencies as possible.
- Built to run through `npx`, in the foreground, stopped with Ctrl-C.
- Flags and env: `--port` / `PORT` (default 8787), `--dir` (default `~/inbox`), `--host`, `--public-host` (host shown in links, default the Tailscale IP), `--max-mb`, `--expire-days`.
- Routes: `GET /<code>/<token>` serves the upload page, `POST /<code>/<token>/upload` receives files, `GET /` returns a short status line.
- The server creates the session folder if it is missing.
- It writes a state file at startup with hostname, port and token, and removes it on clean exit.
- State file location: `~/.config/phonedrop/server.json`.

### Storage and safety
- Any file type is accepted, up to 100 MB per file, several files per upload.
- Filenames are sanitised, path traversal is rejected, and collisions get a timestamp prefix so nothing is overwritten.
- Session folders older than 7 days are pruned at startup and hourly.
- The size limit and expiry are configurable.

### Phone page
- One plain page with a "Choose files" drop zone that opens the native picker.
- Choosing only queues files. Each queued file shows a preview (image thumbnail or type badge) and a remove button.
- A sticky Upload button sends the queue, with per-file progress and a "Sent" badge.
- No install, no service worker.

### Agent skill
- One skill, `phone-upload`, shipped inside the npm package.
- `npx phonedrop install-skill` copies it into `~/.claude/skills/`.
- Claude Code is the only target for the first version.
- It triggers on phrases such as "I'll send a file from my phone".
- There is deliberately no list command and no LATEST pointer.
- After the user says "uploaded", it reads each file (images viewed, PDFs text-extracted, text read) and confirms with the user.

### Project
- A new standalone repo.
- End-to-end tests start the server, upload over HTTP, and assert files on disk.
- Build with the `tdd` skill, and write the skill with `write-a-skill`.

## Out of scope for v1
- PWA share target and HTTPS, which need `tailscale serve` certificates and work on Android only.
- Agents other than Claude Code.
- Starting or stopping the server from the agent.
- Listing, copying or deleting files from the skill.
- Public internet exposure.

## Open items to settle at build time
- Final package name and whether `phonedrop` is free on npm.
- Repo location.
- Phone OS, which only matters if the share target is added later.
- Multipart parser choice, which is a build-time detail.
