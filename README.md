# phonedrop

Send screenshots, PDFs and any other file from your phone to the coding agent running on your laptop.

If you SSH into your laptop from a phone and work inside a terminal multiplexer such as herdr, there is normally no way to attach a file.
phonedrop fixes that with a tiny upload page served over Tailscale and an agent skill that reads what you sent.

## How it works

1. You run the phonedrop server on the laptop, in its own terminal pane.
2. You tell your agent you want to send a file from your phone.
3. The agent creates a session folder, `~/inbox/<code>/`, and prints a short link.
4. You open the link on your phone, choose files, check the previews, and tap **Upload**.
5. You tell the agent "uploaded".
6. The agent reads the folder and confirms with you what arrived.

The agent never starts or stops the server.
It only reads the state file the server writes and the folder the files land in.

## Requirements

- Node 20 or newer.
- [Tailscale](https://tailscale.com) running on both the laptop and the phone.
- Claude Code, for the bundled skill.

## Install

Run directly with `npx`:

```sh
npx @nexuslab/phonedrop install-skill
npx @nexuslab/phonedrop
```

Or run from source:

```sh
git clone https://github.com/nexus-lab-org/phone-drop.git
cd phone-drop
npm install
npm run build
node dist/src/cli.js install-skill
```

`install-skill` copies the `phone-upload` skill into `~/.claude/skills/`.

## Run the server

Start it in a dedicated terminal pane, so it keeps running:

```sh
node dist/src/cli.js
```

It runs in the foreground and stops with Ctrl-C.
It prints the address it is listening on, and writes `~/.config/phonedrop/server.json` so the skill can find it.

### Options

| Flag | Default | Meaning |
| --- | --- | --- |
| `-p, --port <n>` | `8787` (or `PORT`) | Port to listen on. |
| `-d, --dir <path>` | `~/inbox` | Inbox folder. |
| `--host <addr>` | Tailscale IPv4 | Bind address. Required if Tailscale is not running. |
| `--public-host <h>` | Tailscale IPv4 | Host shown in links, for example your MagicDNS name. |
| `--max-mb <n>` | `100` | Maximum size per file. |
| `--expire-days <n>` | `7` | Session folders older than this are deleted. |

## Use it

In an agent session, say something like:

> I want to send a screenshot from my phone

or invoke the skill by name with `/phone-upload`.

The agent replies with a link on its own line:

```
http://100.72.137.98:8787/fox42/f7MAntrO-Vvs
```

Open it on your phone, choose files, tap **Upload**, then reply "uploaded".

## Security

- The server binds to the Tailscale interface only, never `0.0.0.0`.
- The link carries a 12 character random token as a path segment, and every request must include it.
- The token is created on first run and reused, so a bookmarked link keeps working.
- Treat the link like a password.
- The server uses plain HTTP, since traffic already travels inside the encrypted tailnet.
- Filenames are sanitised, path traversal is rejected, and an existing file is never overwritten.
- Files over the size limit are rejected and leave nothing behind.

## Development

```sh
npm test
```

The tests build the project, start the server, upload over HTTP, and check the files on disk.
See [SPEC.md](SPEC.md) for the design decisions behind the tool.

## License

MIT
