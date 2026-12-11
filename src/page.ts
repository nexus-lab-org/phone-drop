export function uploadPage(code: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>phonedrop</title>
<style>
  :root {
    color-scheme: light dark;
    --bg: #f5f6f8; --card: #ffffff; --fg: #111827; --muted: #6b7280; --line: #e5e7eb;
    --accent: #2563eb; --accent-fg: #fff; --ok: #16a34a; --err: #dc2626; --chip: #eef2ff;
    font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #0b0f17; --card: #151b27; --fg: #e8ecf3; --muted: #93a0b4; --line: #263044;
      --accent: #3b82f6; --chip: #1e293b; --ok: #4ade80; --err: #f87171; }
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  body { margin: 0; background: var(--bg); color: var(--fg); min-height: 100dvh; }
  main { max-width: 560px; margin: 0 auto; padding: 24px 16px calc(120px + env(safe-area-inset-bottom)); }
  header { margin-bottom: 20px; }
  h1 { font-size: 1.35rem; font-weight: 700; margin: 0 0 8px; letter-spacing: -.01em; }
  .code { display: inline-block; font-family: ui-monospace, SFMono-Regular, monospace; font-size: .8rem;
    color: var(--muted); background: var(--chip); padding: 4px 10px; border-radius: 999px; }
  label.pick { display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center;
    padding: 36px 16px; border: 2px dashed var(--line); border-radius: 18px; background: var(--card);
    cursor: pointer; transition: border-color .15s, background .15s; }
  label.pick:active { border-color: var(--accent); background: var(--chip); }
  label.pick .icon { font-size: 2rem; line-height: 1; }
  label.pick .t { font-size: 1.05rem; font-weight: 600; }
  label.pick .s { font-size: .85rem; color: var(--muted); }
  input[type=file] { display: none; }
  ul { list-style: none; padding: 0; margin: 16px 0 0; display: grid; gap: 10px; }
  li { display: grid; grid-template-columns: 56px 1fr auto; align-items: center; column-gap: 12px; row-gap: 8px;
    padding: 10px; background: var(--card); border: 1px solid var(--line); border-radius: 14px; }
  .thumb { width: 56px; height: 56px; border-radius: 10px; background: var(--chip); display: flex; align-items: center;
    justify-content: center; font-size: .75rem; font-weight: 700; color: var(--accent); text-decoration: none; overflow: hidden; }
  .thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .meta { min-width: 0; }
  .name { display: block; font-size: .95rem; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .size { display: block; font-size: .8rem; color: var(--muted); margin-top: 2px; }
  button.rm { width: 44px; height: 44px; border: 0; border-radius: 12px; background: transparent; color: var(--muted);
    font-size: 1.5rem; line-height: 1; }
  button.rm:active { background: var(--chip); }
  progress { grid-column: 1 / -1; width: 100%; height: 6px; border-radius: 999px; overflow: hidden; appearance: none; border: 0; background: var(--line); }
  progress::-webkit-progress-bar { background: var(--line); }
  progress::-webkit-progress-value { background: var(--accent); }
  progress::-moz-progress-bar { background: var(--accent); }
  .badge { font-size: .8rem; font-weight: 600; padding: 6px 10px; border-radius: 999px; }
  .ok .badge { color: var(--ok); background: color-mix(in srgb, var(--ok) 14%, transparent); }
  .err { border-color: var(--err); }
  .err .msg { grid-column: 1 / -1; color: var(--err); font-size: .85rem; }
  .hint { margin: 20px 4px 0; text-align: center; color: var(--muted); font-size: .95rem; }
  .bar { position: fixed; left: 0; right: 0; bottom: 0; padding: 12px 16px calc(12px + env(safe-area-inset-bottom));
    background: color-mix(in srgb, var(--bg) 88%, transparent); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
    border-top: 1px solid var(--line); }
  button.go { display: block; width: 100%; max-width: 528px; margin: 0 auto; min-height: 56px; border: 0; border-radius: 16px;
    background: var(--accent); color: var(--accent-fg); font: inherit; font-size: 1.05rem; font-weight: 600; }
  button.go:active:not(:disabled) { filter: brightness(.92); }
  button.go:disabled { background: var(--line); color: var(--muted); }
</style></head><body>
<main>
<header><h1>Send files to your agent</h1><span class="code">session: ${code}</span></header>
<label class="pick"><span class="icon">\u{1F4CE}</span><span class="t">Choose files</span><span class="s">Photos, screenshots, PDFs, anything</span><input id="f" type="file" multiple></label>
<ul id="list"></ul>
<p class="hint" id="hint" hidden>Done. Tell your agent "uploaded".</p>
</main>
<div class="bar"><button class="go" id="go" disabled>Upload</button></div>
<script>
const list = document.getElementById("list");
const hint = document.getElementById("hint");
const go = document.getElementById("go");
const input = document.getElementById("f");
let items = [];
let busy = false;

function size(n) { return n < 1048576 ? Math.max(1, Math.round(n / 1024)) + " KB" : (n / 1048576).toFixed(1) + " MB"; }
function queued() { return items.filter((i) => i.state === "queued" || i.state === "error"); }
function refresh() {
  const n = queued().length;
  go.disabled = busy || n === 0;
  go.textContent = n > 1 ? "Upload " + n + " files" : "Upload";
}

input.addEventListener("change", () => {
  for (const file of input.files) add(file);
  input.value = "";
  refresh();
});

function add(file) {
  const li = document.createElement("li");
  const url = URL.createObjectURL(file);
  const thumb = document.createElement("a"); thumb.className = "thumb"; thumb.href = url; thumb.target = "_blank"; thumb.rel = "noopener";
  if (file.type.startsWith("image/")) {
    const img = document.createElement("img"); img.src = url; img.alt = ""; thumb.appendChild(img);
  } else {
    const ext = (file.name.split(".").pop() || "file").slice(0, 4).toUpperCase();
    thumb.textContent = file.type === "application/pdf" ? "PDF" : ext;
  }
  const meta = document.createElement("div"); meta.className = "meta";
  const name = document.createElement("span"); name.className = "name"; name.textContent = file.name;
  const sz = document.createElement("span"); sz.className = "size"; sz.textContent = size(file.size);
  meta.append(name, sz);
  const rm = document.createElement("button"); rm.className = "rm"; rm.textContent = "\\u00d7"; rm.setAttribute("aria-label", "Remove " + file.name);
  li.append(thumb, meta, rm);
  const item = { file, li, rm, url, state: "queued" };
  rm.onclick = () => { URL.revokeObjectURL(url); items = items.filter((i) => i !== item); li.remove(); refresh(); };
  items.push(item);
  list.append(li);
}

go.addEventListener("click", async () => {
  busy = true; refresh();
  for (const item of queued()) await send(item);
  busy = false; refresh();
  if (items.some((i) => i.state === "done")) hint.hidden = false;
});

function send(item) {
  return new Promise((resolve) => {
    const { li, file, rm } = item;
    li.classList.remove("err"); li.querySelector(".msg")?.remove();
    item.state = "sending"; rm.hidden = true;
    const bar = document.createElement("progress"); bar.max = 1; bar.value = 0; li.appendChild(bar);
    const fd = new FormData(); fd.append("file", file, file.name);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", location.pathname.replace(/[/]$/, "") + "/upload");
    xhr.upload.onprogress = (ev) => { if (ev.lengthComputable) bar.value = ev.loaded / ev.total; };
    const fail = (text) => {
      bar.remove(); item.state = "error"; rm.hidden = false; li.classList.add("err");
      const m = document.createElement("span"); m.className = "msg"; m.textContent = text; li.appendChild(m); resolve();
    };
    xhr.onload = () => {
      if (xhr.status === 200) { bar.remove(); item.state = "done"; li.classList.add("ok"); rm.replaceWith(Object.assign(document.createElement("span"), { className: "badge", textContent: "Sent" })); resolve(); }
      else fail(xhr.responseText || "failed");
    };
    xhr.onerror = () => fail("network error");
    xhr.send(fd);
  });
}
</script></body></html>`;
}
